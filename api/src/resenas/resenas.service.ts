import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Connection, Model, QueryFilter, Types } from 'mongoose';
import { Auditoria } from '../auditoria/auditoria.schema';
import type { UsuarioToken } from '../auth/decoradores';
import { ErrorApi, esClaveDuplicada } from '../common/errores';
import { enTransaccion } from '../common/transacciones';
import { pagina, Pagina, PaginacionQuery } from '../common/paginacion';
import { Destino } from '../destinos/destino.schema';
import { Reserva, ReservaLean } from '../reservas/reserva.schema';
import { Salida, SalidaLean } from '../salidas/salida.schema';
import { Usuario } from '../usuarios/usuario.schema';
import { Resena, ResenaLean } from './resena.schema';
import { aResenaVista, ResenaVista } from './resena.vista';
import { AdminResenasQuery, CrearResenaDto, EditarResenaDto } from './resenas.dto';

export interface ResultadoCrear {
  /** 201 si se creó, 200 si ya existía (reenvío del mismo borrador). */
  status: HttpStatus.CREATED | HttpStatus.OK;
  resena: ResenaVista;
}

const MOTIVO_NO_ASISTIDA: Record<ReservaLean['estado'], string> = {
  CONFIRMADA: 'Tu reserva aún no registra asistencia. Podrás reseñar cuando el operador la marque.',
  CANCELADA: 'Esta reserva fue cancelada, así que no admite reseña.',
  ASISTIDA: '',
};

@Injectable()
export class ResenasService {
  constructor(
    @InjectConnection() private readonly conn: Connection,
    @InjectModel(Auditoria.name) private readonly auditoria: Model<Auditoria>,
    @InjectModel(Resena.name) private readonly resenas: Model<Resena>,
    @InjectModel(Reserva.name) private readonly reservas: Model<Reserva>,
    @InjectModel(Salida.name) private readonly salidas: Model<Salida>,
    @InjectModel(Destino.name) private readonly destinos: Model<Destino>,
    @InjectModel(Usuario.name) private readonly usuarios: Model<Usuario>,
  ) {}

  /**
   * D6: primero la idempotencia, después la elegibilidad.
   * Si el borrador ya se sincronizó, el reenvío desde la cola debe reconocerse como hecho (200)
   * aunque la reserva haya cambiado después; validar la elegibilidad primero lo convertiría en un 422 falso.
   */
  async crear(dto: CrearResenaDto, visitante: UsuarioToken): Promise<ResultadoCrear> {
    const visitanteId = new Types.ObjectId(visitante.id);

    const previa = await this.porClientId(visitanteId, dto.clientId);
    if (previa) return { status: HttpStatus.OK, resena: aResenaVista(previa, visitante.nombre, true) };

    const reserva = Types.ObjectId.isValid(dto.reservaId)
      ? await this.reservas.findById(dto.reservaId).lean<ReservaLean>().exec()
      : null;
    // Reserva ajena o inexistente: mismo mensaje, para no revelar reservas de otras cuentas.
    if (!reserva || !reserva.visitanteId.equals(visitanteId)) {
      throw ErrorApi.validacion('NO_ELEGIBLE', 'No encontramos esa reserva en tu cuenta.');
    }
    if (reserva.estado !== 'ASISTIDA') {
      throw ErrorApi.validacion('NO_ELEGIBLE', MOTIVO_NO_ASISTIDA[reserva.estado]);
    }
    const salida = await this.salidas.findById(reserva.salidaId).select('destinoId').lean<Pick<SalidaLean, '_id' | 'destinoId'>>().exec();
    if (!salida) throw ErrorApi.validacion('NO_ELEGIBLE', 'La salida de esta reserva ya no existe.');

    try {
      const doc = await this.resenas.create({
        reservaId: reserva._id,
        clientId: dto.clientId,
        visitanteId,
        destinoId: salida.destinoId,
        salidaId: reserva.salidaId,
        calificacion: dto.calificacion,
        texto: dto.texto,
      });
      const creada = doc.toObject<ResenaLean>();
      return { status: HttpStatus.CREATED, resena: aResenaVista(creada, visitante.nombre, true) };
    } catch (err) {
      if (!esClaveDuplicada(err)) throw err;
      // Dos envíos simultáneos del mismo borrador: el otro ganó; se responde lo que quedó guardado.
      // Si el choque fue con {reservaId}, existe OTRO borrador ya sincronizado para esa reserva → 409.
      const ganadora = await this.porClientId(visitanteId, dto.clientId);
      if (ganadora) return { status: HttpStatus.OK, resena: aResenaVista(ganadora, visitante.nombre, true) };
      throw ErrorApi.conflicto('RESENA_YA_EXISTE', 'Ya dejaste una reseña para esta salida desde otro borrador.');
    }
  }

