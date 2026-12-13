import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { createHash } from 'node:crypto';
import { ClientSession, Connection, Model, Types } from 'mongoose';
import { Auditoria } from '../auditoria/auditoria.schema';
import type { UsuarioToken } from '../auth/decoradores';
import { CuerpoError, ErrorApi, esClaveDuplicada } from '../common/errores';
import { enTransaccion, esErrorTransitorio } from '../common/transacciones';
import { Destino } from '../destinos/destino.schema';
import { Salida, SalidaLean } from '../salidas/salida.schema';
import { ClaveIdempotencia, ClaveLean } from './clave-idempotencia.schema';
import { Reserva, ReservaLean } from './reserva.schema';
import { aReservaVista, DestinoResumen, ReservaVista } from './reserva.vista';
import { CrearReservaDto } from './reservas.dto';
import { ResenasService } from '../resenas/resenas.service';

const RUTA_RESERVAS = 'POST /reservas';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Lo que el controlador debe responder: status y cuerpo exactos, y si es una repetición. */
export interface RespuestaIdempotente {
  status: number;
  cuerpo: ReservaVista | CuerpoError;
  repetida: boolean;
}

/** Señal interna: dentro de la transacción apareció la clave ya confirmada por otra petición. */
class ClaveYaConfirmada {
  constructor(readonly clave: ClaveLean) {}
}

@Injectable()
export class ReservasService {
  private readonly logger = new Logger(ReservasService.name);

  constructor(
    @InjectConnection() private readonly conn: Connection,
    @InjectModel(Reserva.name) private readonly reservas: Model<Reserva>,
    @InjectModel(Salida.name) private readonly salidas: Model<Salida>,
    @InjectModel(Destino.name) private readonly destinos: Model<Destino>,
    @InjectModel(ClaveIdempotencia.name) private readonly claves: Model<ClaveIdempotencia>,
    @InjectModel(Auditoria.name) private readonly auditoria: Model<Auditoria>,
    private readonly resenas: ResenasService,
  ) {}

  // ───────────── Crear (D1 + D2) ─────────────

  async crear(dto: CrearReservaDto, key: string | undefined, visitante: UsuarioToken): Promise<RespuestaIdempotente> {
    if (!key || !UUID.test(key)) {
      throw new ErrorApi(
        HttpStatus.BAD_REQUEST,
        'IDEMPOTENCY_KEY_REQUERIDA',
        'Falta el encabezado Idempotency-Key (UUID) que identifica este intento de reserva.',
      );
    }
    const usuarioId = new Types.ObjectId(visitante.id);
    const requestHash = createHash('sha256').update(`${dto.salidaId}|${dto.cupos}`).digest('hex');

    // Camino rápido: un reintento de algo ya resuelto no abre transacción.
    const previa = await this.claves.findOne({ usuarioId, key }).lean<ClaveLean>().exec();
    if (previa) return this.repetir(previa, requestHash);

    try {
      const vista = await enTransaccion(this.conn, (session) =>
        this.reservarEnTransaccion(session, dto, key, usuarioId, requestHash),
      );
      return { status: HttpStatus.CREATED, cuerpo: vista, repetida: false };
    } catch (err) {
      if (err instanceof ClaveYaConfirmada) return this.repetir(err.clave, requestHash);

      // 409 de negocio (SIN_CUPOS, RESERVAS_CERRADAS, SALIDA_NO_DISPONIBLE): la transacción ya abortó,
      // así que la clave se guarda FUERA de ella; si no, el aborto la habría descartado también.
      if (err instanceof ErrorApi && err.getStatus() === HttpStatus.CONFLICT) {
        return this.guardarConflicto(err, key, usuarioId, requestHash);
      }

      // Misma clave en vuelo: otra petición insertó la clave (o la reserva) primero.
      if (esClaveDuplicada(err)) return this.resolverDuplicado(usuarioId, key, requestHash);

      // withTransaction agotó sus reintentos por conflictos de escritura: es contención por la misma salida.
      // Se responde 409 SIN_CUPOS (nunca 500) y NO se guarda la clave, para que el cliente pueda reintentar.
      if (esErrorTransitorio(err)) {
        this.logger.warn(`Reintentos agotados reservando la salida ${dto.salidaId}`);
        return {
          status: HttpStatus.CONFLICT,
          cuerpo: this.cuerpoConflicto('SIN_CUPOS', 'Hay mucha demanda en esta salida. Intenta de nuevo en un momento.'),
          repetida: false,
        };
      }
      throw err;
    }
  }

