import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, PipelineStage, Types } from 'mongoose';
import type { Canton } from '../common/dominio';
import { ErrorApi } from '../common/errores';
import { Destino } from '../destinos/destino.schema';
import { Salida } from '../salidas/salida.schema';
import { IndicadoresQuery } from './indicadores.dto';

export interface Indicadores {
  filtros: { canton: Canton | null; desde: string | null; hasta: string | null };
  /** Salidas no canceladas dentro del filtro. */
  salidas: number;
  /** Cantidad de reservas (no de cupos) por estado. */
  reservasPorEstado: { CONFIRMADA: number; CANCELADA: number; ASISTIDA: number };
  /** Σ cupos de reservas CONFIRMADA + ASISTIDA. */
  cuposOcupados: number;
  capacidadTotal: number;
  /** cuposOcupados / capacidadTotal; null si no hay capacidad ("Sin datos", no 0 %). */
  ocupacion: number | null;
  /** Promedio de todas las reseñas visibles de esas salidas; null si no hay. */
  calificacionPromedio: number | null;
  resenasVisibles: number;
}

interface FilaAgregada {
  salidas: number;
  capacidadTotal: number;
  confirmadas: number;
  canceladas: number;
  asistidas: number;
  cuposOcupados: number;
  sumaCalificaciones: number;
  resenasVisibles: number;
}

/**
 * D5. Se parte de las SALIDAS no canceladas del periodo y se suman sus reservas y reseñas visibles.
 * El cantón filtra por destino en TODOS sus estados, incluido ARCHIVADO: archivar solo saca un destino
 * del catálogo; si lo excluyera, las cifras de un periodo pasado cambiarían al archivar.
 */
@Injectable()
export class IndicadoresService {
  constructor(
    @InjectModel(Salida.name) private readonly salidas: Model<Salida>,
    @InjectModel(Destino.name) private readonly destinos: Model<Destino>,
  ) {}

  async calcular(q: IndicadoresQuery): Promise<Indicadores> {
    const desde = q.desde ? new Date(q.desde) : null;
    const hasta = q.hasta ? new Date(q.hasta) : null;
    if (desde && hasta && desde > hasta) {
      throw ErrorApi.validacion('VALIDACION', 'La fecha inicial debe ser anterior a la final.', [
        { campo: 'hasta', mensaje: 'Debe ser igual o posterior a "desde".' },
      ]);
    }

    const filtroSalida: Record<string, unknown> = { estado: { $ne: 'CANCELADA' } };
    if (desde || hasta) {
      filtroSalida.fechaInicio = { ...(desde ? { $gte: desde } : {}), ...(hasta ? { $lte: hasta } : {}) };
    }
    if (q.canton) {
      const ids = await this.destinos.find({ canton: q.canton }).distinct('_id').exec();
      filtroSalida.destinoId = { $in: ids as Types.ObjectId[] };
    }

    const pipeline: PipelineStage[] = [
      { $match: filtroSalida },
      {
        $lookup: {
          from: 'reservas',
          localField: '_id',
          foreignField: 'salidaId',
          as: 'r',
          pipeline: [{ $group: { _id: '$estado', n: { $sum: 1 }, cupos: { $sum: '$cupos' } } }],
        },
      },
      {
        $lookup: {
          from: 'resenas',
          localField: '_id',
          foreignField: 'salidaId',
          as: 'v',
          pipeline: [{ $match: { visible: true } }, { $group: { _id: null, suma: { $sum: '$calificacion' }, n: { $sum: 1 } } }],
        },
      },
      {
        $group: {
          _id: null,
          salidas: { $sum: 1 },
          capacidadTotal: { $sum: '$capacidad' },
          confirmadas: { $sum: sumaDe('CONFIRMADA', 'n') },
          canceladas: { $sum: sumaDe('CANCELADA', 'n') },
          asistidas: { $sum: sumaDe('ASISTIDA', 'n') },
          cuposOcupados: { $sum: { $add: [sumaDe('CONFIRMADA', 'cupos'), sumaDe('ASISTIDA', 'cupos')] } },
          sumaCalificaciones: { $sum: { $ifNull: [{ $first: '$v.suma' }, 0] } },
          resenasVisibles: { $sum: { $ifNull: [{ $first: '$v.n' }, 0] } },
        },
      },
    ];
    const [f] = await this.salidas.aggregate<FilaAgregada>(pipeline).exec();

    const capacidad = f?.capacidadTotal ?? 0;
    const ocupados = f?.cuposOcupados ?? 0;
    const resenas = f?.resenasVisibles ?? 0;
    return {
      filtros: { canton: q.canton ?? null, desde: desde?.toISOString() ?? null, hasta: hasta?.toISOString() ?? null },
      salidas: f?.salidas ?? 0,
      reservasPorEstado: { CONFIRMADA: f?.confirmadas ?? 0, CANCELADA: f?.canceladas ?? 0, ASISTIDA: f?.asistidas ?? 0 },
      cuposOcupados: ocupados,
      capacidadTotal: capacidad,
      ocupacion: capacidad > 0 ? Math.round((ocupados / capacidad) * 10000) / 10000 : null,
      calificacionPromedio: resenas > 0 ? Math.round(((f?.sumaCalificaciones ?? 0) / resenas) * 100) / 100 : null,
      resenasVisibles: resenas,
    };
  }
}

/** Σ del campo `campo` del grupo de reservas con ese estado (0 si no hay). */
function sumaDe(estado: string, campo: 'n' | 'cupos'): Record<string, unknown> {
  return {
    $sum: {
      $map: {
        input: { $filter: { input: '$r', as: 'g', cond: { $eq: ['$$g._id', estado] } } },
        as: 'g',
        in: `$$g.${campo}`,
      },
    },
  };
}
