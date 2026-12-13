import { NgFor, NgIf } from '@angular/common';
import { Component, inject, Input, OnInit } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { IonicModule, RefresherCustomEvent } from '@ionic/angular';
import { CatalogoService } from '../../core/api/catalogo.service';
import { GestionService } from '../../core/api/gestion.service';
import { ErrorApp } from '../../core/errores';
import { ReservaDeSalida, Salida } from '../../core/modelos';
import { RedService } from '../../core/red.service';
import { AvisosService } from '../../compartido/avisos.service';
import { EstadoInsigniaComponent } from '../../compartido/estado/estado-insignia.component';
import { aValorLocal, deValorLocal } from '../../compartido/fechas-locales';
import { cupos, FechaPipe } from '../../compartido/formato';
import { IconoComponent } from '../../compartido/icono/icono.component';
import { EstadoVacioComponent } from '../../compartido/vacio/estado-vacio.component';

function fechas(g: AbstractControl): ValidationErrors | null {
  const i = deValorLocal(g.get('fechaInicio')?.value as string);
  const c = deValorLocal(g.get('cierreReservas')?.value as string);
  return i && c && c >= i ? { cierreTarde: true } : null;
}

@Component({
  selector: 're-salida-operador',
  standalone: true,
  imports: [NgIf, NgFor, ReactiveFormsModule, RouterLink, IonicModule, IconoComponent, EstadoInsigniaComponent, EstadoVacioComponent, FechaPipe],
  template: `
    <ion-header class="header-vidrio condensado ion-no-border">
      <ion-toolbar>
        <ion-buttons slot="start"><ion-back-button defaultHref="/tabs/panel" text="" icon="arrow-back-outline" aria-label="Volver"></ion-back-button></ion-buttons>
        <ion-title><span class="titulo-header">Salida</span></ion-title>
      </ion-toolbar>
    </ion-header>

    <ion-content [fullscreen]="true">
      <ion-refresher slot="fixed" (ionRefresh)="cargar($any($event))"><ion-refresher-content refreshingSpinner="crescent"></ion-refresher-content></ion-refresher>
      <main class="pagina">
        <ion-skeleton-text *ngIf="estado === 'cargando'" [animated]="true" class="sk"></ion-skeleton-text>
        <div *ngIf="estado === 'error'" class="vidrio tarjeta-organica">
          <re-estado-vacio [variante]="red.enLinea() ? 'vacio' : 'sin-red'" titulo="No pudimos abrir la salida" [texto]="error">
            <ion-button (click)="cargar()">Reintentar</ion-button>
          </re-estado-vacio>
        </div>

        <ng-container *ngIf="estado === 'listo' && salida as s">
          <section class="vidrio tarjeta-organica bloque-vidrio">
            <p class="eyebrow">{{ destinoNombre }}</p>
            <h1 class="display display-m">{{ s.fechaInicio | fecha: 'larga' }} · {{ s.fechaInicio | fecha: 'hora' }}</h1>
            <div class="fila-datos">
              <re-estado [estado]="s.estado" />
              <span class="dato-linea"><re-icono nombre="grupo" />{{ cupos(reservados) }} de {{ s.capacidad }}</span>
              <span class="dato-linea"><re-icono nombre="pendiente" />Cierre {{ s.cierreReservas | fecha: 'cortaHora' }}</span>
            </div>
            <div class="barra" role="img" [attr.aria-label]="'Ocupación ' + ocupacion + ' por ciento'"><span [style.width.%]="ocupacion"></span></div>
          </section>

          <!-- Reservas y asistencia -->
          <section class="seccion">
            <div class="seccion__titulo"><h2 class="display">Reservas</h2><span class="texto-suave">{{ reservas.length }}</span></div>
            <div *ngIf="!iniciada && hayConfirmadas" class="mensaje mensaje--info" role="status">
              <re-icono nombre="calendario" />
              <div>La asistencia se registra desde el inicio<p>Disponible a partir del {{ s.fechaInicio | fecha: 'cortaHora' }}.</p></div>
            </div>
            <p *ngIf="!reservas.length" class="texto-suave vacio-corto">Aún nadie reserva esta salida.</p>
            <div class="lista">
              <article *ngFor="let r of reservas; trackBy: porId" class="reserva vidrio--ligero">
                <div class="avatar" aria-hidden="true">{{ r.visitante.nombre.charAt(0) }}</div>
                <div class="reserva__datos">
                  <strong>{{ r.visitante.nombre }}</strong>
                  <span class="texto-suave">{{ cupos(r.cupos) }} · reservó {{ r.createdAt | fecha: 'corta' }}</span>
                </div>
                <div class="reserva__accion">
                  <ion-button
                    *ngIf="r.estado === 'CONFIRMADA' && iniciada; else insignia"
                    size="small"
                    (click)="marcar(r)"
                    [disabled]="marcando === r.id"
                  >
                    <ion-spinner *ngIf="marcando === r.id" name="crescent" slot="start"></ion-spinner>
                    Registrar asistencia
                  </ion-button>
                  <ng-template #insignia><re-estado [estado]="r.estado" /></ng-template>
                </div>
              </article>
            </div>
          </section>

          <!-- Edición -->
          <section *ngIf="s.estado === 'PROGRAMADA'" class="seccion">
            <div class="seccion__titulo"><h2 class="display">Ajustes</h2></div>
            <div *ngIf="conReservasActivas" class="mensaje mensaje--aviso" role="status">
              <re-icono nombre="alerta" />
              <div>Con reservas activas no se cambian fecha ni capacidad<p>Así nadie pierde un cupo que ya tiene confirmado.</p></div>
            </div>
            <form *ngIf="!conReservasActivas && !iniciada" class="vidrio tarjeta-organica bloque-vidrio" [formGroup]="form" (ngSubmit)="guardar()" novalidate>
              <div class="campo">
                <ion-input formControlName="fechaInicio" label="Inicio" labelPlacement="stacked" fill="outline" type="datetime-local"></ion-input>
              </div>
              <div class="campo">
                <ion-input formControlName="cierreReservas" label="Cierre de reservas" labelPlacement="stacked" fill="outline" type="datetime-local"
                  [class.ion-invalid]="form.hasError('cierreTarde')" [class.ion-touched]="form.hasError('cierreTarde')"></ion-input>
                <p *ngIf="form.hasError('cierreTarde')" class="campo__error" role="alert"><re-icono nombre="alerta" />El cierre debe ser antes del inicio.</p>
              </div>
              <div class="campo">
                <ion-input formControlName="capacidad" label="Capacidad" labelPlacement="floating" fill="outline" type="number" inputmode="numeric" min="1" max="200"></ion-input>
              </div>
              <p *ngIf="errorForm" class="mensaje mensaje--error" role="alert"><re-icono nombre="alerta" />{{ errorForm }}</p>
              <ion-button type="submit" [disabled]="guardando || form.invalid || form.pristine">
                {{ guardando ? 'Guardando…' : 'Guardar cambios' }}
              </ion-button>
            </form>
            <ion-button *ngIf="!conReservasActivas && !iniciada" fill="outline" color="danger" class="cancelar" (click)="cancelarSalida()">
              Cancelar salida
            </ion-button>
          </section>
        </ng-container>
      </main>
    </ion-content>
  `,
  styles: [
    `
      .sk { height: 260px; border-radius: 26px; --background: rgba(var(--re-cyan-rgb), 0.12); }
      h1 { margin: 0.3rem 0 0.7rem; }
      .fila-datos { display: flex; flex-wrap: wrap; gap: 0.6rem 1rem; align-items: center; }
      .barra { height: 10px; margin-top: 1rem; border-radius: 999px; background: var(--re-sobre-vidrio); overflow: hidden; }
      .barra span { display: block; height: 100%; border-radius: inherit; background: linear-gradient(90deg, var(--re-mint), var(--re-cyan)); }
      .reserva { display: flex; align-items: center; gap: 0.8rem; padding: 0.75rem 0.9rem; border-radius: 20px 20px 20px 8px; }
      .avatar {
        flex: none; width: 42px; height: 42px; display: grid; place-items: center;
        border-radius: 44% 56% 50% 50% / 50% 44% 56% 50%;
        background: linear-gradient(140deg, var(--re-cyan), var(--re-blue)); color: #fff; font: 800 1.05rem/1 var(--re-fuente-display);
      }
      .reserva__datos { display: grid; gap: 0.15rem; flex: 1; min-width: 0; font-size: 0.85rem; }
      .reserva__datos strong { font-size: 0.98rem; }
      .reserva__accion ion-button { margin: 0; }
      .vacio-corto { margin: 0 0.25rem; }
      .cancelar { margin-top: 1rem; }
    `,
  ],
})
export class SalidaPage implements OnInit {
  @Input({ required: true }) id!: string;

