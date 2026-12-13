import { NgFor, NgIf } from '@angular/common';
import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonicModule, RefresherCustomEvent } from '@ionic/angular';
import { ReservasService } from '../../core/api/reservas.service';
import { ErrorApp } from '../../core/errores';
import { Reserva } from '../../core/modelos';
import { RedService } from '../../core/red.service';
import { AvisosService } from '../../compartido/avisos.service';
import { EstadoInsigniaComponent } from '../../compartido/estado/estado-insignia.component';
import { cupos, FechaPipe } from '../../compartido/formato';
import { HeaderCondensableDirective } from '../../compartido/header-condensable.directive';
import { IconoComponent } from '../../compartido/icono/icono.component';
import { EstadoVacioComponent } from '../../compartido/vacio/estado-vacio.component';

type Vista = 'proximas' | 'historial';

@Component({
  selector: 're-mis-reservas',
  standalone: true,
  imports: [NgIf, NgFor, RouterLink, IonicModule, IconoComponent, EstadoInsigniaComponent, EstadoVacioComponent, HeaderCondensableDirective, FechaPipe],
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
        </ion-segment>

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
              <p *ngIf="r.estado === 'ASISTIDA'" class="nota">Gracias por ir. Pronto podrás dejar tu reseña desde aquí.</p>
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
      </main>
    </ion-content>
  `,
  styles: [
    `
      .sk { height: 150px; border-radius: 26px 26px 26px 10px; --background: rgba(var(--re-cyan-rgb), 0.12); margin: 0; }
      .reserva { padding: 1rem 1.05rem 1.1rem; }
      .reserva__cabeza { display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; }
      h2 { margin: 0.6rem 0 0.25rem; font-size: 1.2rem; }
      h2 a { color: inherit; text-decoration: none; }
      h2 a:focus-visible { outline: 2px solid var(--re-texto-cyan); }
      .dato-linea { display: flex; margin: 0.15rem 0; }
      .nota { margin: 0.6rem 0 0.2rem; color: var(--re-texto-suave); font-size: 0.85rem; }
      ion-button { margin: 0.4rem 0 0; }
    `,
  ],
})
export class MisReservasPage {
  private readonly reservas = inject(ReservasService);
  private readonly avisos = inject(AvisosService);
  readonly red = inject(RedService);
  readonly cupos = cupos;

  vista: Vista = 'proximas';
  todas: Reserva[] = [];
  estado: 'cargando' | 'listo' | 'error' = 'cargando';
  error = '';
  cancelando: string | null = null;

  /** Ionic reutiliza la página dentro de las pestañas: se recarga al volver a ella. */
  ionViewWillEnter(): void {
    void this.cargar();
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

  async cargar(evento?: RefresherCustomEvent): Promise<void> {
    if (!this.todas.length) this.estado = 'cargando';
    try {
      this.todas = await this.reservas.mias();
      this.estado = 'listo';
    } catch (e) {
      this.error = e instanceof ErrorApp ? e.message : 'Error inesperado.';
      if (!this.todas.length) this.estado = 'error';
      else await this.avisos.mostrar(this.error, 'error');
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

  porId(_: number, r: Reserva): string {
    return r.id;
  }
}
