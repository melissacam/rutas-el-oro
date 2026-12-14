import { NgFor, NgIf, NgTemplateOutlet } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonicModule, RefresherCustomEvent } from '@ionic/angular';
import { AlmacenService } from '../../core/almacen.service';
import { ResenasApiService } from '../../core/api/resenas.service';
import { ReservasService } from '../../core/api/reservas.service';
import { BorradorResena, ColaResenasService } from '../../core/cola-resenas.service';
import { ErrorApp } from '../../core/errores';
import { Resena, Reserva } from '../../core/modelos';
import { RedService } from '../../core/red.service';
import { SesionService } from '../../core/sesion.service';
import { AvisosService } from '../../compartido/avisos.service';
import { CalificacionComponent } from '../../compartido/calificacion/calificacion.component';
import { EstadoInsigniaComponent } from '../../compartido/estado/estado-insignia.component';
import { cupos, FechaPipe, relativoFuturo } from '../../compartido/formato';
import { HeaderCondensableDirective } from '../../compartido/header-condensable.directive';
import { IconoComponent } from '../../compartido/icono/icono.component';
import { EstadoVacioComponent } from '../../compartido/vacio/estado-vacio.component';
import { ObjetivoResena, ResenaHojaComponent } from './resena-hoja.component';

type Vista = 'proximas' | 'historial' | 'resenas';

/** Copia local de la última lista: permite ver el historial (y escribir reseñas) sin red. */
interface ReservasGuardadas {
  guardadoEn: string;
  items: Reserva[];
}
const CLAVE_CACHE = 'reservas';

