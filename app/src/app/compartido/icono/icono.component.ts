import { NgFor } from '@angular/common';
import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { ICONOS, NombreIcono, Trazo } from './iconos';

/**
 * <re-icono nombre="manglar" />            decorativo (aria-hidden)
 * <re-icono nombre="ruta" etiqueta="Itinerario" />   con nombre accesible (role="img")
 * Tamaño = font-size del contenedor (1em); color = currentColor.
 */
@Component({
  selector: 're-icono',
  standalone: true,
  imports: [NgFor],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      [attr.stroke-width]="grosor"
      stroke-linecap="round"
      stroke-linejoin="round"
      [attr.role]="etiqueta ? 'img' : null"
      [attr.aria-label]="etiqueta || null"
      [attr.aria-hidden]="etiqueta ? null : 'true'"
      focusable="false"
    >
      <path
        *ngFor="let t of trazos; let primero = first"
        [attr.d]="t.d"
        [attr.fill]="t.relleno || (macizo && primero) ? 'currentColor' : null"
        [attr.fill-opacity]="macizo && primero && !t.relleno ? 0.3 : null"
        [attr.stroke]="t.relleno ? 'none' : null"
        [attr.stroke-dasharray]="t.punteado ? '0.1 3' : null"
        [attr.stroke-width]="t.punteado ? grosor + 0.6 : null"
        [attr.opacity]="t.tenue ? 0.62 : null"
      />
    </svg>
  `,
  styles: [
    `
      :host {
        display: inline-flex;
        width: 1em;
        height: 1em;
        flex: none;
        line-height: 0;
        vertical-align: -0.15em;
      }
      svg {
        width: 100%;
        height: 100%;
        overflow: visible;
      }
    `,
  ],
})
export class IconoComponent {
  @Input({ required: true }) nombre!: NombreIcono;
  /** Si se indica, el icono se anuncia a lectores de pantalla; si no, es decorativo. */
  @Input() etiqueta?: string;
  @Input() grosor = 1.75;
  /** Rellena suavemente la silueta (primer trazo): p. ej. pepita "llena" en la calificación. */
  @Input() macizo = false;

  get trazos(): readonly Trazo[] {
    return ICONOS[this.nombre] ?? [];
  }
}