  /** Reseñas del visitante, incluidas las ocultas con su motivo. */
  async mias(visitante: UsuarioToken): Promise<ResenaVista[]> {
    const lista = await this.resenas
      .find({ visitanteId: new Types.ObjectId(visitante.id) })
      .sort({ createdAt: -1 })
      .lean<ResenaLean[]>()
      .exec();
    return lista.map((r) => aResenaVista(r, visitante.nombre, true));
  }

  /** Listado público: solo visibles, sin datos de moderación. */
  async deDestino(destinoId: Types.ObjectId, q: PaginacionQuery): Promise<Pagina<ResenaVista>> {
    const existe = await this.destinos.exists({ _id: destinoId }).exec();
    if (!existe) throw ErrorApi.noEncontrado('Este destino no existe.');
    const filtro = { destinoId, visible: true };
    const [items, total] = await Promise.all([
      this.resenas
        .find(filtro)
        .sort({ createdAt: -1 })
        .skip((q.page - 1) * q.limit)
        .limit(q.limit)
        .lean<ResenaLean[]>()
        .exec(),
      this.resenas.countDocuments(filtro).exec(),
    ]);
    const autores = await this.nombres(items.map((r) => r.visitanteId));
    return pagina(
      items.map((r) => aResenaVista(r, autores.get(r.visitanteId.toString()) ?? 'Visitante', false)),
      total,
      q,
    );
  }

  /** El autor edita calificación y texto. Una reseña oculta sigue oculta: mostrarla es decisión del admin. */
  async editar(id: Types.ObjectId, dto: EditarResenaDto, visitante: UsuarioToken): Promise<ResenaVista> {
    if (dto.calificacion === undefined && dto.texto === undefined) {
      throw ErrorApi.validacion('VALIDACION', 'No hay cambios que guardar.', [
        { campo: 'texto', mensaje: 'Cambia la calificación o el texto.' },
      ]);
    }
    const actual = await this.resenas.findById(id).lean<ResenaLean>().exec();
    if (!actual) throw ErrorApi.noEncontrado('Esta reseña no existe.');
    if (!actual.visitanteId.equals(visitante.id)) throw ErrorApi.noPropietario('Esta reseña es de otra cuenta.');
    const cambios: Partial<Pick<Resena, 'calificacion' | 'texto'>> = {};
    if (dto.calificacion !== undefined) cambios.calificacion = dto.calificacion;
    if (dto.texto !== undefined) cambios.texto = dto.texto;
    const r = await this.resenas
      .findByIdAndUpdate(id, { $set: cambios }, { returnDocument: 'after', runValidators: true })
      .lean<ResenaLean>()
      .exec();
    if (!r) throw ErrorApi.noEncontrado('Esta reseña no existe.');
    return aResenaVista(r, visitante.nombre, true);
  }

  /**
   * Transición condicional visible → oculta (D3): con dos admins a la vez, solo uno la aplica
   * y el otro recibe 409. El ocultamiento y su registro de auditoría se confirman juntos.
   */
  async ocultar(id: Types.ObjectId, motivo: string | undefined, admin: UsuarioToken): Promise<ResenaVista> {
    if (!motivo || motivo.length < 5) {
      throw ErrorApi.validacion('MOTIVO_REQUERIDO', 'Indica el motivo: el autor lo verá junto a su reseña.', [
        { campo: 'motivo', mensaje: 'Escribe al menos 5 caracteres.' },
      ]);
    }
    const actorId = new Types.ObjectId(admin.id);
    const r = await enTransaccion(this.conn, async (session) => {
      const oculta = await this.resenas
        .findOneAndUpdate(
          { _id: id, visible: true },
          { $set: { visible: false, ocultamiento: { actorId, fecha: new Date(), motivo } } },
          { session, returnDocument: 'after' },
        )
        .lean<ResenaLean>()
        .exec();
      if (!oculta) {
        const existe = await this.resenas.exists({ _id: id }).session(session).exec();
        if (!existe) throw ErrorApi.noEncontrado('Esta reseña no existe.');
        throw ErrorApi.conflicto('TRANSICION_INVALIDA', 'Esta reseña ya está oculta.');
      }
      await this.auditoria.create([{ entidad: 'Resena', entidadId: id, accion: 'OCULTAR', actorId, detalle: { motivo } }], { session });
      return oculta;
    });
    return this.conAutorYDestino(r);
  }