@Component({
  selector: 're-mis-reservas',
  standalone: true,
  imports: [
    NgIf,
    NgFor,
    NgTemplateOutlet,
    RouterLink,
    IonicModule,
    IconoComponent,
    EstadoInsigniaComponent,
    EstadoVacioComponent,
    CalificacionComponent,
    HeaderCondensableDirective,
    FechaPipe,
    ResenaHojaComponent,
  ],
  template: `
    <ion-header class="header-vidrio ion-no-border">
      <ion-toolbar><ion-title><span class="titulo-header">Mis reservas</span></ion-title></ion-toolbar>
    </ion-header>

    <ion-content [fullscreen]="true" [scrollEvents]="true" reHeaderCondensable>
      <ion-refresher slot="fixed" (ionRefresh)="cargar($any($event))">
        <ion-refresher-content refreshingSpinner="crescent"></ion-refresher-content>
      </ion-refresher>

      <main class="pagina pagina--tabs">
        <ion-segment class="segmento-vidrio" [value]="vista" (ionChange)="vista = $any($event).detail.value">
          <ion-segment-button value="proximas"><ion-label>Próximas ({{ proximas.length }})</ion-label></ion-segment-button>
          <ion-segment-button value="historial"><ion-label>Historial ({{ historial.length }})</ion-label></ion-segment-button>
          <ion-segment-button value="resenas">
            <ion-label>Reseñas<span *ngIf="cola.pendientes() + cola.porCorregir()"> ({{ cola.pendientes() + cola.porCorregir() }})</span></ion-label>
          </ion-segment-button>
        </ion-segment>

        <!-- ───────── Reservas (próximas / historial) ───────── -->
        <ng-container *ngIf="vista !== 'resenas'">
          <div *ngIf="desdeCache" class="mensaje mensaje--aviso" role="status">
            <re-icono nombre="sinRed" />
            <div>Mostrando tu copia guardada<p>Actualizado: {{ desdeCache | fecha: 'completa' }}. Cancelar necesita conexión; las reseñas puedes escribirlas igual.</p></div>
          </div>

          <div *ngIf="estado === 'cargando'" class="lista" aria-busy="true" aria-label="Cargando reservas">
            <ion-skeleton-text *ngFor="let i of [1, 2]" [animated]="true" class="sk"></ion-skeleton-text>
          </div>

          <div *ngIf="estado === 'error'" class="vidrio tarjeta-organica">
            <re-estado-vacio [variante]="red.enLinea() ? 'vacio' : 'sin-red'" titulo="No pudimos traer tus reservas" [texto]="error">
              <ion-button (click)="cargar()">Reintentar</ion-button>
            </re-estado-vacio>
          </div>

          <ng-container *ngIf="estado === 'listo'">
            <div *ngIf="lista.length; else vacio" class="lista">
              <article *ngFor="let r of lista; trackBy: porId" class="reserva vidrio--ligero tarjeta-organica">
                <div class="reserva__cabeza">
                  <re-estado [estado]="r.estado" />
                  <span class="cifra">{{ cupos(r.cupos) }}</span>
                </div>
                <h2 class="display">
                  <a *ngIf="r.destino" [routerLink]="['/destino', r.destino.id]">{{ r.destino.nombre }}</a>
                  <span *ngIf="!r.destino">Destino no disponible</span>
                </h2>
                <p *ngIf="r.destino" class="dato-linea"><re-icono nombre="ruta" />{{ r.destino.canton }}</p>
                <p *ngIf="r.salida" class="dato-linea"><re-icono nombre="calendario" />{{ r.salida.fechaInicio | fecha: 'larga' }} · {{ r.salida.fechaInicio | fecha: 'hora' }}</p>

                <ng-container *ngIf="r.estado === 'CONFIRMADA' && r.salida">
                  <p *ngIf="cancelable(r); else sinCancelar" class="nota">Puedes cancelar hasta {{ r.salida.cierreReservas | fecha: 'cortaHora' }}.</p>
                  <ng-template #sinCancelar><p class="nota">El plazo para cancelar ya cerró.</p></ng-template>
                  <ion-button
                    *ngIf="cancelable(r)"
                    fill="outline"
                    color="danger"
                    size="small"
                    [disabled]="cancelando === r.id"
                    (click)="cancelar(r)"
                  >
                    <ion-spinner *ngIf="cancelando === r.id" name="crescent" slot="start"></ion-spinner>
                    {{ cancelando === r.id ? 'Cancelando…' : 'Cancelar reserva' }}
                  </ion-button>
                </ng-container>

                <!-- Reseña: borrador local > reseña en el servidor > invitación a escribir -->
                <div *ngIf="r.estado === 'ASISTIDA'" class="resena-estado">
                  <ng-container *ngIf="cola.borradorDe(r.id) as b; else sinBorrador">
                    <re-estado [estado]="b.estado" [texto]="'Reseña: ' + textoEstado(b)" />
                    <ion-button fill="clear" size="small" color="secondary" (click)="vista = 'resenas'">Ver reseña</ion-button>
                  </ng-container>
                  <ng-template #sinBorrador>
                    <ng-container *ngIf="r.tieneResena; else invitar">
                      <re-estado estado="SINCRONIZADA" texto="Ya dejaste tu reseña" />
                    </ng-container>
                    <ng-template #invitar>
                      <ion-button size="small" class="boton-vidrio" (click)="escribir(r)">
                        <re-icono nombre="resena" slot="start" />Escribir reseña
                      </ion-button>
                    </ng-template>
                  </ng-template>
                </div>
              </article>
            </div>
            <ng-template #vacio>
              <div class="vidrio tarjeta-organica">
                <re-estado-vacio
                  [titulo]="vista === 'proximas' ? 'No tienes salidas por delante' : 'Aún no hay historial'"
                  [texto]="vista === 'proximas' ? 'Elige un destino, mira sus próximas salidas y reserva tus cupos.' : 'Aquí verás tus salidas pasadas y canceladas.'"
                >
                  <ion-button *ngIf="vista === 'proximas'" class="boton-vidrio" routerLink="/tabs/explorar">
                    <re-icono nombre="brujula" slot="start" />Explorar destinos
                  </ion-button>
                </re-estado-vacio>
              </div>
            </ng-template>
          </ng-container>
        </ng-container>

        <!-- ───────── Cola de reseñas ───────── -->
        <ng-container *ngIf="vista === 'resenas'">
          <div *ngIf="cola.pendientes()" class="mensaje mensaje--info cola-aviso" role="status">
            <re-icono nombre="pendiente" />
            <div>
              {{ cola.pendientes() === 1 ? '1 reseña espera enviarse' : cola.pendientes() + ' reseñas esperan enviarse' }}
              <p>{{ red.enLinea() ? 'Se reintenta sola, cada vez con más espacio entre intentos.' : 'Se enviarán solas cuando vuelva la conexión.' }}</p>
            </div>
          </div>
          <ion-button
            *ngIf="cola.pendientes()"
            size="small"
            fill="outline"
            color="secondary"
            [disabled]="!red.enLinea() || !!cola.enviando()"
            (click)="cola.reintentarAhora()"
          >
            <re-icono nombre="sincronizada" slot="start" />Reintentar ahora
          </ion-button>

          <div *ngIf="cola.borradores().length || otras.length; else sinResenas" class="lista">
            <article *ngFor="let b of cola.borradores(); trackBy: porClientId" class="reserva vidrio--ligero tarjeta-organica" [attr.aria-busy]="cola.enviando() === b.clientId">
              <div class="reserva__cabeza">
                <re-estado
                  [estado]="servidor(b)?.visible === false ? 'OCULTA' : b.estado"
                  [texto]="cola.enviando() === b.clientId ? 'Enviando…' : servidor(b)?.visible === false ? 'Oculta por moderación' : undefined"
                />
                <re-calificacion [valor]="servidor(b)?.calificacion ?? b.calificacion" />
              </div>
              <h2 class="display">{{ b.destinoNombre }}</h2>
              <p *ngIf="b.fechaSalida" class="dato-linea"><re-icono nombre="calendario" />Salida del {{ b.fechaSalida | fecha: 'larga' }}</p>
              <p class="texto-resena">{{ servidor(b)?.texto ?? b.texto }}</p>

              <p *ngIf="b.estado === 'SINCRONIZADA'" class="nota">Sincronizada el {{ b.sincronizadaEn | fecha: 'completa' }}.</p>
              <ng-container *ngIf="servidor(b) as s">
                <ng-container *ngTemplateOutlet="moderacion; context: { $implicit: s }"></ng-container>
              </ng-container>

              <ng-container *ngIf="b.estado === 'PENDIENTE'">
                <p class="nota">
                  Guardada en este teléfono el {{ b.creadoEn | fecha: 'completa' }}.
                  <span *ngIf="b.intentos">Intentos: {{ b.intentos }}.</span>
                  <span *ngIf="b.proximoIntento && red.enLinea() && cola.enviando() !== b.clientId"> Próximo intento {{ cuando(b.proximoIntento) }}.</span>
                </p>
                <p *ngIf="b.mensaje" class="nota nota--aviso">{{ b.mensaje }}</p>
              </ng-container>

              <ng-container *ngIf="b.estado === 'REQUIERE_CORRECCION'">
                <div class="mensaje mensaje--error" role="alert">
                  <re-icono nombre="alerta" /><div>El servidor no la aceptó<p>{{ b.mensaje }}</p></div>
                </div>
                <div class="fila-acciones">
                  <ion-button *ngIf="b.codigo !== 'RESENA_YA_EXISTE' && b.codigo !== 'NO_ELEGIBLE'" size="small" (click)="corregir(b)">
                    <re-icono nombre="corregir" slot="start" />Corregir
                  </ion-button>
                  <ion-button *ngIf="b.codigo === 'NO_ELEGIBLE'" size="small" (click)="cola.reenviar(b.clientId)">
                    <re-icono nombre="sincronizada" slot="start" />Volver a enviar
                  </ion-button>
                  <ion-button size="small" fill="outline" color="danger" (click)="descartar(b)">
                    <re-icono nombre="quitar" slot="start" />Descartar
                  </ion-button>
                </div>
              </ng-container>

              <ion-button *ngIf="b.estado === 'SINCRONIZADA'" size="small" fill="clear" color="secondary" (click)="descartar(b)">
                Quitar de esta lista
              </ion-button>
            </article>

            <!-- Publicadas que no están en la cola de este teléfono (otro dispositivo o copia ya quitada) -->
            <article *ngFor="let r of otras; trackBy: porIdResena" class="reserva vidrio--ligero tarjeta-organica">
              <div class="reserva__cabeza">
                <re-estado [estado]="r.visible ? 'SINCRONIZADA' : 'OCULTA'" [texto]="r.visible ? 'Publicada' : 'Oculta por moderación'" />
                <re-calificacion [valor]="r.calificacion" />
              </div>
              <h2 class="display">{{ nombreDestino(r) }}</h2>
              <p class="texto-resena">{{ r.texto }}</p>
              <p class="nota">Publicada el {{ r.createdAt | fecha: 'completa' }}.</p>
              <ng-container *ngTemplateOutlet="moderacion; context: { $implicit: r }"></ng-container>
            </article>
          </div>

          <ng-template #moderacion let-s>
            <div *ngIf="s.ocultamiento as o" class="mensaje mensaje--aviso" role="status">
              <re-icono nombre="alerta" />
              <div>No se muestra en la ficha del destino<p>Motivo de moderación: {{ o.motivo }}. Puedes editarla; volver a mostrarla lo decide el equipo de Rutas de El Oro.</p></div>
            </div>
            <ion-button size="small" fill="outline" color="secondary" [disabled]="!red.enLinea()" (click)="editar(s)">
              <re-icono nombre="corregir" slot="start" />Editar
            </ion-button>
          </ng-template>
          <ng-template #sinResenas>
            <div class="vidrio tarjeta-organica">
              <re-estado-vacio
                titulo="Aún no escribes reseñas"
                texto="Cuando el operador registre tu asistencia, podrás calificar la salida desde Historial, incluso sin conexión."
              >
                <ion-button class="boton-vidrio" (click)="vista = 'historial'">Ir al historial</ion-button>
              </re-estado-vacio>
            </div>
          </ng-template>
        </ng-container>
      </main>

      <ion-modal
        class="hoja-vidrio"
        [isOpen]="!!objetivo"
        [initialBreakpoint]="0.92"
        [breakpoints]="[0, 0.92]"
        [handle]="true"
        (didDismiss)="objetivo = null; corrigiendo = null; editando = null"
      >
        <ng-template>
          <re-resena-hoja *ngIf="objetivo" [objetivo]="objetivo" [borrador]="corrigiendo" [editando]="editando" (guardada)="guardada($event)" (cerrar)="objetivo = null" />
        </ng-template>
      </ion-modal>
    </ion-content>
  `,
  styles: [
    `
      .sk { height: 150px; border-radius: 26px 26px 26px 10px; --background: rgba(var(--re-cyan-rgb), 0.12); margin: 0; }
      .reserva { padding: 1rem 1.05rem 1.1rem; }
      .reserva__cabeza { display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; flex-wrap: wrap; }
      h2 { margin: 0.6rem 0 0.25rem; font-size: 1.2rem; }
      h2 a { color: inherit; text-decoration: none; }
      h2 a:focus-visible { outline: 2px solid var(--re-texto-cyan); }
      .dato-linea { display: flex; margin: 0.15rem 0; }
      .nota { margin: 0.6rem 0 0.2rem; color: var(--re-texto-suave); font-size: 0.85rem; }
      .nota--aviso { color: var(--re-texto-amber); }
      .texto-resena { margin: 0.55rem 0 0; line-height: 1.5; white-space: pre-line; }
      .resena-estado { display: flex; align-items: center; gap: 0.4rem; flex-wrap: wrap; margin-top: 0.7rem; }
      .resena-estado ion-button { margin: 0; }
      .cola-aviso { margin-bottom: 0.5rem; }
      ion-button { margin: 0.4rem 0 0; }
      .mensaje { margin-top: 0.7rem; }
    `,
  ],
})
export class MisReservasPage {
  private readonly reservas = inject(ReservasService);
  private readonly resenasApi = inject(ResenasApiService);
  private readonly avisos = inject(AvisosService);
  private readonly almacen = inject(AlmacenService);
  private readonly sesion = inject(SesionService);
  readonly cola = inject(ColaResenasService);
  readonly red = inject(RedService);
  readonly cupos = cupos;

