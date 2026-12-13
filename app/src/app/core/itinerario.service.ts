import { computed, effect, inject, Injectable, signal, untracked } from '@angular/core';
import { AlmacenService } from './almacen.service';
import { CatalogoService } from './api/catalogo.service';
import { ErrorApp } from './errores';
import { Canton, Categoria, Destino } from './modelos';
import { RedService } from './red.service';
import { SesionService } from './sesion.service';

/** Copia mínima del destino para mostrarlo sin red (docs/modelo-datos.md → Itinerario). */
export interface SnapshotDestino {
  nombre: string;
  imagen: string | null;
  canton: Canton;
  categoria: Categoria | null;
}

export interface ItemItinerario {
  destinoId: string;
  snapshot: SnapshotDestino;
  /** YYYY-MM-DD o null. */
  fechaTentativa: string | null;
  orden: number;
  agregadoEn: string;
  /** Última vez que el snapshot se copió del servidor. */
  actualizadoEn: string;
  /** false si el servidor respondió 404 (archivado o devuelto a borrador). */
  disponible: boolean;
}

interface ItinerarioGuardado {
  version: 1;
  /** Última sincronización con el servidor (se muestra como "Actualizado: <fecha>"). */
  actualizadoEn: string | null;
  items: ItemItinerario[];
}

const CLAVE = 'itinerario';
const VACIO: ItinerarioGuardado = { version: 1, actualizadoEn: null, items: [] };

/**
 * Itinerario personal, 100 % local: se lee y se modifica sin red.
 * Vive en `re:<userId>:itinerario`; al cambiar de cuenta se descarga de memoria y se carga el de la nueva.
 * Cada cambio se persiste de inmediato, así cerrar la app no pierde nada.
 */
@Injectable({ providedIn: 'root' })
export class ItinerarioService {
  private readonly almacen = inject(AlmacenService);
  private readonly sesion = inject(SesionService);
  private readonly catalogo = inject(CatalogoService);
  private readonly red = inject(RedService);

  private readonly estado = signal<ItinerarioGuardado>(VACIO);
  private readonly _cargado = signal(false);
  /** Dueño de lo que hay en memoria. Toda escritura comprueba que siga siendo la cuenta activa. */
  private dueno: string | null = null;

  readonly items = computed(() => [...this.estado().items].sort((a, b) => a.orden - b.orden));
  readonly actualizadoEn = computed(() => this.estado().actualizadoEn);
  readonly cargado = this._cargado.asReadonly();
  private readonly ids = computed(() => new Set(this.estado().items.map((i) => i.destinoId)));

  constructor() {
    effect(() => {
      const u = this.sesion.usuario();
      const id = u?.rol === 'VISITANTE' ? u.id : null;
      untracked(() => void this.cargarPara(id));
    });
  }

  contiene(destinoId: string): boolean {
    return this.ids().has(destinoId);
  }

  async agregar(d: Destino): Promise<void> {
    if (this.contiene(d.id)) return;
    const ahora = new Date().toISOString();
    await this.mutar((g) => ({
      ...g,
      actualizadoEn: ahora,
      items: [
        ...g.items,
        {
          destinoId: d.id,
          snapshot: snapshotDe(d),
          fechaTentativa: null,
          orden: g.items.length,
          agregadoEn: ahora,
          actualizadoEn: ahora,
          disponible: true,
        },
      ],
    }));
  }

  async quitar(destinoId: string): Promise<void> {
    await this.mutar((g) => ({ ...g, items: renumerar(g.items.filter((i) => i.destinoId !== destinoId)) }));
  }

  /** Índices de la lista ordenada (los que entrega ion-reorder). */
  async mover(desde: number, hasta: number): Promise<void> {
    await this.mutar((g) => {
      const lista = [...g.items].sort((a, b) => a.orden - b.orden);
      const [movido] = lista.splice(desde, 1);
      if (!movido) return g;
      lista.splice(hasta, 0, movido);
      // La posición en `lista` ya es el orden nuevo: no se vuelve a ordenar por el campo viejo.
      return { ...g, items: lista.map((i, orden) => ({ ...i, orden })) };
    });
  }

