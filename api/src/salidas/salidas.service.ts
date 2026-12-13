import { Injectable } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Connection, Model, QueryFilter, Types } from 'mongoose';
import { Auditoria } from '../auditoria/auditoria.schema';
import type { UsuarioToken } from '../auth/decoradores';
import { DetalleError, ErrorApi } from '../common/errores';
import { enTransaccion } from '../common/transacciones';
import { Destino } from '../destinos/destino.schema';
import { ESTADOS_ACTIVOS, Reserva, ReservaLean } from '../reservas/reserva.schema';
import { Usuario } from '../usuarios/usuario.schema';
import { aSalidaVista, Salida, SalidaLean, SalidaVista } from './salida.schema';
import { ActualizarSalidaDto, CrearSalidaDto, SalidasOperadorQuery } from './salidas.dto';

export interface ReservaDeSalidaVista {
  id: string;
  visitante: { id: string; nombre: string };
  cupos: number;
  estado: ReservaLean['estado'];
  createdAt: string;
}

@Injectable()
export class SalidasService {
  constructor(
    @InjectConnection() private readonly conn: Connection,
    @InjectModel(Salida.name) private readonly salidas: Model<Salida>,
    @InjectModel(Destino.name) private readonly destinos: Model<Destino>,
    @InjectModel(Reserva.name) private readonly reservas: Model<Reserva>,
    @InjectModel(Usuario.name) private readonly usuarios: Model<Usuario>,
    @InjectModel(Auditoria.name) private readonly auditoria: Model<Auditoria>,
  ) {}

  // ───────────── Lectura ─────────────

  /**
   * Público: próximas salidas PROGRAMADA de un destino PUBLICADO.
   * El dueño y el admin ven todas (pasadas, canceladas, de destinos no publicados).
   */
  async deDestino(destinoId: Types.ObjectId, usuario?: UsuarioToken): Promise<SalidaVista[]> {
    const destino = await this.destinos.findById(destinoId).select('estado operadorId').lean().exec();
    if (!destino) throw ErrorApi.noEncontrado('Este destino no está disponible.');
    const privilegiado = !!usuario && (usuario.rol === 'ADMIN' || destino.operadorId.equals(usuario.id));
    if (destino.estado !== 'PUBLICADO' && !privilegiado) throw ErrorApi.noEncontrado('Este destino no está disponible.');

    const ahora = new Date();
    const filtro: QueryFilter<Salida> = { destinoId };
    if (!privilegiado) Object.assign(filtro, { estado: 'PROGRAMADA', fechaInicio: { $gt: ahora } });
    const lista = await this.salidas.find(filtro).sort({ fechaInicio: 1 }).lean<SalidaLean[]>().exec();
    return lista.map((s) => aSalidaVista(s, ahora));
  }

  async detalle(id: Types.ObjectId, usuario?: UsuarioToken): Promise<SalidaVista> {
    const s = await this.salidas.findById(id).lean<SalidaLean>().exec();
    if (!s) throw ErrorApi.noEncontrado();
    // reutiliza la regla de visibilidad del destino
    const visibles = await this.deDestino(s.destinoId, usuario);
    const encontrada = visibles.find((v) => v.id === s._id.toString());
    if (!encontrada) throw ErrorApi.noEncontrado();
    return encontrada;
  }

  async delOperador(operador: UsuarioToken, q: SalidasOperadorQuery): Promise<SalidaVista[]> {
    const filtro: QueryFilter<Salida> = { operadorId: new Types.ObjectId(operador.id) };
    if (q.desde || q.hasta) {
      filtro.fechaInicio = { ...(q.desde ? { $gte: q.desde } : {}), ...(q.hasta ? { $lte: q.hasta } : {}) };
    }
    const lista = await this.salidas.find(filtro).sort({ fechaInicio: 1 }).lean<SalidaLean[]>().exec();
    return lista.map((s) => aSalidaVista(s));
  }