  private readonly gestion = inject(GestionService);
  private readonly catalogo = inject(CatalogoService);
  private readonly avisos = inject(AvisosService);
  private readonly fb = inject(FormBuilder);
  readonly red = inject(RedService);
  readonly cupos = cupos;

  readonly form = this.fb.nonNullable.group(
    {
      fechaInicio: ['', Validators.required],
      cierreReservas: ['', Validators.required],
      capacidad: [1, [Validators.required, Validators.min(1), Validators.max(200)]],
    },
    { validators: fechas },
  );

  salida: Salida | null = null;
  destinoNombre = '';
  reservas: ReservaDeSalida[] = [];
  estado: 'cargando' | 'listo' | 'error' = 'cargando';
  error = '';
  errorForm: string | null = null;
  marcando: string | null = null;
  guardando = false;

  get reservados(): number {
    return this.salida ? this.salida.capacidad - this.salida.cuposDisponibles : 0;
  }
  get ocupacion(): number {
    return this.salida?.capacidad ? Math.round((this.reservados / this.salida.capacidad) * 100) : 0;
  }
  get iniciada(): boolean {
    return !!this.salida && new Date(this.salida.fechaInicio).getTime() <= Date.now();
  }
  get hayConfirmadas(): boolean {
    return this.reservas.some((r) => r.estado === 'CONFIRMADA');
  }
  get conReservasActivas(): boolean {
    return this.reservas.some((r) => r.estado !== 'CANCELADA');
  }

