import { computed, DestroyRef, effect, inject, Injectable, NgZone, signal, untracked } from '@angular/core';
import { AlmacenService } from './almacen.service';
import { ResenasApiService } from './api/resenas.service';
import { DetalleCampo, ErrorApp } from './errores';
import { RedService } from './red.service';
import { SesionService } from './sesion.service';
import { uuid } from './uuid';

export type EstadoBorrador = 'PENDIENTE' | 'SINCRONIZADA' | 'REQUIERE_CORRECCION';

export interface BorradorResena {
  /** UUID fijo del borrador: el servidor lo usa para reconocer reenvíos (D6). */
  clientId: string;
  reservaId: string;
  destinoId: string | null;
  destinoNombre: string;
  /** Fecha de la salida, para mostrarla sin red. */
  fechaSalida: string | null;
  calificacion: number;
  texto: string;
  estado: EstadoBorrador;
  intentos: number;
  /** epoch ms; null si no hay que reintentar. */
  proximoIntento: number | null;
  /** Último error mostrado al usuario (red, servidor o motivo de corrección). */
  mensaje: string | null;
  codigo: string | null;
  detalles: DetalleCampo[];
  creadoEn: string;
  actualizadoEn: string;
  sincronizadaEn: string | null;
  resenaId: string | null;
}

export interface NuevaResena {
  reservaId: string;
  destinoId: string | null;
  destinoNombre: string;
  fechaSalida: string | null;
  calificacion: number;
  texto: string;
}

interface ColaGuardada {
  version: 1;
  borradores: BorradorResena[];
}

const CLAVE = 'cola-resenas';
const BASE_MS = 2_000;
const TOPE_MS = 5 * 60_000;

/** Backoff exponencial con tope y ±20 % de variación (evita que muchos teléfonos reintenten al mismo tiempo). */
export function esperaTras(intentos: number, azar: number = Math.random()): number {
  const bruto = Math.min(TOPE_MS, BASE_MS * 2 ** Math.max(0, intentos - 1));
  return Math.round(bruto * (0.8 + 0.4 * azar));
}

/**
 * Cola persistente de reseñas (RF06). Escribir una reseña nunca depende de la red:
 * el borrador se guarda primero en `re:<userId>:cola-resenas` y luego se intenta enviar.
 *
 * | Respuesta                 | Estado              | ¿Reintenta?                    |
 * |---------------------------|---------------------|--------------------------------|
 * | 200 / 201                 | Sincronizada        | —                              |
 * | 409 / 422 / otros 4xx     | Requiere corrección | No, hasta que el usuario actúe |
 * | red, timeout, 5xx         | Pendiente           | Sí, con backoff                |
 * | 401                       | Pendiente           | Al volver a ingresar           |
 */
@Injectable({ providedIn: 'root' })
export class ColaResenasService {
  private readonly almacen = inject(AlmacenService);
  private readonly sesion = inject(SesionService);
  private readonly api = inject(ResenasApiService);
  private readonly red = inject(RedService);
  private readonly zona = inject(NgZone);

  private readonly cola = signal<BorradorResena[]>([]);
  private readonly _enviando = signal<string | null>(null);
  private dueno: string | null = null;
  private temporizador: ReturnType<typeof setTimeout> | null = null;
  private corriendo: Promise<void> | null = null;
  private otraVuelta = false;

  readonly borradores = computed(() => [...this.cola()].sort((a, b) => b.creadoEn.localeCompare(a.creadoEn)));
  readonly pendientes = computed(() => this.cola().filter((b) => b.estado === 'PENDIENTE').length);
  readonly porCorregir = computed(() => this.cola().filter((b) => b.estado === 'REQUIERE_CORRECCION').length);
  /** clientId que se está enviando en este momento. */
  readonly enviando = this._enviando.asReadonly();

  constructor() {
    // Cambio de cuenta: se descarga la cola anterior y se carga la de la nueva.
    effect(() => {
      const u = this.sesion.usuario();
      const id = u?.rol === 'VISITANTE' ? u.id : null;
      untracked(() => void this.cargarPara(id));
    });

    // Volvió la conexión: no tiene sentido esperar el backoff, se intenta ya.
    let antes = this.red.enLinea();
    effect(() => {
      const ahora = this.red.enLinea();
      const volvio = ahora && !antes;
      antes = ahora;
      if (volvio) untracked(() => void this.reintentarAhora());
    });

    // La app vuelve al primer plano (Android la pausa y congela los temporizadores).
    const alVolver = (): void => {
      if (document.visibilityState === 'visible') this.zona.run(() => void this.procesar());
    };
    document.addEventListener('visibilitychange', alVolver);
    inject(DestroyRef).onDestroy(() => document.removeEventListener('visibilitychange', alVolver));
  }

