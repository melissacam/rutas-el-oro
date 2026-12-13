import { NgFor, NgIf } from '@angular/common';
import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonicModule, RefresherCustomEvent } from '@ionic/angular';
import { GestionService } from '../../core/api/gestion.service';
import { ErrorApp } from '../../core/errores';
import { Destino, EstadoDestino, Salida } from '../../core/modelos';
import { RedService } from '../../core/red.service';
import { cupos, FechaPipe } from '../../compartido/formato';
import { HeaderCondensableDirective } from '../../compartido/header-condensable.directive';
import { IconoComponent } from '../../compartido/icono/icono.component';
import { DestinoTarjetaComponent } from '../../compartido/tarjeta/destino-tarjeta.component';
import { EstadoVacioComponent } from '../../compartido/vacio/estado-vacio.component';

type Filtro = EstadoDestino | 'TODOS';

const SEIS_HORAS = 6 * 3600_000;

@Component({
  selector: 're-panel-operador',
  standalone: true,
  imports: [NgIf, NgFor, RouterLink, IonicModule, IconoComponent, DestinoTarjetaComponent, EstadoVacioComponent, HeaderCondensableDirective, FechaPipe],
  template: `
    <ion-header class="header-vidrio ion-no-border">
      <ion-toolbar>
        <ion-title><span class="titulo-header">Mis destinos</span></ion-title>
        <ion-buttons slot="end">
          <ion-button class="boton-vidrio nuevo" routerLink="/operador/destino/nuevo"><re-icono nombre="hoja" slot="start" />Nuevo</ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>

    <ion-content [fullscreen]="true" [scrollEvents]="true" reHeaderCondensable>
      <ion-refresher slot="fixed" (ionRefresh)="cargar($any($event))">
        <ion-refresher-content refreshingSpinner="crescent"></ion-refresher-content>
      </ion-refresher>

      <main class="pagina pagina--tabs">
        <div *ngIf="estado === 'error'" class="vidrio tarjeta-organica">
          <re-estado-vacio [variante]="red.enLinea() ? 'vacio' : 'sin-red'" titulo="No pudimos cargar tu panel" [texto]="error">
            <ion-button (click)="cargar()">Reintentar</ion-button>
          </re-estado-vacio>
        </div>

        <ion-skeleton-text *ngIf="estado === 'cargando'" [animated]="true" class="sk"></ion-skeleton-text>

        <ng-container *ngIf="estado === 'listo'">
          <!-- Salidas que requieren atención -->
          <section *ngIf="enCurso.length" class="seccion primera">
            <div class="seccion__titulo"><h2 class="display">Registrar asistencia</h2></div>
            <div class="lista">
              <a *ngFor="let s of enCurso" class="salida vidrio--ligero presionable" [routerLink]="['/operador/salida', s.id]">
                <re-icono nombre="grupo" class="icono-salida ambar" />
                <div>
                  <strong>{{ nombreDe(s.destinoId) }}</strong>
                  <span>Empezó {{ s.fechaInicio | fecha: 'cortaHora' }} · {{ cupos(s.capacidad - s.cuposDisponibles) }} reservados</span>
                </div>
              </a>
            </div>
          </section>

          <section class="seccion" [class.primera]="!enCurso.length">
            <div class="seccion__titulo"><h2 class="display">Próximas salidas</h2></div>
            <p *ngIf="!proximas.length" class="texto-suave vacio-corto">No tienes salidas programadas. Abre un destino para programar una.</p>
            <div class="lista">
              <a *ngFor="let s of proximas" class="salida vidrio--ligero presionable" [routerLink]="['/operador/salida', s.id]">
                <re-icono nombre="calendario" class="icono-salida" />
                <div>
                  <strong>{{ nombreDe(s.destinoId) }}</strong>
                  <span>{{ s.fechaInicio | fecha: 'cortaHora' }} · {{ cupos(s.cuposDisponibles) }} libres de {{ s.capacidad }}</span>
                </div>
              </a>
            </div>
          </section>

          <section class="seccion">
            <div class="seccion__titulo"><h2 class="display">Destinos</h2></div>
            <div class="barra-chips" role="group" aria-label="Filtrar por estado">
              <button
                *ngFor="let f of filtros"
                type="button"
                class="chip chip--pildora"
                [class.chip--activo]="filtro === f.valor"
                [attr.aria-pressed]="filtro === f.valor"
                (click)="filtro = f.valor"
              >
                {{ f.texto }} <span class="cifra conteo">{{ conteo(f.valor) }}</span>
              </button>
            </div>

            <div *ngIf="filtrados.length; else vacio" class="lista">
              <re-destino-tarjeta *ngFor="let d of filtrados" [destino]="d" [enlace]="['/operador/destino', d.id]" [mostrarEstado]="true" />
            </div>
            <ng-template #vacio>
              <div class="vidrio tarjeta-organica">
                <re-estado-vacio
                  [titulo]="destinos.length ? 'Ningún destino en este estado' : 'Todavía no registras destinos'"
                  [texto]="destinos.length ? 'Prueba con otro filtro.' : 'Crea tu primer destino: queda en borrador hasta que lo envíes a revisión.'"
                >
                  <ion-button *ngIf="!destinos.length" routerLink="/operador/destino/nuevo">Crear destino</ion-button>
                </re-estado-vacio>
              </div>
            </ng-template>
          </section>
        </ng-container>
      </main>
    </ion-content>
  `,
  styles: [
    `
      .nuevo { margin-right: 8px; min-height: 40px; }
      .sk { height: 220px; border-radius: 26px; --background: rgba(var(--re-cyan-rgb), 0.12); }
      .primera { margin-top: 0.5rem; }
      .salida { display: flex; align-items: center; gap: 0.8rem; padding: 0.8rem 0.95rem; border-radius: 20px 20px 20px 8px; color: inherit; text-decoration: none; }
      .salida div { display: grid; gap: 0.15rem; min-width: 0; }
      .salida strong { font: 700 1rem/1.2 var(--re-fuente-display); }
      .salida span { color: var(--re-texto-suave); font-size: 0.85rem; }
      .icono-salida { font-size: 1.6rem; color: var(--re-texto-cyan); flex: none; }
      .icono-salida.ambar { color: var(--re-texto-amber); }
      .conteo { opacity: 0.75; font-size: 0.8rem; }
      .vacio-corto { margin: 0 0.25rem; }
    `,
  ],
})
export class PanelPage {
  private readonly gestion = inject(GestionService);
  readonly red = inject(RedService);
  readonly cupos = cupos;