  vista: Vista = 'proximas';
  todas: Reserva[] = [];
  estado: 'cargando' | 'listo' | 'error' = 'cargando';
  error = '';
  cancelando: string | null = null;
  /** Fecha de la copia local mostrada (null = datos frescos del servidor). */
  desdeCache: string | null = null;

  objetivo: ObjetivoResena | null = null;
  corrigiendo: BorradorResena | null = null;
  editando: Resena | null = null;
  /** Mis reseñas según el servidor (visibilidad y motivo de moderación). Solo con red. */
  publicadas: Resena[] = [];

  servidor(b: BorradorResena): Resena | null {
    return this.publicadas.find((r) => r.clientId === b.clientId) ?? null;
  }

  get otras(): Resena[] {
    const locales = new Set(this.cola.borradores().map((b) => b.clientId));
    return this.publicadas.filter((r) => !locales.has(r.clientId));
  }

  nombreDestino(r: Resena): string {
    return this.todas.find((x) => x.id === r.reservaId)?.destino?.nombre ?? 'Destino';
  }

  /** Reloj para "Próximo intento en N s". */
  private readonly ahora = signal(Date.now());
  private reloj: ReturnType<typeof setInterval> | null = null;

  /** Ionic reutiliza la página dentro de las pestañas: se recarga al volver a ella. */
  ionViewWillEnter(): void {
    void this.cargar();
    this.reloj = setInterval(() => this.ahora.set(Date.now()), 1000);
  }