  borradorDe(reservaId: string): BorradorResena | null {
    return this.cola().find((b) => b.reservaId === reservaId) ?? null;
  }

  /** Guarda localmente (funciona sin red) y dispara el envío. */
  async encolar(n: NuevaResena): Promise<BorradorResena> {
    if (!this.dueno) throw new ErrorApp(401, 'SIN_SESION', 'Ingresa con tu cuenta de visitante para escribir reseñas.');
    if (this.borradorDe(n.reservaId)) {
      throw new ErrorApp(409, 'BORRADOR_EXISTE', 'Ya tienes una reseña para esta salida en este teléfono.');
    }
    const ahora = new Date().toISOString();
    const b: BorradorResena = {
      clientId: uuid(),
      reservaId: n.reservaId,
      destinoId: n.destinoId,
      destinoNombre: n.destinoNombre,
      fechaSalida: n.fechaSalida,
      calificacion: n.calificacion,
      texto: n.texto.trim(),
      estado: 'PENDIENTE',
      intentos: 0,
      proximoIntento: Date.now(),
      mensaje: null,
      codigo: null,
      detalles: [],
      creadoEn: ahora,
      actualizadoEn: ahora,
      sincronizadaEn: null,
      resenaId: null,
    };
    await this.mutar(this.dueno, (lista) => [...lista, b]);
    void this.procesar();
    return b;
  }

  /**
   * Corrige un borrador rechazado y lo vuelve a poner en la cola con el MISMO clientId:
   * el rechazo (409/422) no creó nada en el servidor, así que no hay nada que duplicar.
   */
  async corregir(clientId: string, cambios: { calificacion: number; texto: string }): Promise<void> {
    if (!this.dueno) return;
    await this.mutar(this.dueno, (lista) =>
      lista.map((b) =>
        b.clientId === clientId && b.estado === 'REQUIERE_CORRECCION'
          ? {
              ...b,
              calificacion: cambios.calificacion,
              texto: cambios.texto.trim(),
              ...reiniciado(),
            }
          : b,
      ),
    );
    void this.procesar();
  }

  /** Reenvía tal cual un borrador rechazado (p. ej. NO_ELEGIBLE cuando ya registraron la asistencia). */
  async reenviar(clientId: string): Promise<void> {
    if (!this.dueno) return;
    await this.mutar(this.dueno, (lista) =>
      lista.map((b) => (b.clientId === clientId && b.estado === 'REQUIERE_CORRECCION' ? { ...b, ...reiniciado() } : b)),
    );
    void this.procesar();
  }

  async descartar(clientId: string): Promise<void> {
    if (!this.dueno) return;
    await this.mutar(this.dueno, (lista) => lista.filter((b) => b.clientId !== clientId));
  }

  /** Botón "Reintentar ahora" y vuelta de la conexión: adelanta todos los pendientes. */
  async reintentarAhora(): Promise<void> {
    if (!this.dueno) return;
    const ahora = Date.now();
    await this.mutar(this.dueno, (lista) =>
      lista.map((b) => (b.estado === 'PENDIENTE' ? { ...b, proximoIntento: ahora } : b)),
    );
    await this.procesar();
  }

  // ───────────── Envío ─────────────

  /** Una sola vuelta a la vez; si llega otro disparo durante la vuelta, se repite al terminar. */
  procesar(): Promise<void> {
    if (this.corriendo) {
      this.otraVuelta = true;
      return this.corriendo;
    }
    this.corriendo = (async () => {
      do {
        this.otraVuelta = false;
        await this.unaVuelta();
      } while (this.otraVuelta);
    })().finally(() => {
      this.corriendo = null;
      this.programar();
    });
    return this.corriendo;
  }