  /** Solo el operador dueño: lista para registrar asistencia. */
  async reservasDeSalida(salidaId: Types.ObjectId, operador: UsuarioToken): Promise<ReservaDeSalidaVista[]> {
    await this.buscarPropia(salidaId, operador);
    const reservas = await this.reservas.find({ salidaId }).sort({ createdAt: 1 }).lean<ReservaLean[]>().exec();
    const visitantes = await this.usuarios
      .find({ _id: { $in: reservas.map((r) => r.visitanteId) } })
      .select('nombre')
      .lean()
      .exec();
    const nombres = new Map(visitantes.map((v) => [v._id.toString(), v.nombre]));
    return reservas.map((r) => ({
      id: r._id.toString(),
      visitante: { id: r.visitanteId.toString(), nombre: nombres.get(r.visitanteId.toString()) ?? '—' },
      cupos: r.cupos,
      estado: r.estado,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  // ───────────── Escritura (operador dueño) ─────────────

  /** Permitido en cualquier estado del destino salvo ARCHIVADO, incluido PUBLICADO (D7). */
  async crear(destinoId: Types.ObjectId, dto: CrearSalidaDto, operador: UsuarioToken): Promise<SalidaVista> {
    const destino = await this.destinos.findById(destinoId).select('estado operadorId').lean().exec();
    if (!destino) throw ErrorApi.noEncontrado('Este destino no está disponible.');
    if (!destino.operadorId.equals(operador.id)) throw ErrorApi.noPropietario('Este destino pertenece a otro operador.');
    if (destino.estado === 'ARCHIVADO') {
      throw ErrorApi.conflicto('SALIDA_NO_DISPONIBLE', 'El destino está archivado: no se pueden programar salidas.');
    }
    this.validarFechas(dto.fechaInicio, dto.cierreReservas, true);

    const creada = await this.salidas.create({
      destinoId,
      operadorId: destino.operadorId,
      fechaInicio: dto.fechaInicio,
      cierreReservas: dto.cierreReservas,
      capacidad: dto.capacidad,
      cuposDisponibles: dto.capacidad,
      estado: 'PROGRAMADA',
    });
    return aSalidaVista(creada.toObject<SalidaLean>());
  }

  /**
   * Con reservas activas (CONFIRMADA/ASISTIDA) no se cambian fechas ni capacidad → 409 SALIDA_CON_RESERVAS.
   * Verificación y escritura van en la misma transacción. Como una reserva nueva también escribe la salida
   * ($inc de cupos), si ambas corren a la vez una de las dos transacciones recibe WriteConflict y se reintenta:
   * en el reintento ya ve la reserva. No puede colarse una reserva entre la verificación y el cambio.
   */
  async actualizar(id: Types.ObjectId, dto: ActualizarSalidaDto, operador: UsuarioToken): Promise<SalidaVista> {
    if (dto.fechaInicio === undefined && dto.cierreReservas === undefined && dto.capacidad === undefined) {
      throw ErrorApi.validacion('VALIDACION', 'No enviaste ningún cambio.');
    }
    const actual = await this.buscarPropia(id, operador);
    await this.exigirDestinoNoArchivado(actual.destinoId);
    if (actual.estado !== 'PROGRAMADA') {
      throw ErrorApi.conflicto('TRANSICION_INVALIDA', 'La salida está cancelada: ya no se puede editar.');
    }
    const fechaInicio = dto.fechaInicio ?? actual.fechaInicio;
    const cierreReservas = dto.cierreReservas ?? actual.cierreReservas;
    this.validarFechas(fechaInicio, cierreReservas, dto.fechaInicio !== undefined || dto.cierreReservas !== undefined);

    const actualizada = await enTransaccion(this.conn, async (session) => {
      const activas = await this.reservas
        .exists({ salidaId: id, estado: { $in: ESTADOS_ACTIVOS } })
        .session(session)
        .exec();
      if (activas) {
        throw ErrorApi.conflicto(
          'SALIDA_CON_RESERVAS',
          'Esta salida ya tiene reservas: no se pueden cambiar la fecha ni la capacidad.',
        );
      }
      const set: Partial<Salida> = { fechaInicio, cierreReservas };
      if (dto.capacidad !== undefined) {
        set.capacidad = dto.capacidad;
        set.cuposDisponibles = dto.capacidad; // sin reservas activas, todos los cupos están libres
      }
      const s = await this.salidas
        .findOneAndUpdate({ _id: id, operadorId: actual.operadorId, estado: 'PROGRAMADA' }, { $set: set }, {
          session,
          returnDocument: 'after',
          runValidators: true,
        })
        .lean<SalidaLean>()
        .exec();
      if (!s) throw ErrorApi.conflicto('TRANSICION_INVALIDA', 'La salida cambió mientras tanto. Recarga e intenta otra vez.');
      await this.auditoria.create(
        [{ entidad: 'Salida', entidadId: id, accion: 'EDITAR', actorId: new Types.ObjectId(operador.id), detalle: { ...dto } }],
        { session },
      );
      return s;
    });
    return aSalidaVista(actualizada);
  }

  /** PROGRAMADA → CANCELADA, solo sin reservas activas (mismo razonamiento transaccional que actualizar). */
  async cancelar(id: Types.ObjectId, operador: UsuarioToken): Promise<SalidaVista> {
    await this.buscarPropia(id, operador);
    const s = await enTransaccion(this.conn, async (session) => {
      const activas = await this.reservas
        .exists({ salidaId: id, estado: { $in: ESTADOS_ACTIVOS } })
        .session(session)
        .exec();
      if (activas) {
        throw ErrorApi.conflicto('SALIDA_CON_RESERVAS', 'No puedes cancelar una salida que ya tiene reservas.');
      }
      const r = await this.salidas
        .findOneAndUpdate({ _id: id, estado: 'PROGRAMADA' }, { $set: { estado: 'CANCELADA' } }, { session, returnDocument: 'after' })
        .lean<SalidaLean>()
        .exec();
      if (!r) throw ErrorApi.conflicto('TRANSICION_INVALIDA', 'La salida ya estaba cancelada.');
      await this.auditoria.create(
        [{ entidad: 'Salida', entidadId: id, accion: 'CANCELAR', actorId: new Types.ObjectId(operador.id) }],
        { session },
      );
      return r;
    });
    return aSalidaVista(s);
  }

  // ───────────── Apoyo ─────────────

  private async buscarPropia(id: Types.ObjectId, operador: UsuarioToken): Promise<SalidaLean> {
    const s = await this.salidas.findById(id).lean<SalidaLean>().exec();
    if (!s) throw ErrorApi.noEncontrado();
    if (!s.operadorId.equals(operador.id)) throw ErrorApi.noPropietario('Esta salida pertenece a otro operador.');
    return s;
  }

  private async exigirDestinoNoArchivado(destinoId: Types.ObjectId): Promise<void> {
    const d = await this.destinos.findById(destinoId).select('estado').lean().exec();
    if (d?.estado === 'ARCHIVADO') {
      throw ErrorApi.conflicto('SALIDA_NO_DISPONIBLE', 'El destino está archivado: sus salidas ya no se editan.');
    }
  }

  private validarFechas(fechaInicio: Date, cierreReservas: Date, exigirFuturo: boolean): void {
    const detalles: DetalleError[] = [];
    const ahora = new Date();
    if (cierreReservas >= fechaInicio) {
      detalles.push({ campo: 'cierreReservas', mensaje: 'El cierre de reservas debe ser antes del inicio de la salida.' });
    }
    if (exigirFuturo && fechaInicio <= ahora) {
      detalles.push({ campo: 'fechaInicio', mensaje: 'La salida debe ser en el futuro.' });
    }
    if (exigirFuturo && cierreReservas <= ahora) {
      detalles.push({ campo: 'cierreReservas', mensaje: 'El cierre de reservas debe ser en el futuro.' });
    }
    if (detalles.length) throw ErrorApi.validacion('VALIDACION', 'Revisa las fechas de la salida.', detalles);
  }
}