  ionViewWillLeave(): void {
    if (this.reloj) clearInterval(this.reloj);
    this.reloj = null;
  }

  get proximas(): Reserva[] {
    const ahora = Date.now();
    return this.todas
      .filter((r) => r.estado === 'CONFIRMADA' && r.salida && new Date(r.salida.fechaInicio).getTime() > ahora)
      .sort((a, b) => (a.salida?.fechaInicio ?? '').localeCompare(b.salida?.fechaInicio ?? ''));
  }

  get historial(): Reserva[] {
    const prox = new Set(this.proximas.map((r) => r.id));
    return this.todas
      .filter((r) => !prox.has(r.id))
      .sort((a, b) => (b.salida?.fechaInicio ?? '').localeCompare(a.salida?.fechaInicio ?? ''));
  }

  get lista(): Reserva[] {
    return this.vista === 'proximas' ? this.proximas : this.historial;
  }

  cancelable(r: Reserva): boolean {
    return r.estado === 'CONFIRMADA' && !!r.salida && new Date(r.salida.cierreReservas).getTime() > Date.now();
  }

  cuando(epochMs: number): string {
    return relativoFuturo(epochMs, this.ahora());
  }

  textoEstado(b: BorradorResena): string {
    return b.estado === 'PENDIENTE' ? 'pendiente de envío' : b.estado === 'SINCRONIZADA' ? 'sincronizada' : 'requiere corrección';
  }

