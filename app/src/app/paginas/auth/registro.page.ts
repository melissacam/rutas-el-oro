import { NgIf } from '@angular/common';
import { Component, inject, Input } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { ErrorApp } from '../../core/errores';
import { SesionService } from '../../core/sesion.service';
import { IconoComponent } from '../../compartido/icono/icono.component';

type Campo = 'nombre' | 'email' | 'password' | 'confirmacion';

function coinciden(g: AbstractControl): ValidationErrors | null {
  const p = g.get('password')?.value as string;
  const c = g.get('confirmacion')?.value as string;
  return p && c && p !== c ? { noCoinciden: true } : null;
}

@Component({
  selector: 're-registro',
  standalone: true,
  imports: [NgIf, ReactiveFormsModule, RouterLink, IonicModule, IconoComponent],
  styleUrls: ['./auth.scss'],
  template: `
    <ion-content>
      <main class="acceso">
        <div class="marca"><re-icono nombre="lingote" /> Rutas de El Oro</div>
        <h1 class="display display-l">Crea tu cuenta</h1>
        <p class="bajada">Con tu cuenta de visitante reservas cupos en salidas guiadas y armas tu ruta por la provincia.</p>

        <form class="vidrio tarjeta-organica" [formGroup]="form" (ngSubmit)="enviar()" novalidate>
          <p *ngIf="error" class="error-general" role="alert"><re-icono nombre="alerta" />{{ error }}</p>

          <div class="campo">
            <ion-input formControlName="nombre" label="Nombre y apellido" labelPlacement="floating" fill="outline" autocomplete="name"
              [class.ion-invalid]="mensaje('nombre')" [class.ion-touched]="mensaje('nombre')"></ion-input>
            <p *ngIf="mensaje('nombre') as m" class="campo__error" role="alert"><re-icono nombre="alerta" />{{ m }}</p>
          </div>

          <div class="campo">
            <ion-input formControlName="email" label="Correo" labelPlacement="floating" fill="outline" type="email" inputmode="email" autocomplete="email"
              [class.ion-invalid]="mensaje('email')" [class.ion-touched]="mensaje('email')"></ion-input>
            <p *ngIf="mensaje('email') as m" class="campo__error" role="alert"><re-icono nombre="alerta" />{{ m }}</p>
          </div>

          <div class="campo">
            <ion-input formControlName="password" label="Contraseña" labelPlacement="floating" fill="outline" type="password" autocomplete="new-password"
              [class.ion-invalid]="mensaje('password')" [class.ion-touched]="mensaje('password')"></ion-input>
            <p *ngIf="mensaje('password') as m; else ayudaClave" class="campo__error" role="alert"><re-icono nombre="alerta" />{{ m }}</p>
            <ng-template #ayudaClave><p class="campo__ayuda">Mínimo 8 caracteres.</p></ng-template>
          </div>

          <div class="campo">
            <ion-input formControlName="confirmacion" label="Repite la contraseña" labelPlacement="floating" fill="outline" type="password" autocomplete="new-password"
              [class.ion-invalid]="mensaje('confirmacion')" [class.ion-touched]="mensaje('confirmacion')"></ion-input>
            <p *ngIf="mensaje('confirmacion') as m" class="campo__error" role="alert"><re-icono nombre="alerta" />{{ m }}</p>
          </div>

          <ion-button type="submit" [disabled]="enviando">
            <ion-spinner *ngIf="enviando" name="crescent" slot="start"></ion-spinner>
            {{ enviando ? 'Creando cuenta…' : 'Crear cuenta' }}
          </ion-button>
        </form>

        <p class="alterno">¿Ya tienes cuenta? <a class="enlace" routerLink="/ingresar" [queryParams]="volver ? { volver } : {}">Ingresa</a></p>
      </main>
    </ion-content>
  `,
})
export class RegistroPage {
  @Input() volver?: string;

  private readonly fb = inject(FormBuilder);
  private readonly sesion = inject(SesionService);
  private readonly router = inject(Router);

  readonly form = this.fb.nonNullable.group(
    {
      nombre: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(80)]],
      email: ['', [Validators.required, Validators.email]],
      password: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(72)]],
      confirmacion: ['', [Validators.required]],
    },
    { validators: coinciden },
  );

  enviando = false;
  error: string | null = null;
  /** Errores por campo que devolvió la API (422 / 409 EMAIL_EN_USO). */
  private servidor: Partial<Record<Campo, string>> = {};

  constructor() {
    this.form.valueChanges.subscribe(() => (this.servidor = {}));
  }

  mensaje(campo: Campo): string | null {
    const c = this.form.controls[campo];
    if (this.servidor[campo]) return this.servidor[campo] ?? null;
    if (!c.touched) return null;
    if (c.hasError('required')) return 'Este campo es obligatorio.';
    if (campo === 'nombre' && c.hasError('minlength')) return 'Escribe al menos 2 caracteres.';
    if (campo === 'email' && c.hasError('email')) return 'Escribe un correo válido, por ejemplo nombre@correo.com';
    if (campo === 'password' && c.hasError('minlength')) return 'La contraseña necesita al menos 8 caracteres.';
    if (campo === 'password' && c.hasError('maxlength')) return 'La contraseña es demasiado larga (máximo 72).';
    if (campo === 'confirmacion' && this.form.hasError('noCoinciden')) return 'Las contraseñas no coinciden.';
    return null;
  }

  async enviar(): Promise<void> {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.enviando) return;
    this.enviando = true;
    this.error = null;
    try {
      const { nombre, email, password } = this.form.getRawValue();
      await this.sesion.registrarse(nombre, email, password);
      const destino = this.volver && this.volver.startsWith('/') && !this.volver.startsWith('//') ? this.volver : '/tabs/explorar';
      await this.router.navigateByUrl(destino, { replaceUrl: true });
    } catch (e) {
      if (e instanceof ErrorApp) {
        if (e.codigo === 'EMAIL_EN_USO') this.servidor = { email: e.message };
        else if (e.detalles.length) {
          for (const c of ['nombre', 'email', 'password'] as const) {
            const d = e.detalleDe(c);
            if (d) this.servidor[c] = d;
          }
        } else this.error = e.message;
      } else this.error = 'No pudimos crear la cuenta.';
    } finally {
      this.enviando = false;
    }
  }
}
