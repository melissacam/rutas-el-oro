import { NgIf } from '@angular/common';
import { Component, EventEmitter, inject, Input, OnInit, Output } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { IonicModule } from '@ionic/angular';
import { BorradorResena, ColaResenasService, NuevaResena } from '../../core/cola-resenas.service';
import { ResenasApiService } from '../../core/api/resenas.service';
import { ErrorApp } from '../../core/errores';
import { Resena } from '../../core/modelos';
import { RedService } from '../../core/red.service';
import { CalificacionComponent } from '../../compartido/calificacion/calificacion.component';
import { FechaPipe } from '../../compartido/formato';
import { IconoComponent } from '../../compartido/icono/icono.component';

export type ObjetivoResena = Omit<NuevaResena, 'calificacion' | 'texto'>;

/**
 * Escribir o corregir una reseña. Guardar NUNCA depende de la red: el borrador queda en la cola
 * del teléfono y se envía cuando se pueda.
 */
@Component({
  selector: 're-resena-hoja',
  standalone: true,
  imports: [NgIf, ReactiveFormsModule, IonicModule, IconoComponent, CalificacionComponent, FechaPipe],
  template: `
    <form class="hoja" [formGroup]="form" (ngSubmit)="guardar()" novalidate>
      <p class="eyebrow">{{ editando ? 'Editar reseña publicada' : borrador ? 'Corregir reseña' : 'Tu reseña' }}</p>
      <h2 class="display">{{ objetivo.destinoNombre }}</h2>
      <p *ngIf="objetivo.fechaSalida" class="dato-linea"><re-icono nombre="calendario" />Salida del {{ objetivo.fechaSalida | fecha: 'larga' }}</p>

      <div *ngIf="borrador?.mensaje as m" class="mensaje mensaje--error" role="alert">
        <re-icono nombre="alerta" />
        <div>El servidor no la aceptó<p>{{ m }}</p></div>
      </div>

      <div class="campo calificar">
        <span id="etq-calificacion" class="calificar__etiqueta">¿Cómo te fue?</span>
        <re-calificacion
          [editable]="true"
          [valor]="form.controls.calificacion.value"
          etiqueta="Calificación de 1 a 5 pepitas"
          (valorChange)="form.controls.calificacion.setValue($event); form.controls.calificacion.markAsTouched()"
        />
        <span class="texto-suave">{{ textoCalificacion }}</span>
        <p *ngIf="error('calificacion') as m" class="campo__error" role="alert"><re-icono nombre="alerta" />{{ m }}</p>
      </div>

      <div class="campo">
        <ion-textarea
          formControlName="texto"
          label="Cuéntales a otros visitantes"
          labelPlacement="floating"
          fill="outline"
          [autoGrow]="true"
          [counter]="true"
          [maxlength]="1000"
          [rows]="4"
          [class.ion-invalid]="error('texto')"
          [class.ion-touched]="error('texto')"
        ></ion-textarea>
        <p *ngIf="error('texto') as m; else ayuda" class="campo__error" role="alert"><re-icono nombre="alerta" />{{ m }}</p>
        <ng-template #ayuda><p class="campo__ayuda">Entre 10 y 1000 caracteres.</p></ng-template>
      </div>

      <div *ngIf="editando && !red.enLinea()" class="mensaje mensaje--aviso" role="status">
        <re-icono nombre="sinRed" />
        <div>Sin conexión<p>Editar una reseña ya publicada necesita señal: el cambio se aplica en el servidor.</p></div>
      </div>

      <div *ngIf="!editando && !red.enLinea()" class="mensaje mensaje--info" role="status">
        <re-icono nombre="pendiente" />
        <div>Sin conexión, no hay problema<p>La guardamos en este teléfono y la enviamos sola cuando vuelva la señal.</p></div>
      </div>

      <div *ngIf="form.errors?.['servidor'] as m" class="mensaje mensaje--error" role="alert">
        <re-icono nombre="alerta" /><div>{{ m }}</div>
      </div>

      <ion-button expand="block" type="submit" [disabled]="guardando || (!!editando && !red.enLinea())">
        <ion-spinner *ngIf="guardando" name="crescent" slot="start"></ion-spinner>
        <re-icono *ngIf="!guardando" nombre="resena" slot="start" />
        {{ editando ? 'Guardar cambios' : borrador ? 'Guardar corrección y reenviar' : 'Guardar reseña' }}
      </ion-button>
      <ion-button expand="block" fill="clear" color="secondary" type="button" (click)="cerrar.emit()" [disabled]="guardando">Ahora no</ion-button>
    </form>
  `,
  styles: [
    `
      .hoja { padding: 0.75rem 1.25rem calc(1.25rem + var(--ion-safe-area-bottom, 0px)); }
      h2 { margin: 0.25rem 0 0.4rem; font-size: 1.45rem; }
      .dato-linea { display: flex; margin: 0 0 0.6rem; }
      .calificar { display: grid; gap: 0.2rem; justify-items: start; margin: 0.8rem 0 0.4rem; }
      .calificar__etiqueta { font-weight: 700; }
      re-calificacion { --tam: 1.9rem; margin-left: -0.6rem; }
      .mensaje { margin: 0.6rem 0; }
    `,
  ],
})
export class ResenaHojaComponent implements OnInit {
  private readonly cola = inject(ColaResenasService);
  private readonly api = inject(ResenasApiService);
  readonly red = inject(RedService);