  async cargar(evento?: RefresherCustomEvent): Promise<void> {
    const usuarioId = this.sesion.usuario()?.id;
    if (!this.todas.length) this.estado = 'cargando';
    try {
      this.todas = await this.reservas.mias();
      // Secundario: si falla, la cola local sigue mostrándose igual.
      this.publicadas = await this.resenasApi.mias().catch(() => this.publicadas);
      this.estado = 'listo';
      this.desdeCache = null;
      if (usuarioId) {
        await this.almacen.guardar(usuarioId, CLAVE_CACHE, { guardadoEn: new Date().toISOString(), items: this.todas } satisfies ReservasGuardadas);
      }
    } catch (e) {
      const err = e instanceof ErrorApp ? e : null;
      this.error = err?.message ?? 'Error inesperado.';
      // Sin red: se muestra la última copia de ESTA cuenta.
      const copia = usuarioId && err?.esDeRed ? await this.almacen.leer<ReservasGuardadas>(usuarioId, CLAVE_CACHE) : null;
      if (copia) {
        this.todas = copia.items;
        this.desdeCache = copia.guardadoEn;
        this.estado = 'listo';
      } else if (!this.todas.length) {
        this.estado = 'error';
      } else {
        await this.avisos.mostrar(this.error, 'error');
      }
    } finally {
      void evento?.target.complete();
    }
  }

