import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { QueryFilter, Model, Types } from 'mongoose';
import type { UsuarioToken } from '../auth/decoradores';
import { Categoria } from '../categorias/categoria.schema';
import { EstadoDestino, escaparRegex, normalizarTexto } from '../common/dominio';
import { ErrorApi } from '../common/errores';
import { Pagina, pagina } from '../common/paginacion';
import { ResenasService } from '../resenas/resenas.service';
import { Destino } from './destino.schema';
import { aDestinoVista, DestinoLean, DestinoVista, textoBusqueda } from './destino.vista';
import {
  ActualizarDestinoDto,
  AdminDestinosQuery,
  CatalogoQuery,
  CrearDestinoDto,
  OperadorDestinosQuery,
} from './destinos.dto';

interface OpcionesTransicion {
  desde: EstadoDestino[];
  a: EstadoDestino;
  actor: UsuarioToken;
  motivo?: string | null;
  /** true: solo el operador dueño puede ejecutarla (además del rol que exige el controlador). */
  soloDueno: boolean;
}

@Injectable()
export class DestinosService {
  constructor(
    @InjectModel(Destino.name) private readonly destinos: Model<Destino>,
    @InjectModel(Categoria.name) private readonly categorias: Model<Categoria>,
    private readonly resenas: ResenasService,
  ) {}

  // ───────────── Lectura ─────────────

  /** Catálogo público: SOLO PUBLICADO. */
  async catalogo(q: CatalogoQuery): Promise<Pagina<DestinoVista>> {
    const filtro: QueryFilter<Destino> = { estado: 'PUBLICADO' };
    if (q.canton) filtro.canton = q.canton;
    if (q.categoria) {
      const cat = await this.categorias.findOne({ slug: q.categoria }).select('_id').lean().exec();
      if (!cat) return pagina([], 0, q);
      filtro.categoriaId = cat._id;
    }
    const texto = q.q ? normalizarTexto(q.q) : '';
    if (texto) filtro.busqueda = { $regex: escaparRegex(texto) };
    return this.paginar(filtro, q, false);
  }

  /**
   * Detalle. PUBLICADO es público. En cualquier otro estado solo lo ven su operador y el admin;
   * para el resto responde 404 (no se revela que existe).
   */
  async detalle(id: Types.ObjectId, usuario?: UsuarioToken): Promise<DestinoVista> {
    const d = await this.buscarLean(id);
    const privilegiado = !!usuario && (usuario.rol === 'ADMIN' || d.operadorId.equals(usuario.id));
    if (d.estado !== 'PUBLICADO' && !privilegiado) throw ErrorApi.noEncontrado('Este destino no está disponible.');
    return this.vista(d, privilegiado);
  }

  listarDelOperador(usuario: UsuarioToken, q: OperadorDestinosQuery): Promise<Pagina<DestinoVista>> {
    const filtro: QueryFilter<Destino> = { operadorId: new Types.ObjectId(usuario.id) };
    if (q.estado) filtro.estado = q.estado;
    return this.paginar(filtro, q, true);
  }

  listarAdmin(q: AdminDestinosQuery): Promise<Pagina<DestinoVista>> {
    const filtro: QueryFilter<Destino> = {};
    if (q.estado) filtro.estado = q.estado;
    if (q.canton) filtro.canton = q.canton;
    return this.paginar(filtro, q, true);
  }

  // ───────────── Escritura del operador ─────────────

  async crear(dto: CrearDestinoDto, operador: UsuarioToken): Promise<DestinoVista> {
    await this.exigirCategoria(dto.categoriaId);
    const ahora = new Date();
    const creado = await this.destinos.create({
      operadorId: new Types.ObjectId(operador.id), // del token, nunca del cuerpo
      nombre: dto.nombre,
      descripcion: dto.descripcion,
      canton: dto.canton,
      categoriaId: new Types.ObjectId(dto.categoriaId),
      imagenes: dto.imagenes ?? [],
      ubicacion: { type: 'Point', coordinates: [dto.coordenadas.lng, dto.coordenadas.lat] },
      estado: 'BORRADOR',
      historial: [{ de: null, a: 'BORRADOR', actorId: new Types.ObjectId(operador.id), fecha: ahora, motivo: null }],
      busqueda: textoBusqueda(dto.nombre, dto.canton, dto.descripcion),
    });
    return this.vista(await this.buscarLean(creado._id), true);
  }

