import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { IconoComponent } from '../icono/icono.component';
import { NombreIcono } from '../icono/iconos';

/** Todos los estados que la app muestra: destino, reserva, salida y cola de reseñas. */
export type EstadoVisible =
  | 'BORRADOR'
  | 'EN_REVISION'
  | 'PUBLICADO'
  | 'ARCHIVADO'
  | 'CONFIRMADA'
  | 'CANCELADA'
  | 'ASISTIDA'
  | 'PROGRAMADA'
  | 'PENDIENTE'
  | 'SINCRONIZADA'
  | 'REQUIERE_CORRECCION'
  | 'VISIBLE'
  | 'OCULTA';

type Tono = 'mint' | 'cyan' | 'amber' | 'magenta' | 'blue' | 'neutro';

const ESTADOS: Record<EstadoVisible, { texto: string; icono: NombreIcono; tono: Tono }> = {
  BORRADOR: { texto: 'Borrador', icono: 'corregir', tono: 'neutro' },
  EN_REVISION: { texto: 'En revisión', icono: 'pendiente', tono: 'amber' },
  PUBLICADO: { texto: 'Publicado', icono: 'sincronizada', tono: 'mint' },
  ARCHIVADO: { texto: 'Archivado', icono: 'balcon', tono: 'neutro' },
  CONFIRMADA: { texto: 'Confirmada', icono: 'boleto', tono: 'cyan' },
  CANCELADA: { texto: 'Cancelada', icono: 'cancelada', tono: 'magenta' },
  ASISTIDA: { texto: 'Asistió', icono: 'sincronizada', tono: 'mint' },
  PROGRAMADA: { texto: 'Programada', icono: 'calendario', tono: 'blue' },
  PENDIENTE: { texto: 'Pendiente', icono: 'pendiente', tono: 'amber' },
  SINCRONIZADA: { texto: 'Sincronizada', icono: 'sincronizada', tono: 'mint' },
  REQUIERE_CORRECCION: { texto: 'Requiere corrección', icono: 'alerta', tono: 'magenta' },
  VISIBLE: { texto: 'Visible', icono: 'resena', tono: 'mint' },
  OCULTA: { texto: 'Oculta', icono: 'cancelada', tono: 'magenta' },
};

@Component({
  selector: 're-estado',
  standalone: true,
  imports: [IconoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<re-icono [nombre]="info.icono" /><span>{{ texto ?? info.texto }}</span>`,
  host: { '[class]': '"tono-" + info.tono', role: 'status' },
  styles: [
    `
      :host {
        display: inline-flex;
        align-items: center;
        gap: 0.35rem;
        padding: 0.28rem 0.7rem 0.28rem 0.5rem;
        border-radius: 999px 999px 999px 6px;
        border: 1px solid currentColor;
        font: 700 0.78rem/1 var(--re-fuente-texto);
        letter-spacing: 0.01em;
        white-space: nowrap;
        background: rgba(255, 255, 255, 0.06);
      }
      @supports (background: color-mix(in srgb, red 10%, transparent)) {
        :host {
          background: color-mix(in srgb, currentColor 14%, transparent);
        }
      }
      re-icono {
        font-size: 1rem;
      }
      :host(.tono-mint) { color: var(--re-texto-mint); }
      :host(.tono-cyan) { color: var(--re-texto-cyan); }
      :host(.tono-amber) { color: var(--re-texto-amber); }
      :host(.tono-magenta) { color: var(--re-texto-magenta); }
      :host(.tono-blue) { color: var(--re-texto-blue); }
      :host(.tono-neutro) { color: var(--re-texto-suave); }
    `,
  ],
})
export class EstadoInsigniaComponent {
  @Input({ required: true }) estado!: EstadoVisible;
  /** Texto alternativo (p. ej. "Requiere corrección: reserva cancelada"). */
  @Input() texto?: string;

  get info(): (typeof ESTADOS)[EstadoVisible] {
    return ESTADOS[this.estado];
  }
}
