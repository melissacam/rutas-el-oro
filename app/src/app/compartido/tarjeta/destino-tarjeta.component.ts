import { NgIf } from '@angular/common';
import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Destino } from '../../core/modelos';
import { CalificacionComponent } from '../calificacion/calificacion.component';
import { EstadoInsigniaComponent } from '../estado/estado-insignia.component';
import { decimal, iconoDeCategoria } from '../formato';
import { IconoComponent } from '../icono/icono.component';
import { PortadaDestinoComponent } from '../portada/portada-destino.component';

@Component({
  selector: 're-destino-tarjeta',
  standalone: true,
  imports: [NgIf, RouterLink, IconoComponent, PortadaDestinoComponent, CalificacionComponent, EstadoInsigniaComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a class="tarjeta vidrio--ligero tarjeta-organica borde-ola presionable" [routerLink]="enlace" [attr.aria-label]="destino.nombre + ', ' + destino.canton">
      <re-portada-destino class="foto mascara-organica" [destino]="destino" />
      <div class="cuerpo">
        <div class="meta">
          <span *ngIf="destino.categoria as c" class="chip chip--gota chip--mini">
            <re-icono [nombre]="icono" />{{ c.nombre }}
          </span>
          <re-estado *ngIf="mostrarEstado" [estado]="destino.estado" />
        </div>
        <h3 class="display">{{ destino.nombre }}</h3>
        <p class="lugar"><re-icono nombre="ruta" />{{ destino.canton }}</p>
        <div class="pie">
          <ng-container *ngIf="destino.calificacionPromedio !== null; else sinResenas">
            <re-calificacion [valor]="redondeada" />
            <span class="cifra">{{ promedio }}</span>
          </ng-container>
          <ng-template #sinResenas><span class="sin-datos">Aún sin reseñas</span></ng-template>
        </div>
      </div>
    </a>
  `,
  styles: [
    `
      :host { display: block; }
      .tarjeta {
        display: grid;
        grid-template-columns: 36% 1fr;
        gap: 0.85rem;
        padding: 0.7rem 0.85rem 1.4rem 0.7rem;
        color: inherit;
        text-decoration: none;
      }
      .tarjeta:focus-visible { outline: 2px solid var(--re-texto-cyan); outline-offset: 2px; }
      .foto { min-height: 128px; --tam-icono: 2.6rem; }
      .cuerpo { min-width: 0; display: flex; flex-direction: column; gap: 0.2rem; }
      .meta { display: flex; flex-wrap: wrap; gap: 0.35rem; align-items: center; }
      .chip--mini { min-height: 28px; padding: 0.2rem 0.6rem 0.2rem 0.45rem; font-size: 0.75rem; }
      h3 { margin: 0.3rem 0 0; font-size: 1.15rem; line-height: 1.15; }
      .lugar { display: flex; align-items: center; gap: 0.3rem; margin: 0; color: var(--re-texto-suave); font-size: 0.85rem; }
      .lugar re-icono { color: var(--re-texto-cyan); }
      .pie { display: flex; align-items: center; gap: 0.4rem; margin-top: auto; padding-top: 0.3rem; font-size: 0.85rem; }
      .pie re-calificacion { --tam: 1rem; }
      .sin-datos { color: var(--re-texto-suave); font-size: 0.8rem; }
    `,
  ],
})
export class DestinoTarjetaComponent {
  @Input({ required: true }) destino!: Destino;
  @Input() enlace: string | unknown[] = [];
  @Input() mostrarEstado = false;

  get icono() {
    return iconoDeCategoria(this.destino.categoria?.icono);
  }
  get redondeada(): number {
    return Math.round(this.destino.calificacionPromedio ?? 0);
  }
  get promedio(): string {
    return decimal(this.destino.calificacionPromedio ?? 0);
  }
}