  /**
   * Editar: 404 si no existe → 403 si es de otro operador → 409 si no está en BORRADOR.
   * La escritura es condicional (operadorId + estado en el filtro): si entre la lectura y la escritura
   * alguien lo envió a revisión, no se pisa el cambio de estado.
   */
  async actualizar(id: Types.ObjectId, dto: ActualizarDestinoDto, operador: UsuarioToken): Promise<DestinoVista> {
    if (Object.keys(dto).length === 0) {
      throw ErrorApi.validacion('VALIDACION', 'No enviaste ningún cambio.');
    }
    const actual = await this.destinos.findById(id).select('+busqueda').lean<DestinoLean>().exec();
    if (!actual) throw ErrorApi.noEncontrado();
    this.exigirDueno(actual, operador);
    if (actual.estado !== 'BORRADOR') throw this.noEditable(actual.estado);
    if (dto.categoriaId) await this.exigirCategoria(dto.categoriaId);

    const set: Record<string, unknown> = {};
    if (dto.nombre !== undefined) set.nombre = dto.nombre;
    if (dto.descripcion !== undefined) set.descripcion = dto.descripcion;
    if (dto.canton !== undefined) set.canton = dto.canton;
    if (dto.categoriaId !== undefined) set.categoriaId = new Types.ObjectId(dto.categoriaId);
    if (dto.imagenes !== undefined) set.imagenes = dto.imagenes;
    if (dto.coordenadas !== undefined) {
      set.ubicacion = { type: 'Point', coordinates: [dto.coordenadas.lng, dto.coordenadas.lat] };
    }
    set.busqueda = textoBusqueda(
      dto.nombre ?? actual.nombre,
      dto.canton ?? actual.canton,
      dto.descripcion ?? actual.descripcion,
    );

    const actualizado = await this.destinos
      .findOneAndUpdate(
        { _id: id, operadorId: new Types.ObjectId(operador.id), estado: 'BORRADOR' },
        { $set: set },
        { returnDocument: 'after', runValidators: true },
      )
      .exec();
    if (!actualizado) throw this.noEditable('EN_REVISION');
    return this.vista(await this.buscarLean(id), true);
  }

  // ───────────── Flujo de publicación ─────────────

  enviarARevision(id: Types.ObjectId, operador: UsuarioToken): Promise<DestinoVista> {
    return this.transicionar(id, { desde: ['BORRADOR'], a: 'EN_REVISION', actor: operador, soloDueno: true });
  }

  publicar(id: Types.ObjectId, admin: UsuarioToken): Promise<DestinoVista> {
    return this.transicionar(id, { desde: ['EN_REVISION'], a: 'PUBLICADO', actor: admin, soloDueno: false });
  }

  devolverABorrador(id: Types.ObjectId, admin: UsuarioToken, motivo: string | undefined): Promise<DestinoVista> {
    if (!motivo) {
      throw ErrorApi.validacion('MOTIVO_REQUERIDO', 'Indica el motivo para que el operador sepa qué corregir.', [
        { campo: 'motivo', mensaje: 'El motivo es obligatorio.' },
      ]);
    }
    return this.transicionar(id, {
      desde: ['EN_REVISION', 'PUBLICADO'],
      a: 'BORRADOR',
      actor: admin,
      motivo,
      soloDueno: false,
    });
  }

  archivar(id: Types.ObjectId, admin: UsuarioToken, motivo: string | undefined): Promise<DestinoVista> {
    return this.transicionar(id, {
      desde: ['BORRADOR', 'EN_REVISION', 'PUBLICADO'],
      a: 'ARCHIVADO',
      actor: admin,
      motivo: motivo || null,
      soloDueno: false,
    });
  }

