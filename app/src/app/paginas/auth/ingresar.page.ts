import { NgFor, NgIf } from '@angular/common';
import { Component, inject, Input } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { ErrorApp } from '../../core/errores';
import { SesionService } from '../../core/sesion.service';
import { IconoComponent } from '../../compartido/icono/icono.component';

@Component({
  selector: 're-ingresar',
  standalone: true,
  imports: [NgIf, NgFor, ReactiveFormsModule, RouterLink, IonicModule, IconoComponent],
  styleUrls: ['./auth.scss'],
  template: `
    <ion-content>
      <main class="acceso">
        <div class="marca"><re-icono nombre="lingote" /> Rutas de El Oro</div>
        <h1 class="display display-l">Retoma tu ruta</h1>
        <p class="bajada">Ingresa para reservar salidas, ver tus reservas o administrar tus destinos.</p>

        <form class="vidrio tarjeta-organica" [formGroup]="form" (ngSubmit)="enviar()" novalidate>
          <p *ngIf="motivo === 'expirada' && !error" class="error-general info-general" role="status">
            <re-icono nombre="pendiente" />Tu sesión terminó. Vuelve a ingresar para continuar.
          </p>
          <p *ngIf="error" class="error-general" role="alert"><re-icono nombre="alerta" />{{ error }}</p>

          <div class="campo">
            <ion-input
              formControlName="email"
              label="Correo"
              labelPlacement="floating"
              fill="outline"
              type="email"
              inputmode="email"
              autocomplete="email"
              [class.ion-invalid]="invalido('email')"
              [class.ion-touched]="invalido('email')"
            ></ion-input>
            <p *ngIf="invalido('email')" class="campo__error" role="alert"><re-icono nombre="alerta" />Escribe un correo válido, por ejemplo nombre&#64;correo.com</p>
          </div>

          <div class="campo">
            <ion-input
              formControlName="password"
              label="Contraseña"
              labelPlacement="floating"
              fill="outline"
              [type]="verClave ? 'text' : 'password'"
              autocomplete="current-password"
              [class.ion-invalid]="invalido('password')"
              [class.ion-touched]="invalido('password')"
            >
              <ion-button slot="end" fill="clear" class="ver-clave" (click)="verClave = !verClave" [attr.aria-pressed]="verClave">
                {{ verClave ? 'Ocultar' : 'Mostrar' }}
              </ion-button>
            </ion-input>
            <p *ngIf="invalido('password')" class="campo__error" role="alert"><re-icono nombre="alerta" />Escribe tu contraseña.</p>
          </div>

          <ion-button type="submit" [disabled]="enviando">
            <ion-spinner *ngIf="enviando" name="crescent" slot="start"></ion-spinner>
            {{ enviando ? 'Ingresando…' : 'Ingresar' }}
          </ion-button>
        </form>

        <p class="alterno">¿Primera vez? <a class="enlace" routerLink="/registro" [queryParams]="volver ? { volver } : {}">Crea tu cuenta de visitante</a></p>
        <p class="alterno"><a class="enlace" routerLink="/tabs/explorar">Seguir explorando sin cuenta</a></p>

        <details class="cuentas vidrio--ligero">
          <summary>Cuentas de prueba (semilla)</summary>
          <ul>
            <li *ngFor="let c of cuentas">
              <button type="button" (click)="usar(c.email)">{{ c.email }}<small>{{ c.rol }}</small></button>
            </li>
          </ul>
          <p>La contraseña está en el README del proyecto.</p>
        </details>
      </main>
    </ion-content>
  `,
})
export class IngresarPage {
  @Input() volver?: string;
  @Input() motivo?: string;

  private readonly fb = inject(FormBuilder);
  private readonly sesion = inject(SesionService);
  private readonly router = inject(Router);

  readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required]],
  });

  readonly cuentas = [
    { email: 'visitante1@rutas.ec', rol: 'Visitante · Daniela' },
    { email: 'visitante2@rutas.ec', rol: 'Visitante · Jorge' },
    { email: 'operador.a@rutas.ec', rol: 'Operador · Manglares y Costa Tours' },
    { email: 'operador.b@rutas.ec', rol: 'Operador · Ruta del Oro Expediciones' },
    { email: 'admin@rutas.ec', rol: 'Administración' },
  ] as const;

  verClave = false;
  enviando = false;
  error: string | null = null;

  invalido(campo: 'email' | 'password'): boolean {
    const c = this.form.controls[campo];
    return c.invalid && c.touched;
  }

  usar(email: string): void {
    this.form.controls.email.setValue(email);
    this.form.controls.password.setValue('');
  }

  async enviar(): Promise<void> {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.enviando) return;
    this.enviando = true;
    this.error = null;
    try {
      const { email, password } = this.form.getRawValue();
      const u = await this.sesion.ingresar(email, password);
      const destino = this.volver && this.volver.startsWith('/') && !this.volver.startsWith('//') ? this.volver : this.sesion.inicio(u.rol);
      await this.router.navigateByUrl(destino, { replaceUrl: true });
    } catch (e) {
      this.error = e instanceof ErrorApp ? e.message : 'No pudimos iniciar sesión.';
    } finally {
      this.enviando = false;
    }
  }
}
