import { NgFor } from '@angular/common';
import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import { IconoComponent } from '../icono/icono.component';

/**
 * Calificación 1–5 con pepitas de oro (no estrellas). Solo lectura o editable.
 * Editable = grupo de radios accesible (flechas cambian el valor); null = "Sin calificar".
 */
@Component({
  selector: 're-calificacion',
  standalone: true,
  imports: [NgFor, IconoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="pepitas"
      [attr.role]="editable ? 'radiogroup' : 'img'"
      [attr.aria-label]="editable ? etiqueta : textoLectura"
      (keydown)="teclado($event)"
    >
      <button
        *ngFor="let n of niveles"
        type="button"
        class="pepita"
        [class.llena]="valor !== null && n <= valor"
        [disabled]="!editable"
        [attr.role]="editable ? 'radio' : null"
        [attr.aria-checked]="editable ? n === valor : null"
        [attr.aria-label]="editable ? n + (n === 1 ? ' pepita' : ' pepitas') : null"
        [attr.aria-hidden]="editable ? null : 'true'"
        [attr.tabindex]="editable ? (n === (valor ?? 1) ? 0 : -1) : -1"
        (click)="elegir(n)"
      >
        <re-icono nombre="pepita" [macizo]="valor !== null && n <= valor" />
      </button>
    </div>
  `,
  styles: [
    `
      :host {
        display: inline-flex;
        --tam: 1.35rem;
      }
      .pepitas {
        display: inline-flex;
        gap: 0.15rem;
      }
      .pepita {
        display: inline-grid;
        place-items: center;
        padding: 0;
        border: 0;
        background: none;
        color: var(--re-texto-suave);
        font-size: var(--tam);
        opacity: 0.55;
        transition: transform var(--re-dur) var(--re-ease), color var(--re-dur) var(--re-ease);
      }
      .pepita:disabled {
        cursor: default;
      }
      .pepita:not(:disabled) {
        min-width: 44px;
        min-height: 44px;
        cursor: pointer;
      }
      .pepita:not(:disabled):active {
        transform: scale(0.9);
      }
      .pepita:focus-visible {
        outline: 2px solid var(--re-texto-cyan);
        outline-offset: 1px;
        border-radius: 12px;
      }
      .pepita.llena {
        color: var(--re-texto-amber);
        opacity: 1;
        filter: drop-shadow(0 2px 6px rgba(var(--re-amber-rgb), 0.45));
      }
    `,
  ],
})
export class CalificacionComponent {
  @Input() valor: number | null = null;
  @Input() editable = false;
  @Input() etiqueta = 'Calificación';
  @Output() readonly valorChange = new EventEmitter<number>();

  readonly niveles = [1, 2, 3, 4, 5] as const;

  get textoLectura(): string {
    return this.valor === null ? 'Sin calificar' : `${this.valor.toFixed(1).replace('.0', '')} de 5 pepitas`;
  }

  elegir(n: number): void {
    if (!this.editable) return;
    this.valor = n;
    this.valorChange.emit(n);
  }

  teclado(ev: KeyboardEvent): void {
    if (!this.editable) return;
    const actual = this.valor ?? 0;
    if (ev.key === 'ArrowRight' || ev.key === 'ArrowUp') {
      ev.preventDefault();
      this.elegir(Math.min(5, actual + 1));
    } else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowDown') {
      ev.preventDefault();
      this.elegir(Math.max(1, actual - 1));
    }
  }
}