  ngOnInit(): void {
    void this.cargar();
  }

  async cargar(evento?: RefresherCustomEvent): Promise<void> {
    try {
      const [s, r] = await Promise.all([this.gestion.salida(this.id), this.gestion.reservasDeSalida(this.id)]);
      this.salida = s;
      this.reservas = r;
      this.form.reset({ fechaInicio: aValorLocal(s.fechaInicio), cierreReservas: aValorLocal(s.cierreReservas), capacidad: s.capacidad });
      if (!this.destinoNombre) {
        this.destinoNombre = await this.catalogo.detalle(s.destinoId).then((d) => d.nombre, () => 'Destino');
      }
      this.estado = 'listo';
    } catch (e) {
      this.error = e instanceof ErrorApp ? e.message : 'Error inesperado.';
      this.estado = 'error';
    } finally {
      void evento?.target.complete();
    }
  }

  async marcar(r: ReservaDeSalida): Promise<void> {
    this.marcando = r.id;
    try {
      const act = await this.gestion.marcarAsistencia(r.id);
      this.reservas = this.reservas.map((x) => (x.id === r.id ? { ...x, estado: act.estado } : x));
      await this.avisos.mostrar(`Asistencia de ${r.visitante.nombre} registrada.`, 'exito');
    } catch (e) {
      await this.avisos.mostrar(e instanceof ErrorApp ? e.message : 'No pudimos registrar la asistencia.', 'error');
      await this.cargar();
    } finally {
      this.marcando = null;
    }
  }

  async guardar(): Promise<void> {
    if (this.form.invalid || !this.salida) return;
    const v = this.form.getRawValue();
    const inicio = deValorLocal(v.fechaInicio);
    const cierre = deValorLocal(v.cierreReservas);
    if (!inicio || !cierre) return;
    this.guardando = true;
    this.errorForm = null;
    try {
      this.salida = await this.gestion.actualizarSalida(this.salida.id, {
        fechaInicio: inicio.toISOString(),
        cierreReservas: cierre.toISOString(),
        capacidad: Number(v.capacidad),
      });
      this.form.markAsPristine();
      await this.avisos.mostrar('Salida actualizada.', 'exito');
    } catch (e) {
      this.errorForm = e instanceof ErrorApp ? (e.detalles[0]?.mensaje ?? e.message) : 'No pudimos guardar.';
      if (e instanceof ErrorApp && e.codigo === 'SALIDA_CON_RESERVAS') await this.cargar();
    } finally {
      this.guardando = false;
    }
  }

  async cancelarSalida(): Promise<void> {
    if (!this.salida) return;
    const ok = await this.avisos.confirmar({
      titulo: '¿Cancelar esta salida?',
      mensaje: 'Dejará de aparecer para reservar. No se puede deshacer.',
      aceptar: 'Sí, cancelar',
      peligro: true,
    });
    if (!ok) return;
    try {
      this.salida = await this.gestion.cancelarSalida(this.salida.id);
      await this.avisos.mostrar('Salida cancelada.', 'exito');
    } catch (e) {
      await this.avisos.mostrar(e instanceof ErrorApp ? e.message : 'No pudimos cancelarla.', 'error');
      await this.cargar();
    }
  }

  porId(_: number, r: ReservaDeSalida): string {
    return r.id;
  }
}