  /**
   * Cuerpo de la transacción. withTransaction puede ejecutarlo varias veces: todo se vuelve a leer
   * en cada intento y nada se arrastra de un intento anterior.
   */
  private async reservarEnTransaccion(
    session: ClientSession,
    dto: CrearReservaDto,
    key: string,
    usuarioId: Types.ObjectId,
    requestHash: string,
  ): Promise<ReservaVista> {
    // a. ¿Otra petición con la misma clave ya confirmó? (visible en el reintento tras un WriteConflict)
    const yaConfirmada = await this.claves.findOne({ usuarioId, key }).session(session).lean<ClaveLean>().exec();
    if (yaConfirmada) throw new ClaveYaConfirmada(yaConfirmada);

    const salidaId = new Types.ObjectId(dto.salidaId);
    const salida = await this.salidas.findById(salidaId).session(session).lean<SalidaLean>().exec();
    if (!salida) throw ErrorApi.noEncontrado('Esta salida no existe.');
    const destino = await this.destinos.findById(salida.destinoId).select('estado nombre canton').session(session).lean().exec();
    if (!destino || destino.estado !== 'PUBLICADO' || salida.estado !== 'PROGRAMADA') {
      throw ErrorApi.conflicto('SALIDA_NO_DISPONIBLE', 'Esta salida no está disponible para reservas.');
    }

    // b. Descuento atómico y condicional (D1): la condición de negocio va en el filtro.
    const ahora = new Date();
    const actualizada = await this.salidas
      .findOneAndUpdate(
        { _id: salidaId, estado: 'PROGRAMADA', cuposDisponibles: { $gte: dto.cupos }, cierreReservas: { $gt: ahora } },
        { $inc: { cuposDisponibles: -dto.cupos } },
        { session, returnDocument: 'after' },
      )
      .lean<SalidaLean>()
      .exec();
    if (!actualizada) {
      if (salida.cierreReservas <= ahora) {
        throw ErrorApi.conflicto('RESERVAS_CERRADAS', 'Las reservas para esta salida ya cerraron.');
      }
      throw ErrorApi.conflicto(
        'SIN_CUPOS',
        salida.cuposDisponibles > 0
          ? `Solo quedan ${salida.cuposDisponibles} cupo(s) en esta salida.`
          : 'Ya no quedan cupos en esta salida.',
      );
    }

    // c. Reserva
    const [reserva] = await this.reservas.create(
      [{ salidaId, visitanteId: usuarioId, cupos: dto.cupos, estado: 'CONFIRMADA', idempotencyKey: key }],
      { session },
    );
    if (!reserva) throw new Error('No se pudo crear la reserva');
    const vista = aReservaVista(reserva.toObject<ReservaLean>(), {
      salida: actualizada,
      destino: destino as DestinoResumen,
    });

    // d. Clave con la respuesta final, en la MISMA transacción: reserva y clave se confirman juntas o ninguna.
    await this.claves.create(
      [{ usuarioId, key, ruta: RUTA_RESERVAS, requestHash, status: HttpStatus.CREATED, respuesta: vista }],
      { session },
    );
    return vista;
  }

  private repetir(clave: ClaveLean, requestHash: string): RespuestaIdempotente {
    if (clave.requestHash !== requestHash) {
      throw ErrorApi.validacion(
        'IDEMPOTENCY_KEY_REUTILIZADA',
        'Esta Idempotency-Key ya se usó con otros datos. Genera una clave nueva para una reserva distinta.',
      );
    }
    return { status: clave.status, cuerpo: clave.respuesta as ReservaVista | CuerpoError, repetida: true };
  }

  private async guardarConflicto(
    err: ErrorApi,
    key: string,
    usuarioId: Types.ObjectId,
    requestHash: string,
  ): Promise<RespuestaIdempotente> {
    const cuerpo = err.getResponse() as CuerpoError;
    try {
      await this.claves.create({ usuarioId, key, ruta: RUTA_RESERVAS, requestHash, status: HttpStatus.CONFLICT, respuesta: cuerpo });
      return { status: HttpStatus.CONFLICT, cuerpo, repetida: false };
    } catch (e) {
      if (esClaveDuplicada(e)) return this.resolverDuplicado(usuarioId, key, requestHash);
      throw e;
    }
  }

  /** E11000 sobre la clave o la reserva: devolver lo ya almacenado o, si aún no es visible, 409 EN_PROCESO. */
  private async resolverDuplicado(usuarioId: Types.ObjectId, key: string, requestHash: string): Promise<RespuestaIdempotente> {
    const guardada = await this.claves.findOne({ usuarioId, key }).lean<ClaveLean>().exec();
    if (guardada) return this.repetir(guardada, requestHash);
    return {
      status: HttpStatus.CONFLICT,
      cuerpo: this.cuerpoConflicto('EN_PROCESO', 'Tu reserva se está procesando. Revisa "Mis reservas" en unos segundos.'),
      repetida: false,
    };
  }

  private cuerpoConflicto(codigo: CuerpoError['codigo'], mensaje: string): CuerpoError {
    return { statusCode: HttpStatus.CONFLICT, codigo, mensaje };
  }

  // ───────────── Consultar ─────────────