  async cancelar(r: Reserva): Promise<void> {
    if (!this.red.enLinea()) {
      await this.avisos.mostrar('Para cancelar necesitas conexión: los cupos se liberan en el servidor.', 'error');
      return;
    }
    const ok = await this.avisos.confirmar({
      titulo: '¿Cancelar esta reserva?',
      mensaje: `Se liberarán ${cupos(r.cupos)} para otras personas. No se puede deshacer.`,
      aceptar: 'Sí, cancelar',
      peligro: true,
    });
    if (!ok) return;
    this.cancelando = r.id;
    try {
      const actualizada = await this.reservas.cancelar(r.id);
      this.todas = this.todas.map((x) => (x.id === r.id ? { ...x, ...actualizada, salida: x.salida, destino: x.destino } : x));
      await this.avisos.mostrar('Reserva cancelada. Liberamos tus cupos.', 'exito');
    } catch (e) {
      await this.avisos.mostrar(e instanceof ErrorApp ? e.message : 'No pudimos cancelar.', 'error');
      await this.cargar();
    } finally {
      this.cancelando = null;
    }
  }

  escribir(r: Reserva): void {
    this.corrigiendo = null;
    this.objetivo = {
      reservaId: r.id,
      destinoId: r.destino?.id ?? null,
      destinoNombre: r.destino?.nombre ?? 'Salida',
      fechaSalida: r.salida?.fechaInicio ?? null,
    };
  }

  corregir(b: BorradorResena): void {
    this.corrigiendo = b;
    this.objetivo = { reservaId: b.reservaId, destinoId: b.destinoId, destinoNombre: b.destinoNombre, fechaSalida: b.fechaSalida };
  }

  editar(r: Resena): void {
    const reserva = this.todas.find((x) => x.id === r.reservaId);
    this.corrigiendo = null;
    this.editando = r;
    this.objetivo = {
      reservaId: r.reservaId,
      destinoId: r.destinoId,
      destinoNombre: reserva?.destino?.nombre ?? 'Destino',
      fechaSalida: reserva?.salida?.fechaInicio ?? null,
    };
  }

  async guardada(editada: Resena | null): Promise<void> {
    this.objetivo = null;
    this.corrigiendo = null;
    this.editando = null;
    this.vista = 'resenas';
    if (editada) {
      this.publicadas = this.publicadas.map((r) => (r.id === editada.id ? editada : r));
      await this.avisos.mostrar(editada.visible ? 'Cambios guardados.' : 'Cambios guardados. La reseña sigue oculta hasta que moderación la revise.', 'exito');
      return;
    }
    await this.avisos.mostrar(
      this.red.enLinea() ? 'Reseña guardada. La estamos enviando.' : 'Reseña guardada en este teléfono. Se enviará cuando vuelva la conexión.',
      'exito',
    );
  }

  async descartar(b: BorradorResena): Promise<void> {
    const sincronizada = b.estado === 'SINCRONIZADA';
    const ok = await this.avisos.confirmar({
      titulo: sincronizada ? '¿Quitar de esta lista?' : '¿Descartar esta reseña?',
      mensaje: sincronizada
        ? 'Solo se borra la copia de este teléfono. La reseña publicada se mantiene.'
        : 'Se borrará el texto guardado en este teléfono. No se puede deshacer.',
      aceptar: sincronizada ? 'Quitar' : 'Descartar',
      peligro: !sincronizada,
    });
    if (ok) await this.cola.descartar(b.clientId);
  }

  porId(_: number, r: Reserva): string {
    return r.id;
  }

  porIdResena(_: number, r: Resena): string {
    return r.id;
  }

  porClientId(_: number, b: BorradorResena): string {
    return b.clientId;
  }
}
