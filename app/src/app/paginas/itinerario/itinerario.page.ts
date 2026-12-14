import { NgFor, NgIf } from '@angular/common';
import { Component, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { IonicModule, ItemReorderEventDetail, RefresherCustomEvent } from '@ionic/angular';
import { ItemItinerario, ItinerarioService } from '../../core/itinerario.service';
import { RedService } from '../../core/red.service';
import { AvisosService } from '../../compartido/avisos.service';
import { FechaPipe, formatearDia, hoyLocal } from '../../compartido/formato';
import { HeaderCondensableDirective } from '../../compartido/header-condensable.directive';
import { IconoComponent } from '../../compartido/icono/icono.component';
import { PortadaDestinoComponent } from '../../compartido/portada/portada-destino.component';
import { EstadoVacioComponent } from '../../compartido/vacio/estado-vacio.component';

/**
 * RF05: itinerario personal que funciona sin red. Todo se lee y se escribe en el teléfono;
 * con red, "deslizar para actualizar" refresca nombre, foto y cantón de cada destino.
 */
@Component({
  selector: 're-itinerario',
  standalone: true,
  imports: [NgIf, NgFor, RouterLink, IonicModule, IconoComponent, EstadoVacioComponent, PortadaDestinoComponent, HeaderCondensableDirective, FechaPipe],
  template: `
    <ion-header class="header-vidrio ion-no-border">
      <ion-toolbar>
        <ion-title><span class="titulo-header">Mi itinerario</span></ion-title>
        <ion-buttons slot="end" *ngIf="itinerario.items().length > 1">
          <ion-button (click)="ordenando = !ordenando" [attr.aria-pressed]="ordenando">
            <re-icono [nombre]="ordenando ? 'sincronizada' : 'reordenar'" slot="start" />{{ ordenando ? 'Listo' : 'Ordenar' }}
          </ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>

    <ion-content [fullscreen]="true" [scrollEvents]="true" reHeaderCondensable>
      <ion-refresher slot="fixed" (ionRefresh)="actualizar($any($event))" [disabled]="ordenando">
        <ion-refresher-content refreshingSpinner="crescent"></ion-refresher-content>
      </ion-refresher>

      <main class="pagina pagina--tabs">
        <header class="encabezado">
          <p class="eyebrow">Tu plan por El Oro</p>
          <p class="actualizado" role="status">
            <re-icono [nombre]="red.enLinea() ? 'sincronizada' : 'sinRed'" />
            <span>
              Actualizado: {{ itinerario.actualizadoEn() ? (itinerario.actualizadoEn() | fecha: 'completa') : 'todavía no' }}
              <ng-container *ngIf="!red.enLinea()"> · sin conexión, mostrando lo guardado en el teléfono</ng-container>
            </span>
          </p>
        </header>

        <div *ngIf="!itinerario.cargado()" class="lista" aria-busy="true" aria-label="Cargando itinerario">
          <ion-skeleton-text *ngFor="let i of [1, 2, 3]" [animated]="true" class="sk"></ion-skeleton-text>
        </div>

        <ng-container *ngIf="itinerario.cargado()">
          <p *ngIf="ordenando" class="ayuda texto-suave">Arrastra desde el asa de la derecha para cambiar el orden. Se guarda al soltar.</p>

          <ion-list *ngIf="itinerario.items().length; else vacio" class="lista-itinerario" lines="none">
            <ion-reorder-group [disabled]="!ordenando" (ionItemReorder)="reordenar($any($event))">
              <ion-item *ngFor="let it of itinerario.items(); let i = index; trackBy: porId" class="parada vidrio--ligero">
                <span class="parada__numero cifra" slot="start" aria-hidden="true">{{ i + 1 }}</span>
                <div class="parada__cuerpo">
                  <div class="parada__fila">
                    <re-portada-destino class="parada__foto mascara-organica" [destino]="portada(it)" />
                    <div class="parada__texto">
                      <h2 class="display">
                        <a *ngIf="it.disponible; else noDisponible" [routerLink]="['/destino', it.destinoId]" (click)="abrir($event, it)">{{ it.snapshot.nombre }}</a>
                        <ng-template #noDisponible><span>{{ it.snapshot.nombre }}</span></ng-template>
                      </h2>
                      <p class="dato-linea"><re-icono nombre="ruta" />{{ it.snapshot.canton }}</p>
                      <p *ngIf="!it.disponible" class="aviso-parada">
                        <re-icono nombre="alerta" />Ya no está en el catálogo
                      </p>
                    </div>
                  </div>

                  <div *ngIf="!ordenando" class="parada__acciones">
                    <label class="fecha-tentativa">
                      <span>Fecha tentativa</span>
                      <span class="fecha-campo">
                        <input
                          type="date"
                          [class.fecha--vacia]="!it.fechaTentativa"
                          [min]="hoy"
                          [value]="it.fechaTentativa ?? ''"
                          [attr.aria-label]="'Fecha tentativa para ' + it.snapshot.nombre"
                          (change)="fijarFecha(it, $any($event.target).value)"
                        />
                        <span *ngIf="!it.fechaTentativa" class="fecha-campo__vacia" aria-hidden="true">Sin fecha</span>
                      </span>
                    </label>
                    <ion-button class="quitar" fill="clear" color="danger" (click)="quitar(it)" [attr.aria-label]="'Quitar ' + it.snapshot.nombre + ' del itinerario'">
                      <re-icono nombre="quitar" slot="icon-only" />
                    </ion-button>
                  </div>
                  <p *ngIf="ordenando && it.fechaTentativa" class="texto-suave fecha-leida">{{ dia(it.fechaTentativa) }}</p>
                </div>
                <ion-reorder slot="end" [attr.aria-label]="'Mover ' + it.snapshot.nombre">
                  <re-icono nombre="reordenar" class="asa" />
                </ion-reorder>
              </ion-item>
            </ion-reorder-group>
          </ion-list>

          <ng-template #vacio>
            <div class="vidrio tarjeta-organica">
              <re-estado-vacio
                titulo="Tu itinerario está vacío"
                texto="Agrega destinos desde su ficha y ordénalos a tu gusto. Lo verás aunque no tengas señal."
              >
                <ion-button class="boton-vidrio" routerLink="/tabs/explorar"><re-icono nombre="brujula" slot="start" />Explorar destinos</ion-button>
              </re-estado-vacio>
            </div>
          </ng-template>
        </ng-container>
      </main>
    </ion-content>
  `,
  styles: [
    `
      .actualizado { display: flex; gap: 0.4rem; align-items: flex-start; margin: 0.35rem 0 0; color: var(--re-texto-suave); font-size: 0.88rem; }
      .actualizado re-icono { flex: none; font-size: 1.1rem; margin-top: 0.05rem; }
      .ayuda { margin: 0 0 0.6rem; font-size: 0.88rem; }
      .sk { height: 112px; border-radius: 26px 26px 26px 10px; --background: rgba(var(--re-cyan-rgb), 0.12); margin: 0; }
      .lista-itinerario { background: transparent; padding: 0; display: grid; gap: 0.75rem; }
      .parada {
        --background: transparent;
        --padding-start: 0.75rem;
        --inner-padding-end: 0.35rem;
        --min-height: 0;
        border-radius: 26px 26px 26px 10px;
        margin-bottom: 0.75rem;
      }
      .parada__numero {
        margin: 0 0.6rem 0 0;
        width: 1.9rem;
        height: 1.9rem;
        display: grid;
        place-items: center;
        border-radius: 999px;
        border: 1.5px solid var(--re-texto-cyan);
        color: var(--re-texto-cyan);
        font-weight: 800;
        font-size: 0.95rem;
      }
      .parada__cuerpo { flex: 1; min-width: 0; padding: 0.75rem 0; }
      .parada__fila { display: flex; gap: 0.75rem; align-items: center; }
      .parada__foto { width: 64px; height: 64px; flex: none; }
      .parada__texto { min-width: 0; }
      h2 { margin: 0 0 0.15rem; font-size: 1.08rem; }
      h2 a { color: inherit; text-decoration: none; }
      h2 a:focus-visible { outline: 2px solid var(--re-texto-cyan); }
      .dato-linea { display: flex; margin: 0; }
      .aviso-parada { display: flex; gap: 0.3rem; align-items: center; margin: 0.25rem 0 0; color: var(--re-texto-amber); font-size: 0.82rem; font-weight: 700; }
      .parada__acciones { display: flex; align-items: flex-end; justify-content: space-between; gap: 0.5rem; margin-top: 0.6rem; }
      .fecha-tentativa { display: grid; gap: 0.2rem; font-size: 0.78rem; font-weight: 700; color: var(--re-texto-suave); }
      .fecha-tentativa input {
        min-height: 40px;
        padding: 0.35rem 0.6rem;
        border-radius: 12px;
        border: 1px solid var(--re-borde-vidrio, rgba(255, 255, 255, 0.25));
        background: rgba(var(--re-blue-rgb), 0.12);
        color: var(--ion-text-color);
        font: 600 0.92rem var(--re-fuente-texto);
        color-scheme: dark;
      }
      :host-context(body.tema-claro) .fecha-tentativa input { color-scheme: light; }
      .fecha-tentativa input:focus-visible { outline: 2px solid var(--re-texto-cyan); outline-offset: 1px; }
      .fecha-leida { margin: 0.4rem 0 0; font-size: 0.85rem; }
      .quitar { --padding-start: 10px; --padding-end: 10px; min-height: 44px; min-width: 44px; margin: 0; font-size: 1.15rem; }
      ion-reorder { margin-left: 0.25rem; }
      .asa { font-size: 1.5rem; color: var(--re-texto-cyan); }
    `,
  ],
})
export class ItinerarioPage {
  readonly itinerario = inject(ItinerarioService);
  readonly red = inject(RedService);
  private readonly avisos = inject(AvisosService);
  private readonly router = inject(Router);

  ordenando = false;
  readonly hoy = hoyLocal();
  readonly dia = formatearDia;

  /** Con red, refresca los snapshots al entrar (sin bloquear: lo guardado ya está en pantalla). */
  ionViewWillEnter(): void {
    if (this.red.enLinea() && this.itinerario.items().length) void this.itinerario.refrescar();
  }

  portada(it: ItemItinerario): { nombre: string; imagenes: string[]; categoria: ItemItinerario['snapshot']['categoria'] } {
    return { nombre: it.snapshot.nombre, imagenes: it.snapshot.imagen ? [it.snapshot.imagen] : [], categoria: it.snapshot.categoria };
  }

  async actualizar(ev: RefresherCustomEvent): Promise<void> {
    try {
      if (!this.red.enLinea()) {
        await this.avisos.mostrar('Sin conexión: tu itinerario sigue disponible tal como lo guardaste.', 'info');
        return;
      }
      const { fallidos } = await this.itinerario.refrescar();
      if (fallidos) await this.avisos.mostrar(`No pudimos actualizar ${fallidos === 1 ? '1 destino' : fallidos + ' destinos'}. Se mantiene la copia guardada.`, 'error');
    } finally {
      void ev.target.complete();
    }
  }

  async reordenar(ev: CustomEvent<ItemReorderEventDetail>): Promise<void> {
    const { from, to } = ev.detail;
    // complete() sin lista: el orden real lo dibuja la signal que ya se actualizó.
    await this.itinerario.mover(from, to);
    ev.detail.complete(false);
  }

  async fijarFecha(it: ItemItinerario, valor: string): Promise<void> {
    await this.itinerario.fijarFecha(it.destinoId, valor || null);
  }

  /** Sin red el detalle no se puede cargar: se avisa en lugar de abrir una pantalla de error. */
  abrir(ev: Event, it: ItemItinerario): void {
    if (this.red.enLinea()) return;
    ev.preventDefault();
    ev.stopPropagation();
    void this.avisos.mostrar(`La ficha de ${it.snapshot.nombre} necesita conexión. Tu itinerario sí funciona sin señal.`, 'info');
  }

  async quitar(it: ItemItinerario): Promise<void> {
    const ok = await this.avisos.confirmar({
      titulo: '¿Quitar del itinerario?',
      mensaje: `${it.snapshot.nombre} saldrá de tu plan. Puedes volver a agregarlo desde su ficha.`,
      aceptar: 'Quitar',
      peligro: true,
    });
    if (ok) await this.itinerario.quitar(it.destinoId);
  }

  porId(_: number, it: ItemItinerario): string {
    return it.destinoId;
  }
}
