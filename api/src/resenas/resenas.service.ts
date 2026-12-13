import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import type { UsuarioToken } from '../auth/decoradores';
import { ErrorApi, esClaveDuplicada } from '../common/errores';
import { pagina, Pagina, PaginacionQuery } from '../common/paginacion';
import { Destino } from '../destinos/destino.schema';
import { Reserva, ReservaLean } from '../reservas/reserva.schema';
import { Salida, SalidaLean } from '../salidas/salida.schema';
import { Usuario } from '../usuarios/usuario.schema';
import { Resena, ResenaLean } from './resena.schema';
import { aResenaVista, ResenaVista } from './resena.vista';
import { CrearResenaDto } from './resenas.dto';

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