  /**
   * Transición condicional: se lee el estado, se valida y se escribe con `estado: <leído>` en el filtro.
   * Si otro actor cambió el estado en medio, findOneAndUpdate no coincide → 409 (nunca dos transiciones
   * sobre el mismo estado de origen).
   */
  private async transicionar(id: Types.ObjectId, o: OpcionesTransicion): Promise<DestinoVista> {
    const actual = await this.destinos.findById(id).select('estado operadorId').lean().exec();
    if (!actual) throw ErrorApi.noEncontrado();
    if (o.soloDueno) this.exigirDueno(actual, o.actor);
    if (!o.desde.includes(actual.estado)) {
      throw ErrorApi.conflicto(
        'TRANSICION_INVALIDA',
        `No se puede pasar de ${actual.estado} a ${o.a}.`,
      );
    }
    const res = await this.destinos
      .findOneAndUpdate(
        { _id: id, estado: actual.estado },
        {
          $set: { estado: o.a },
          $push: {
            historial: {
              de: actual.estado,
              a: o.a,
              actorId: new Types.ObjectId(o.actor.id),
              fecha: new Date(),
              motivo: o.motivo ?? null,
            },
          },
        },
        { returnDocument: 'after' },
      )
      .exec();
    if (!res) {
      throw ErrorApi.conflicto('TRANSICION_INVALIDA', 'El destino cambió de estado mientras tanto. Recarga e intenta otra vez.');
    }
    return this.vista(await this.buscarLean(id), true);
  }

  // ───────────── Apoyo ─────────────

  private async paginar(
    filtro: QueryFilter<Destino>,
    q: { page: number; limit: number },
    incluirHistorial: boolean,
  ): Promise<Pagina<DestinoVista>> {
    const [items, total] = await Promise.all([
      this.destinos
        .find(filtro)
        .sort({ nombre: 1, _id: 1 })
        .skip((q.page - 1) * q.limit)
        .limit(q.limit)
        .populate('categoriaId')
        .lean<DestinoLean[]>()
        .exec(),
      this.destinos.countDocuments(filtro).exec(),
    ]);
    const promedios = await this.resenas.promedios(items.map((d) => d._id));
    return pagina(
      items.map((d) => aDestinoVista(d, incluirHistorial, promedios.get(d._id.toString()) ?? null)),
      total,
      q,
    );
  }

  private async vista(d: DestinoLean, incluirHistorial: boolean): Promise<DestinoVista> {
    const promedios = await this.resenas.promedios([d._id]);
    return aDestinoVista(d, incluirHistorial, promedios.get(d._id.toString()) ?? null);
  }

  private async buscarLean(id: Types.ObjectId): Promise<DestinoLean> {
    const d = await this.destinos.findById(id).populate('categoriaId').lean<DestinoLean>().exec();
    if (!d) throw ErrorApi.noEncontrado('Este destino no está disponible.');
    return d;
  }

  private exigirDueno(destino: { operadorId: Types.ObjectId }, usuario: UsuarioToken): void {
    if (!destino.operadorId.equals(usuario.id)) {
      throw ErrorApi.noPropietario('Este destino pertenece a otro operador.');
    }
  }

  private async exigirCategoria(categoriaId: string): Promise<void> {
    const existe = await this.categorias.exists({ _id: new Types.ObjectId(categoriaId) }).exec();
    if (!existe) {
      throw ErrorApi.validacion('VALIDACION', 'La categoría no existe.', [
        { campo: 'categoriaId', mensaje: 'Elige una categoría de la lista.' },
      ]);
    }
  }

  private noEditable(estado: EstadoDestino): ErrorApi {
    return ErrorApi.conflicto(
      'DESTINO_NO_EDITABLE',
      `Solo se puede editar en borrador (estado actual: ${estado}). Pide al administrador que lo devuelva si necesitas cambios.`,
    );
  }
}
