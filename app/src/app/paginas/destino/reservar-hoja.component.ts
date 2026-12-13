import { NgIf } from '@angular/common';
import { Component, EventEmitter, inject, Input, OnChanges, Output } from '@angular/core';
import { IonicModule } from '@ionic/angular';
import { ReservasService } from '../../core/api/reservas.service';
import { ErrorApp } from '../../core/errores';
import { Reserva, Salida } from '../../core/modelos';
import { RedService } from '../../core/red.service';
import { uuid } from '../../core/uuid';
import { cupos as textoCupos, FechaPipe } from '../../compartido/formato';
import { IconoComponent } from '../../compartido/icono/icono.component';

/** Códigos tras los cuales la salida ya no admite esa reserva: hay que refrescar la lista de salidas. */
const AGOTADA = new Set(['SIN_CUPOS', 'RESERVAS_CERRADAS', 'SALIDA_NO_DISPONIBLE']);

@Component({
  selector: 're-reservar-hoja',
  standalone: true,
  imports: [NgIf, IonicModule, IconoComponent, FechaPipe],
  template: `
    <div class="hoja">
      <p class="eyebrow">Reservar salida</p>
      <h2 class="display">{{ destino }}</h2>
      <p class="dato-linea"><re-icono nombre="calendario" />{{ salida.fechaInicio | fecha: 'larga' }} · {{ salida.fechaInicio | fecha: 'hora' }}</p>
      <p class="dato-linea"><re-icono nombre="pendiente" />Reservas hasta {{ salida.cierreReservas | fecha: 'cortaHora' }}</p>

      <div class="selector" role="group" aria-labelledby="etq-cupos">
        <span id="etq-cupos">¿Cuántos cupos?</span>
        <div class="contador">
          <button type="button" class="paso" (click)="cambiar(-1)" [disabled]="cupos <= 1 || enviando" aria-label="Quitar un cupo">−</button>
          <output class="cifra" aria-live="polite">{{ cupos }}</output>
          <button type="button" class="paso" (click)="cambiar(1)" [disabled]="cupos >= maximo || enviando" aria-label="Agregar un cupo">+</button>
        </div>
        <small>Quedan {{ disponibles }}. Máximo 10 por reserva.</small>
      </div>

      <div *ngIf="!red.enLinea()" class="mensaje mensaje--aviso" role="status">
        <re-icono nombre="sinRed" />
        <div>Sin conexión<p>Para reservar necesitas señal: así confirmamos que el cupo todavía existe. Tu elección se mantiene.</p></div>
      </div>

      <div *ngIf="error" class="mensaje" [class.mensaje--error]="!incierto" [class.mensaje--aviso]="incierto" role="alert">
        <re-icono [nombre]="incierto ? 'pendiente' : 'alerta'" />
        <div>{{ error }}<p *ngIf="incierto">Reintentar es seguro: si ya se confirmó, verás la misma reserva y no se cobrará otro cupo.</p></div>
      </div>

      <ion-button expand="block" (click)="confirmar()" [disabled]="enviando || !red.enLinea() || disponibles === 0">
        <ion-spinner *ngIf="enviando" name="crescent" slot="start"></ion-spinner>
        <re-icono *ngIf="!enviando" nombre="boleto" slot="start" />
        {{ enviando ? 'Confirmando…' : incierto ? 'Reintentar reserva' : 'Confirmar ' + textoCupos(cupos) }}
      </ion-button>
      <ion-button expand="block" fill="clear" color="secondary" (click)="cerrar.emit()" [disabled]="enviando">Ahora no</ion-button>
    </div>
  `,
  styles: [
    `
      .hoja { padding: 0.75rem 1.25rem calc(1.25rem + var(--ion-safe-area-bottom, 0px)); }
      h2 { margin: 0.25rem 0 0.6rem; font-size: 1.45rem; }
      .dato-linea { display: flex; margin: 0.2rem 0; }
      .selector { display: grid; gap: 0.5rem; margin: 1.2rem 0 0.75rem; font-weight: 700; }
      .selector small { color: var(--re-texto-suave); font-weight: 500; }
      .contador { display: flex; align-items: center; gap: 1rem; }
      .contador output { min-width: 2ch; text-align: center; font-size: 1.8rem; }
      .paso {
        width: 52px; height: 52px; border-radius: 18px 18px 18px 6px;
        border: 1px solid var(--ion-border-color); background: var(--re-sobre-vidrio); color: var(--re-texto);
        font: 700 1.5rem/1 var(--re-fuente-texto); cursor: pointer;
      }
      .paso:disabled { opacity: 0.4; cursor: default; }
      .paso:not(:disabled):active { transform: scale(0.94); }
      ion-button { margin-top: 0.5rem; }
    `,
  ],
})
export class ReservarHojaComponent implements OnChanges {
  @Input({ required: true }) salida!: Salida;
  @Input({ required: true }) destino!: string;
  @Output() readonly listo = new EventEmitter<{ reserva: Reserva; repetida: boolean }>();
  @Output() readonly agotada = new EventEmitter<void>();
  @Output() readonly cerrar = new EventEmitter<void>();

