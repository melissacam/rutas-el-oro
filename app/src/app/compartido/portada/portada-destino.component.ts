import { NgIf } from '@angular/common';
import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { Destino } from '../../core/modelos';
import { iconoDeCategoria, tonoDeCategoria } from '../formato';
import { IconoComponent } from '../icono/icono.component';

/**
 * Imagen del destino con máscara orgánica. Si el destino no tiene foto (o falla al cargar, p. ej. sin red),
 * se ilustra con el tono de su categoría y su icono: nunca queda un hueco gris.
 */
@Component({
  selector: 're-portada-destino',
  standalone: true,
  imports: [NgIf, IconoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <img
      *ngIf="url && !fallo; else ilustrada"
      [src]="url"
      [alt]="'Foto de ' + destino.nombre"
      loading="lazy"
      decoding="async"
      (error)="fallo = true"
    />
    <ng-template #ilustrada>
      <div class="ilustrada" [class]="'tono-' + tono" role="img" [attr.aria-label]="'Ilustración de ' + destino.nombre">
        <span class="sol"></span>
        <re-icono [nombre]="icono" />
      </div>
    </ng-template>
  `,
  styles: [
    `
      :host {
        display: block;
        overflow: hidden;
        background: var(--re-sobre-vidrio);
      }
      img,
      .ilustrada {
        display: block;
        width: 100%;
        height: 100%;
        object-fit: cover;
      }
      .ilustrada {
        position: relative;
        display: grid;
        place-items: center;
        font-size: var(--tam-icono, 3.2rem);
        color: rgba(255, 255, 255, 0.9);
      }
      .sol {
        position: absolute;
        top: 16%;
        right: 18%;
        width: 22%;
        aspect-ratio: 1;
        border-radius: 50%;
        background: rgba(var(--re-amber-rgb), 0.85);
      }
      .tono-costa { background: linear-gradient(170deg, rgba(var(--re-cyan-rgb), .95), rgba(var(--re-mint-rgb), .75) 55%, rgba(var(--re-blue-rgb), .9)); }
      .tono-patrimonio { background: linear-gradient(165deg, rgba(var(--re-amber-rgb), .9), rgba(var(--re-magenta-rgb), .75) 70%, rgba(var(--re-blue-rgb), .8)); }
      .tono-bosque { background: linear-gradient(170deg, rgba(var(--re-mint-rgb), .95), rgba(var(--re-cyan-rgb), .6) 50%, rgba(15, 113, 77, .95)); }
      .tono-oro { background: linear-gradient(160deg, rgba(var(--re-amber-rgb), .95), rgba(113, 77, 15, .95)); }
      .tono-cacao { background: linear-gradient(165deg, rgba(var(--re-magenta-rgb), .8), rgba(var(--re-amber-rgb), .85) 60%, rgba(113, 77, 15, .9)); }
      .tono-altura { background: linear-gradient(170deg, rgba(var(--re-blue-rgb), .95), rgba(var(--re-cyan-rgb), .7) 60%, rgba(var(--re-mint-rgb), .8)); }
      .tono-oro .sol,
      .tono-cacao .sol { background: rgba(255, 255, 255, 0.35); }
    `,
  ],
})
export class PortadaDestinoComponent {
  /** Basta con nombre, imágenes y categoría: así también sirve para el snapshot offline del itinerario. */
  @Input({ required: true }) destino!: Pick<Destino, 'nombre' | 'imagenes' | 'categoria'>;
  fallo = false;

  get url(): string | null {
    return this.destino.imagenes[0] ?? null;
  }
  get icono() {
    return iconoDeCategoria(this.destino.categoria?.icono);
  }
  get tono() {
    return tonoDeCategoria(this.destino.categoria?.slug);
  }
}