  @Input({ required: true }) objetivo!: ObjetivoResena;
  /** Presente al corregir un borrador rechazado. */
  @Input() borrador: BorradorResena | null = null;
  /** Presente al editar una reseña ya publicada (PATCH directo, requiere red). */
  @Input() editando: Resena | null = null;
  @Output() readonly guardada = new EventEmitter<Resena | null>();
  @Output() readonly cerrar = new EventEmitter<void>();

  readonly form = new FormGroup({
    calificacion: new FormControl<number | null>(null, { validators: [Validators.required, Validators.min(1), Validators.max(5)] }),
    texto: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, (c) => (c.value.trim().length < 10 ? { corto: true } : null), Validators.maxLength(1000)],
    }),
  });
  guardando = false;
  enviado = false;

  ngOnInit(): void {
    const previa = this.editando ?? this.borrador;
    if (previa) this.form.setValue({ calificacion: previa.calificacion, texto: previa.texto });
  }

  get textoCalificacion(): string {
    const v = this.form.controls.calificacion.value;
    return v === null ? 'Sin calificar' : `${v} de 5 pepitas`;
  }

  /** Error local del campo; si no hay, el que devolvió el servidor la última vez (detalles[]). */
  error(campo: 'calificacion' | 'texto'): string | null {
    const c = this.form.controls[campo];
    if (c.invalid && (c.touched || this.enviado)) {
      if (campo === 'calificacion') return 'Elige de 1 a 5 pepitas.';
      if (c.hasError('maxlength')) return 'La reseña admite hasta 1000 caracteres.';
      return 'Cuéntanos un poco más: al menos 10 caracteres.';
    }
    if (this.borrador && c.pristine) return this.borrador.detalles.find((d) => d.campo === campo)?.mensaje ?? null;
    return null;
  }

  async guardar(): Promise<void> {
    this.enviado = true;
    this.form.markAllAsTouched();
    const { calificacion, texto } = this.form.getRawValue();
    if (this.form.invalid || calificacion === null) return;
    this.guardando = true;
    try {
      if (this.editando) {
        this.guardada.emit(await this.api.editar(this.editando.id, { calificacion, texto: texto.trim() }));
        return;
      }
      if (this.borrador) await this.cola.corregir(this.borrador.clientId, { calificacion, texto });
      else await this.cola.encolar({ ...this.objetivo, calificacion, texto });
      this.guardada.emit(null);
    } catch (e) {
      const err = e instanceof ErrorApp ? e : null;
      const campo = err?.detalleDe('texto');
      if (campo) this.form.controls.texto.setErrors({ servidor: campo });
      this.form.setErrors({ servidor: err?.message ?? 'No pudimos guardarla.' });
    } finally {
      this.guardando = false;
    }
  }
}