  async mostrar(id: Types.ObjectId, admin: UsuarioToken): Promise<ResenaVista> {
    const actorId = new Types.ObjectId(admin.id);
    const r = await enTransaccion(this.conn, async (session) => {
      const antes = await this.resenas.findOne({ _id: id }).session(session).lean<ResenaLean>().exec();
      if (!antes) throw ErrorApi.noEncontrado('Esta reseña no existe.');
      const visible = await this.resenas
        .findOneAndUpdate({ _id: id, visible: false }, { $set: { visible: true, ocultamiento: null } }, { session, returnDocument: 'after' })
        .lean<ResenaLean>()
        .exec();
      if (!visible) throw ErrorApi.conflicto('TRANSICION_INVALIDA', 'Esta reseña ya está visible.');
      // El motivo anterior queda en la auditoría aunque el documento lo limpie.
      await this.auditoria.create(
        [{ entidad: 'Resena', entidadId: id, accion: 'MOSTRAR', actorId, detalle: { motivoAnterior: antes.ocultamiento?.motivo ?? null } }],
        { session },
      );
      return visible;
    });
    return this.conAutorYDestino(r);
  }

  /** Bandeja de moderación: todas (o filtradas por visibilidad), las más nuevas primero. */
  async paraModerar(q: AdminResenasQuery): Promise<Pagina<ResenaVista>> {
    const filtro: QueryFilter<Resena> = q.visible === undefined ? {} : { visible: q.visible };
    const [items, total] = await Promise.all([
      this.resenas
        .find(filtro)
        .sort({ createdAt: -1, _id: -1 })
        .skip((q.page - 1) * q.limit)
        .limit(q.limit)
        .lean<ResenaLean[]>()
        .exec(),
      this.resenas.countDocuments(filtro).exec(),
    ]);
    const [autores, destinos] = await Promise.all([
      this.nombres(items.map((r) => r.visitanteId)),
      this.nombresDestino(items.map((r) => r.destinoId)),
    ]);
    return pagina(
      items.map((r) => ({
        ...aResenaVista(r, autores.get(r.visitanteId.toString()) ?? 'Visitante', true),
        destino: { id: r.destinoId.toString(), nombre: destinos.get(r.destinoId.toString()) ?? 'Destino' },
      })),
      total,
      q,
    );
  }

  /** Promedio de reseñas visibles por destino (null si no tiene). Se calcula al leer: nunca queda desfasado. */
  async promedios(destinoIds: Types.ObjectId[]): Promise<Map<string, number>> {
    if (!destinoIds.length) return new Map();
    const filas = await this.resenas
      .aggregate<{ _id: Types.ObjectId; promedio: number }>([
        { $match: { destinoId: { $in: destinoIds }, visible: true } },
        { $group: { _id: '$destinoId', promedio: { $avg: '$calificacion' } } },
      ])
      .exec();
    return new Map(filas.map((f) => [f._id.toString(), Math.round(f.promedio * 100) / 100]));
  }

  private async conAutorYDestino(r: ResenaLean): Promise<ResenaVista> {
    const [autores, destinos] = await Promise.all([this.nombres([r.visitanteId]), this.nombresDestino([r.destinoId])]);
    return {
      ...aResenaVista(r, autores.get(r.visitanteId.toString()) ?? 'Visitante', true),
      destino: { id: r.destinoId.toString(), nombre: destinos.get(r.destinoId.toString()) ?? 'Destino' },
    };
  }

  private async nombresDestino(ids: Types.ObjectId[]): Promise<Map<string, string>> {
    const filas = await this.destinos
      .find({ _id: { $in: ids } })
      .select('nombre')
      .lean<{ _id: Types.ObjectId; nombre: string }[]>()
      .exec();
    return new Map(filas.map((d) => [d._id.toString(), d.nombre]));
  }

  /** Reservas (de la lista dada) que ya tienen reseña: alimenta `tieneResena` en Mis reservas. */
  async reservasConResena(reservaIds: Types.ObjectId[]): Promise<Set<string>> {
    if (!reservaIds.length) return new Set();
    const filas = await this.resenas
      .find({ reservaId: { $in: reservaIds } })
      .select('reservaId')
      .lean<Pick<ResenaLean, 'reservaId'>[]>()
      .exec();
    return new Set(filas.map((f) => f.reservaId.toString()));
  }

  private porClientId(visitanteId: Types.ObjectId, clientId: string): Promise<ResenaLean | null> {
    return this.resenas.findOne({ visitanteId, clientId }).lean<ResenaLean>().exec();
  }

  private async nombres(ids: Types.ObjectId[]): Promise<Map<string, string>> {
    const filas = await this.usuarios
      .find({ _id: { $in: ids } })
      .select('nombre')
      .lean<{ _id: Types.ObjectId; nombre: string }[]>()
      .exec();
    return new Map(filas.map((u) => [u._id.toString(), u.nombre]));
  }
}