  async fijarFecha(destinoId: string, fecha: string | null): Promise<void> {
    const valida = fecha && /^\d{4}-\d{2}-\d{2}$/.test(fecha) ? fecha : null;
    await this.mutar((g) => ({
      ...g,
      items: g.items.map((i) => (i.destinoId === destinoId ? { ...i, fechaTentativa: valida } : i)),
    }));
  }

  /** Mantiene fresco el snapshot cuando el usuario abre el detalle con red. */
  async refrescarDesde(d: Destino): Promise<void> {
    if (!this.contiene(d.id)) return;
    const ahora = new Date().toISOString();
    await this.mutar((g) => ({
      ...g,
      items: g.items.map((i) =>
        i.destinoId === d.id ? { ...i, snapshot: snapshotDe(d), actualizadoEn: ahora, disponible: true } : i,
      ),
    }));
  }

  /**
   * Vuelve a consultar cada destino. Sin red no hace nada (la copia guardada sigue siendo válida).
   * Devuelve cuántos no se pudieron actualizar por un error que no sea 404.
   */
  async refrescar(): Promise<{ fallidos: number }> {
    const dueno = this.dueno;
    if (!dueno || !this.red.enLinea()) return { fallidos: this.items().length };
    const resultados = await Promise.all(
      this.items().map(async (i) => {
        try {
          return { id: i.destinoId, destino: await this.catalogo.detalle(i.destinoId), noExiste: false };
        } catch (e) {
          return { id: i.destinoId, destino: null, noExiste: e instanceof ErrorApp && e.status === 404 };
        }
      }),
    );
    if (this.dueno !== dueno) return { fallidos: 0 };
    const ahora = new Date().toISOString();
    const fallidos = resultados.filter((r) => !r.destino && !r.noExiste).length;
    await this.mutar((g) => ({
      ...g,
      actualizadoEn: fallidos === resultados.length && resultados.length > 0 ? g.actualizadoEn : ahora,
      items: g.items.map((i) => {
        const r = resultados.find((x) => x.id === i.destinoId);
        if (r?.destino) return { ...i, snapshot: snapshotDe(r.destino), actualizadoEn: ahora, disponible: true };
        if (r?.noExiste) return { ...i, disponible: false, actualizadoEn: ahora };
        return i;
      }),
    }));
    return { fallidos };
  }

  // ───────────── Persistencia por cuenta ─────────────

  private async cargarPara(usuarioId: string | null): Promise<void> {
    this.dueno = usuarioId;
    this.estado.set(VACIO);
    this._cargado.set(false);
    if (!usuarioId) return;
    const guardado = await this.almacen.leer<ItinerarioGuardado>(usuarioId, CLAVE);
    if (this.dueno !== usuarioId) return; // cambió de cuenta mientras se leía
    this.estado.set(guardado?.version === 1 && Array.isArray(guardado.items) ? guardado : VACIO);
    this._cargado.set(true);
  }

  private async mutar(fn: (g: ItinerarioGuardado) => ItinerarioGuardado): Promise<void> {
    const dueno = this.dueno;
    if (!dueno) return;
    const nuevo = fn(this.estado());
    this.estado.set(nuevo);
    await this.almacen.guardar(dueno, CLAVE, nuevo);
  }
}

function snapshotDe(d: Destino): SnapshotDestino {
  return { nombre: d.nombre, imagen: d.imagenes[0] ?? null, canton: d.canton, categoria: d.categoria };
}

function renumerar(items: ItemItinerario[]): ItemItinerario[] {
  return [...items].sort((a, b) => a.orden - b.orden).map((i, orden) => ({ ...i, orden }));
}