  private async unaVuelta(): Promise<void> {
    const dueno = this.dueno;
    // El token es de la cuenta activa: nunca se envía un borrador con la sesión de otra cuenta.
    if (!dueno || !this.red.enLinea() || !this.sesion.token || this.sesion.usuario()?.id !== dueno) return;

    const vencidos = this.cola().filter((b) => b.estado === 'PENDIENTE' && (b.proximoIntento ?? 0) <= Date.now());
    for (const b of vencidos) {
      if (this.dueno !== dueno || !this.red.enLinea() || !this.sesion.token) return;
      this._enviando.set(b.clientId);
      try {
        const { resena } = await this.api.crear({
          clientId: b.clientId,
          reservaId: b.reservaId,
          calificacion: b.calificacion,
          texto: b.texto,
        });
        await this.mutar(dueno, (lista) =>
          lista.map((x) =>
            x.clientId === b.clientId
              ? {
                  ...x,
                  // Si ya existía, lo que vale es lo guardado en el servidor.
                  calificacion: resena.calificacion,
                  texto: resena.texto,
                  estado: 'SINCRONIZADA',
                  intentos: x.intentos + 1,
                  proximoIntento: null,
                  mensaje: null,
                  codigo: null,
                  detalles: [],
                  actualizadoEn: new Date().toISOString(),
                  sincronizadaEn: new Date().toISOString(),
                  resenaId: resena.id,
                }
              : x,
          ),
        );
      } catch (e) {
        const err = e instanceof ErrorApp ? e : new ErrorApp(-1, 'DESCONOCIDO', 'Error inesperado.');
        await this.mutar(dueno, (lista) => lista.map((x) => (x.clientId === b.clientId ? trasError(x, err) : x)));
        // 401: el interceptor cierra la sesión; esta cuenta reanuda al volver a ingresar.
        if (err.status === 401) return;
      } finally {
        this._enviando.set(null);
      }
    }
  }

  /** Un solo temporizador, apuntando al borrador pendiente más próximo. */
  private programar(): void {
    if (this.temporizador) clearTimeout(this.temporizador);
    this.temporizador = null;
    const proximos = this.cola()
      .filter((b) => b.estado === 'PENDIENTE' && b.proximoIntento !== null)
      .map((b) => b.proximoIntento as number);
    if (!proximos.length || !this.dueno) return;
    const espera = Math.max(250, Math.min(...proximos) - Date.now());
    this.temporizador = setTimeout(() => void this.procesar(), espera);
  }

  // ───────────── Persistencia por cuenta ─────────────

  private async cargarPara(usuarioId: string | null): Promise<void> {
    this.dueno = usuarioId;
    this.cola.set([]);
    if (this.temporizador) clearTimeout(this.temporizador);
    this.temporizador = null;
    if (!usuarioId) return;
    const g = await this.almacen.leer<ColaGuardada>(usuarioId, CLAVE);
    if (this.dueno !== usuarioId) return;
    this.cola.set(g?.version === 1 && Array.isArray(g.borradores) ? g.borradores : []);
    void this.procesar();
  }

  /**
   * Escribe en el espacio de `dueno`. Si mientras tanto se cambió de cuenta, el resultado se guarda
   * igual en el espacio correcto (leyendo lo persistido) sin tocar lo que ve la cuenta activa.
   */
  private async mutar(dueno: string, fn: (lista: BorradorResena[]) => BorradorResena[]): Promise<void> {
    if (this.dueno === dueno) {
      const nueva = fn(this.cola());
      this.cola.set(nueva);
      await this.almacen.guardar(dueno, CLAVE, { version: 1, borradores: nueva } satisfies ColaGuardada);
      return;
    }
    const g = await this.almacen.leer<ColaGuardada>(dueno, CLAVE);
    const nueva = fn(g?.borradores ?? []);
    await this.almacen.guardar(dueno, CLAVE, { version: 1, borradores: nueva } satisfies ColaGuardada);
  }
}

function reiniciado(): Pick<BorradorResena, 'estado' | 'intentos' | 'proximoIntento' | 'mensaje' | 'codigo' | 'detalles' | 'actualizadoEn'> {
  return {
    estado: 'PENDIENTE',
    intentos: 0,
    proximoIntento: Date.now(),
    mensaje: null,
    codigo: null,
    detalles: [],
    actualizadoEn: new Date().toISOString(),
  };
}

function trasError(b: BorradorResena, err: ErrorApp): BorradorResena {
  const intentos = b.intentos + 1;
  const base = { ...b, intentos, actualizadoEn: new Date().toISOString(), codigo: err.codigo };
  if (err.esTransitorio || err.status === 401 || err.status === 429 || err.status < 0) {
    return {
      ...base,
      estado: 'PENDIENTE',
      proximoIntento: Date.now() + esperaTras(intentos),
      mensaje:
        err.status === 401
          ? 'Tu sesión terminó. Se enviará al volver a ingresar.'
          : err.esDeRed
            ? 'Sin conexión con el servidor. Se reintentará sola.'
            : 'El servidor no pudo recibirla. Se reintentará sola.',
      detalles: [],
    };
  }
  // 409 / 422 / otros 4xx: reintentar daría el mismo resultado. El texto local se conserva.
  return { ...base, estado: 'REQUIERE_CORRECCION', proximoIntento: null, mensaje: err.message, detalles: err.detalles };
}