  private readonly reservas = inject(ReservasService);
  readonly red = inject(RedService);
  readonly textoCupos = textoCupos;

  cupos = 1;
  enviando = false;
  error: string | null = null;
  /** true = no sabemos si el servidor la confirmó (fallo de red/5xx): se reintenta con la misma clave. */
  incierto = false;
  private clave = uuid();

  get disponibles(): number {
    return this.salida.cuposDisponibles;
  }
  get maximo(): number {
    return Math.max(1, Math.min(10, this.disponibles));
  }

  /** Si la disponibilidad se actualiza (p. ej. tras un 409), el contador no puede quedar por encima. */
  ngOnChanges(): void {
    if (this.cupos > this.maximo) {
      this.cupos = this.maximo;
      this.clave = uuid();
    }
  }

  cambiar(delta: number): void {
    const nuevo = Math.min(this.maximo, Math.max(1, this.cupos + delta));
    if (nuevo === this.cupos) return;
    this.cupos = nuevo;
    // Otro cuerpo = otra operación: clave nueva (reusar la anterior daría 422 IDEMPOTENCY_KEY_REUTILIZADA).
    this.clave = uuid();
    this.incierto = false;
    this.error = null;
  }

  async confirmar(): Promise<void> {
    if (this.enviando) return;
    this.enviando = true;
    this.error = null;
    try {
      const r = await this.reservas.reservar({ salidaId: this.salida.id, cupos: this.cupos, clave: this.clave });
      this.incierto = false;
      this.listo.emit(r);
    } catch (e) {
      const err = e instanceof ErrorApp ? e : new ErrorApp(-1, 'DESCONOCIDO', 'No pudimos confirmar la reserva.');
      if (err.codigo === 'SIN_RED' && !this.red.enLinea()) {
        // No salió la petición: la clave sigue sin usar.
        this.error = err.message;
        this.incierto = false;
      } else if (err.esTransitorio || err.codigo === 'EN_PROCESO') {
        // Pudo haberse confirmado en el servidor: misma clave para el reintento.
        this.error =
          err.codigo === 'EN_PROCESO'
            ? 'Tu reserva todavía se está procesando. Espera unos segundos y reintenta.'
            : 'Se cortó la comunicación y no sabemos si la reserva alcanzó a confirmarse.';
        this.incierto = true;
      } else {
        // Respuesta definitiva del servidor: el próximo intento es otra operación.
        this.clave = uuid();
        this.incierto = false;
        this.error =
          err.codigo === 'SIN_CUPOS'
            ? 'Alguien más tomó esos cupos hace un momento. Actualizamos la disponibilidad.'
            : err.message;
        if (AGOTADA.has(err.codigo)) this.agotada.emit();
      }
    } finally {
      this.enviando = false;
    }
  }
}