  readonly filtros: { valor: Filtro; texto: string }[] = [
    { valor: 'TODOS', texto: 'Todos' },
    { valor: 'BORRADOR', texto: 'Borrador' },
    { valor: 'EN_REVISION', texto: 'En revisión' },
    { valor: 'PUBLICADO', texto: 'Publicados' },
    { valor: 'ARCHIVADO', texto: 'Archivados' },
  ];

  filtro: Filtro = 'TODOS';
  destinos: Destino[] = [];
  salidas: Salida[] = [];
  estado: 'cargando' | 'listo' | 'error' = 'cargando';
  error = '';

  ionViewWillEnter(): void {
    void this.cargar();
  }

  get filtrados(): Destino[] {
    return this.filtro === 'TODOS' ? this.destinos : this.destinos.filter((d) => d.estado === this.filtro);
  }

  /** Salidas programadas que ya empezaron (o están por empezar) y tienen reservas: toca marcar asistencia. */
  get enCurso(): Salida[] {
    const ahora = Date.now();
    return this.salidas.filter((s) => {
      const inicio = new Date(s.fechaInicio).getTime();
      return s.estado === 'PROGRAMADA' && inicio <= ahora + SEIS_HORAS && inicio > ahora - 7 * 24 * 3600_000 && s.cuposDisponibles < s.capacidad;
    });
  }

  get proximas(): Salida[] {
    const ahora = Date.now() + SEIS_HORAS;
    return this.salidas
      .filter((s) => s.estado === 'PROGRAMADA' && new Date(s.fechaInicio).getTime() > ahora)
      .sort((a, b) => a.fechaInicio.localeCompare(b.fechaInicio))
      .slice(0, 6);
  }

  conteo(f: Filtro): number {
    return f === 'TODOS' ? this.destinos.length : this.destinos.filter((d) => d.estado === f).length;
  }

  nombreDe(destinoId: string): string {
    return this.destinos.find((d) => d.id === destinoId)?.nombre ?? 'Destino';
  }

  async cargar(evento?: RefresherCustomEvent): Promise<void> {
    if (!this.destinos.length) this.estado = 'cargando';
    try {
      const [p, s] = await Promise.all([this.gestion.misDestinos(null), this.gestion.misSalidas()]);
      this.destinos = p.items;
      this.salidas = s;
      this.estado = 'listo';
    } catch (e) {
      this.error = e instanceof ErrorApp ? e.message : 'Error inesperado.';
      this.estado = 'error';
    } finally {
      void evento?.target.complete();
    }
  }
}
