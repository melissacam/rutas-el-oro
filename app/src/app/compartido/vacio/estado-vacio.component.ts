import { NgIf } from '@angular/common';
import { ChangeDetectionStrategy, Component, Input } from '@angular/core';

/**
 * Estado vacío / error con ilustración propia: cerros de la parte alta, una ruta punteada que
 * se pierde y un manglar a la orilla. La variante `sin-red` cambia el sol por una nube tachada.
 * La acción se proyecta: <re-estado-vacio titulo="..." texto="..."><ion-button/></re-estado-vacio>
 */
@Component({
  selector: 're-estado-vacio',
  standalone: true,
  imports: [NgIf],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg class="ilustracion" viewBox="0 0 240 150" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="re-cerro-a" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style="stop-color: var(--re-mint); stop-opacity: 0.55" />
          <stop offset="1" style="stop-color: var(--re-cyan); stop-opacity: 0.08" />
        </linearGradient>
        <linearGradient id="re-cerro-b" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style="stop-color: var(--re-blue); stop-opacity: 0.55" />
          <stop offset="1" style="stop-color: var(--re-blue); stop-opacity: 0.05" />
        </linearGradient>
      </defs>
      <g *ngIf="variante === 'sin-red'; else sol" class="trazo" style="stroke: var(--re-texto-suave)">
        <path d="M168 44h26a11 11 0 0 0 1.6-21.9A15.5 15.5 0 0 0 166 25a9.5 9.5 0 0 0 2 19Z" />
        <path d="M160 14l42 40" />
      </g>
      <ng-template #sol>
        <circle cx="182" cy="32" r="15" style="fill: var(--re-amber); opacity: 0.85" />
      </ng-template>
      <path d="M0 118C30 84 52 62 80 62c22 0 30 26 52 26 18 0 30-30 50-30 20 0 34 30 58 52v40H0Z" fill="url(#re-cerro-b)" />
      <path d="M0 132c26-22 50-36 82-36 30 0 48 22 80 22 30 0 52-10 78-20v52H0Z" fill="url(#re-cerro-a)" />
      <path class="trazo ruta" d="M44 150c4-18 24-24 46-28s34-14 30-28-22-14-20-26" />
      <g class="trazo" style="stroke: var(--re-texto-mint); stroke-width: 1.5" transform="translate(160 88) scale(1.45)">
        <path d="M7.6 7.6c-1.4 0-2.2-1.4-1.4-2.6.5-.7 1.3-.9 2-.7.6-1.2 2-1.9 3.4-1.6 1-.9 2.8-.8 3.7.3 1.5-.2 2.8 1 2.5 2.4-.2 1.3-1.3 2.2-2.6 2.2Z" />
        <path d="M12 7.6v5.2M12 9.8l2.4-1.6M12 12.4c-1.4-1.2-3.6-1.4-5.4-.4S3.8 15 3.4 18.6M12 12.4c1.4-1.2 3.6-1.4 5.4-.4s2.8 3 3.2 6.6M12 12.8c-1.6.6-2.8 2.6-3 5.8M12 12.8c1.6.6 2.8 2.6 3 5.8" />
      </g>
      <circle cx="100" cy="68" r="4.5" style="fill: var(--re-magenta)" />
    </svg>
    <h3 class="display">{{ titulo }}</h3>
    <p *ngIf="texto">{{ texto }}</p>
    <div class="accion"><ng-content></ng-content></div>
  `,
  styles: [
    `
      :host {
        display: flex;
        flex-direction: column;
        align-items: center;
        text-align: center;
        padding: 1.5rem 1.25rem 1.75rem;
        gap: 0.4rem;
      }
      .ilustracion {
        width: min(240px, 72%);
        -webkit-mask: linear-gradient(90deg, transparent, #000 14%, #000 86%, transparent);
        mask: linear-gradient(90deg, transparent, #000 14%, #000 86%, transparent);
        height: auto;
        margin-bottom: 0.5rem;
      }
      .trazo {
        fill: none;
        stroke-width: 2.2;
        stroke-linecap: round;
        stroke-linejoin: round;
      }
      .ruta {
        stroke: var(--re-texto);
        stroke-dasharray: 0.1 7;
        stroke-width: 3.2;
        opacity: 0.75;
      }
      h3 {
        margin: 0;
        font-size: 1.3rem;
      }
      p {
        margin: 0;
        max-width: 32ch;
        color: var(--re-texto-suave);
        line-height: 1.45;
      }
      .accion:not(:empty) {
        margin-top: 0.75rem;
      }
    `,
  ],
})
export class EstadoVacioComponent {
  @Input({ required: true }) titulo!: string;
  @Input() texto?: string;
  @Input() variante: 'vacio' | 'sin-red' = 'vacio';
}