  async mias(visitante: UsuarioToken): Promise<ReservaVista[]> {
    const reservas = await this.reservas
      .find({ visitanteId: new Types.ObjectId(visitante.id) })
      .sort({ createdAt: -1 })
      .lean<ReservaLean[]>()
      .exec();
    const salidas = await this.salidas
      .find({ _id: { $in: reservas.map((r) => r.salidaId) } })
      .lean<SalidaLean[]>()
      .exec();
    const destinos = await this.destinos
      .find({ _id: { $in: salidas.map((s) => s.destinoId) } })
      .select('nombre canton')
      .lean<DestinoResumen[]>()
      .exec();
    const conResena = await this.resenas.reservasConResena(reservas.filter((r) => r.estado === 'ASISTIDA').map((r) => r._id));
    const salidaPorId = new Map(salidas.map((s) => [s._id.toString(), s]));
    const destinoPorId = new Map(destinos.map((d) => [d._id.toString(), d]));
    return reservas.map((r) => {
      const salida = salidaPorId.get(r.salidaId.toString());
      return aReservaVista(r, {
        salida,
        destino: salida ? destinoPorId.get(salida.destinoId.toString()) : null,
        tieneResena: conResena.has(r._id.toString()),
      });
    });
  }

  // ───────────── Cancelar (D3) ─────────────

  /**
   * Solo el titular y antes del cierre. Transición condicional CONFIRMADA → CANCELADA; el $inc de cupos
   * se hace SOLO si la transición ocurrió y en la misma transacción. Repetir no libera cupos otra vez (409).
   */
  async cancelar(id: Types.ObjectId, visitante: UsuarioToken): Promise<ReservaVista> {
    const reserva = await this.reservas.findById(id).lean<ReservaLean>().exec();
    if (!reserva) throw ErrorApi.noEncontrado('Esta reserva no existe.');
    if (!reserva.visitanteId.equals(visitante.id)) throw ErrorApi.noPropietario('Esta reserva pertenece a otra cuenta.');

    const { r, salida } = await enTransaccion(this.conn, async (session) => {
      const s = await this.salidas.findById(reserva.salidaId).session(session).lean<SalidaLean>().exec();
      if (!s) throw ErrorApi.noEncontrado();
      if (s.cierreReservas <= new Date()) {
        throw ErrorApi.conflicto('RESERVAS_CERRADAS', 'El plazo para cancelar terminó con el cierre de reservas.');
      }
      const cancelada = await this.reservas
        .findOneAndUpdate(
          { _id: id, visitanteId: reserva.visitanteId, estado: 'CONFIRMADA' },
          { $set: { estado: 'CANCELADA', canceladaEn: new Date() } },
          { session, returnDocument: 'after' },
        )
        .lean<ReservaLean>()
        .exec();
      if (!cancelada) {
        throw ErrorApi.conflicto('TRANSICION_INVALIDA', `Esta reserva ya está ${this.estadoLegible(reserva.estado)}.`);
      }
      const liberada = await this.salidas
        .findOneAndUpdate({ _id: s._id }, { $inc: { cuposDisponibles: cancelada.cupos } }, { session, returnDocument: 'after' })
        .lean<SalidaLean>()
        .exec();
      await this.auditoria.create(
        [{ entidad: 'Reserva', entidadId: id, accion: 'CANCELAR', actorId: reserva.visitanteId, detalle: { cupos: cancelada.cupos } }],
        { session },
      );
      return { r: cancelada, salida: liberada ?? s };
    });
    return aReservaVista(r, { salida });
  }

  // ───────────── Asistencia ─────────────

  /** Solo el operador dueño de la salida, después de fechaInicio, sobre reservas CONFIRMADA. */
  async marcarAsistencia(id: Types.ObjectId, operador: UsuarioToken): Promise<ReservaVista> {
    const reserva = await this.reservas.findById(id).lean<ReservaLean>().exec();
    if (!reserva) throw ErrorApi.noEncontrado('Esta reserva no existe.');
    const salida = await this.salidas.findById(reserva.salidaId).lean<SalidaLean>().exec();
    if (!salida) throw ErrorApi.noEncontrado();
    if (!salida.operadorId.equals(operador.id)) throw ErrorApi.noPropietario('Esta salida pertenece a otro operador.');
    if (salida.fechaInicio > new Date()) {
      throw ErrorApi.conflicto('SALIDA_NO_INICIADA', 'La asistencia se registra cuando la salida ya empezó.');
    }

    const r = await enTransaccion(this.conn, async (session) => {
      const asistida = await this.reservas
        .findOneAndUpdate(
          { _id: id, estado: 'CONFIRMADA' },
          { $set: { estado: 'ASISTIDA', asistidaEn: new Date() } },
          { session, returnDocument: 'after' },
        )
        .lean<ReservaLean>()
        .exec();
      if (!asistida) {
        throw ErrorApi.conflicto('TRANSICION_INVALIDA', `Esta reserva ya está ${this.estadoLegible(reserva.estado)}.`);
      }
      await this.auditoria.create(
        [{ entidad: 'Reserva', entidadId: id, accion: 'ASISTENCIA', actorId: new Types.ObjectId(operador.id) }],
        { session },
      );
      return asistida;
    });
    return aReservaVista(r, { salida });
  }

  private estadoLegible(estado: ReservaLean['estado']): string {
    return { CONFIRMADA: 'confirmada', CANCELADA: 'cancelada', ASISTIDA: 'marcada como asistida' }[estado];
  }
}
