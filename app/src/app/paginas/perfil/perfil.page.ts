import { NgIf } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { Rol } from '../../core/modelos';
import { ColaResenasService } from '../../core/cola-resenas.service';
import { SesionService } from '../../core/sesion.service';
import { TemaService } from '../../core/tema.service';
import { AvisosService } from '../../compartido/avisos.service';
import { IconoComponent } from '../../compartido/icono/icono.component';
import { EstadoVacioComponent } from '../../compartido/vacio/estado-vacio.component';

const ROLES: Record<Rol, string> = { VISITANTE: 'Visitante', OPERADOR: 'Operador turístico', ADMIN: 'Administración' };

@Component({
  selector: 're-perfil',
  standalone: true,
  imports: [NgIf, RouterLink, IonicModule, IconoComponent, EstadoVacioComponent],
  template: `
    <ion-header class="header-vidrio ion-no-border">
      <ion-toolbar><ion-title><span class="titulo-header">{{ sesion.autenticado() ? 'Perfil' : 'Tu cuenta' }}</span></ion-title></ion-toolbar>
    </ion-header>

    <ion-content [fullscreen]="true">
      <main class="pagina pagina--tabs">
        <ng-container *ngIf="sesion.usuario() as u; else invitado">
          <section class="vidrio tarjeta-organica tarjeta-perfil">
            <div class="avatar" aria-hidden="true">{{ iniciales() }}</div>
            <div>
              <h1 class="display">{{ u.nombre }}</h1>
              <p class="texto-suave">{{ u.email }}</p>
              <span class="chip chip--gota rol"><re-icono [nombre]="u.rol === 'VISITANTE' ? 'brujula' : u.rol === 'OPERADOR' ? 'hoja' : 'corregir'" />{{ rol() }}</span>
            </div>
          </section>
        </ng-container>

        <ng-template #invitado>
          <div class="vidrio tarjeta-organica">
            <re-estado-vacio titulo="Todavía no has ingresado" texto="Crea tu cuenta de visitante para reservar cupos y armar tu ruta por El Oro.">
              <div class="acciones-invitado">
                <ion-button routerLink="/ingresar">Ingresar</ion-button>
                <ion-button class="boton-vidrio" routerLink="/registro">Crear cuenta</ion-button>
              </div>
            </re-estado-vacio>
          </div>
        </ng-template>

        <section class="seccion vidrio--ligero tarjeta-organica bloque-vidrio">
          <ion-toggle [checked]="tema.tema() === 'claro'" (ionChange)="cambiarTema($any($event).detail.checked)" justify="space-between">
            Tema claro
          </ion-toggle>
          <p class="texto-suave nota">El tema oscuro hace brillar el vidrio y ahorra batería en pantallas OLED.</p>
        </section>

        <ion-button *ngIf="sesion.autenticado()" expand="block" fill="outline" color="danger" class="salir" (click)="salir()">
          Cerrar sesión
        </ion-button>
        <p *ngIf="sesion.autenticado()" class="texto-suave nota centrada">
          Tus datos guardados en este teléfono quedan en tu espacio y nadie más los ve al ingresar con otra cuenta.
        </p>
      </main>
    </ion-content>
  `,
  styles: [
    `
      .tarjeta-perfil { display: flex; gap: 1rem; align-items: center; padding: 1.2rem 1.15rem; }
      .avatar {
        flex: none; width: 72px; height: 72px; display: grid; place-items: center;
        border-radius: 42% 58% 52% 48% / 48% 42% 58% 52%;
        background: linear-gradient(140deg, var(--re-mint), var(--re-cyan) 55%, var(--re-blue));
        color: #0b1430; font: 800 1.6rem/1 var(--re-fuente-display);
      }
      h1 { margin: 0; font-size: 1.4rem; }
      p { margin: 0.2rem 0 0.5rem; }
      .rol { cursor: default; }
      .nota { font-size: 0.85rem; margin: 0.5rem 0 0; line-height: 1.45; }
      .centrada { text-align: center; padding: 0 1rem; }
      .salir { margin-top: 1.5rem; }
      .acciones-invitado { display: flex; gap: 0.5rem; flex-wrap: wrap; justify-content: center; }
      ion-toggle { width: 100%; font-weight: 700; --track-background: rgba(var(--re-blue-rgb), 0.35); --track-background-checked: var(--re-cyan); }
    `,
  ],
})
export class PerfilPage {
  readonly sesion = inject(SesionService);
  readonly tema = inject(TemaService);
  private readonly avisos = inject(AvisosService);
  private readonly cola = inject(ColaResenasService);

  readonly rol = computed(() => {
    const r = this.sesion.rol();
    return r ? ROLES[r] : '';
  });
  readonly iniciales = computed(() =>
    (this.sesion.usuario()?.nombre ?? '')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? '')
      .join(''),
  );

  cambiarTema(claro: boolean): void {
    void this.tema.cambiar(claro ? 'claro' : 'oscuro');
  }

  async salir(): Promise<void> {
    const pendientes = this.cola.pendientes();
    const mensaje = pendientes
      ? `Tienes ${pendientes === 1 ? '1 reseña' : pendientes + ' reseñas'} sin enviar. Quedan guardadas en este teléfono y se enviarán cuando vuelvas a ingresar con esta cuenta.`
      : 'Podrás volver a ingresar cuando quieras.';
    const ok = await this.avisos.confirmar({ titulo: '¿Cerrar sesión?', mensaje, aceptar: 'Cerrar sesión' });
    if (ok) await this.sesion.salir('/tabs/explorar');
  }
}
