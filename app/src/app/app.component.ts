import { NgIf } from '@angular/common';
import { Component, inject } from '@angular/core';
import { IonicModule } from '@ionic/angular';
import { ColaResenasService } from './core/cola-resenas.service';
import { ItinerarioService } from './core/itinerario.service';
import { RedService } from './core/red.service';
import { FondoVivoComponent } from './compartido/fondo-vivo/fondo-vivo.component';
import { IconoComponent } from './compartido/icono/icono.component';

@Component({
  selector: 're-root',
  standalone: true,
  imports: [NgIf, IonicModule, FondoVivoComponent, IconoComponent],
  template: `
    <ion-app>
      <re-fondo-vivo />
      <ion-router-outlet />
      <div *ngIf="!red.enLinea()" class="sin-red vidrio" role="status" aria-live="polite">
        <re-icono nombre="sinRed" /> Sin conexión
      </div>
    </ion-app>
  `,
  styles: [
    `
      .sin-red {
        position: fixed;
        z-index: 30;
        /* Sobre la barra de pestañas: arriba tapaba el título de cada página. */
        bottom: calc(92px + var(--ion-safe-area-bottom, 0px));
        left: 50%;
        transform: translateX(-50%);
        display: inline-flex;
        align-items: center;
        gap: 0.4rem;
        padding: 0.4rem 0.9rem;
        border-radius: 999px;
        color: var(--re-texto-amber);
        font: 700 0.8rem/1 var(--re-fuente-texto);
        pointer-events: none;
      }
      .sin-red re-icono { font-size: 1.1rem; }
    `,
  ],
})
export class AppComponent {
  readonly red = inject(RedService);

  constructor() {
    // Se crean al arrancar para que carguen los datos de la cuenta y la cola empiece a reintentar sola.
    inject(ItinerarioService);
    inject(ColaResenasService);
  }
}
