import { NgFor, NgIf } from '@angular/common';
import { Component, inject } from '@angular/core';
import { IonicModule, RefresherCustomEvent } from '@ionic/angular';
import { GestionService } from '../../core/api/gestion.service';
import { ErrorApp } from '../../core/errores';
import { Canton, CANTONES, Destino, EstadoDestino } from '../../core/modelos';
import { RedService } from '../../core/red.service';
import { HeaderCondensableDirective } from '../../compartido/header-condensable.directive';
import { IconoComponent } from '../../compartido/icono/icono.component';
import { DestinoTarjetaComponent } from '../../compartido/tarjeta/destino-tarjeta.component';
import { EstadoVacioComponent } from '../../compartido/vacio/estado-vacio.component';

@Component({
  selector: 're-revision',
  standalone: true,
  imports: [NgIf, NgFor, IonicModule, IconoComponent, DestinoTarjetaComponent, EstadoVacioComponent, HeaderCondensableDirective],
  template: `
    <ion-header class="header-vidrio ion-no-border">
      <ion-toolbar><ion-title><span class="titulo-header">Revisión</span></ion-title></ion-toolbar>
    </ion-header>

    <ion-content [fullscreen]="true" [scrollEvents]="true" reHeaderCondensable>
      <ion-refresher slot="fixed" (ionRefresh)="cargar($any($event))"><ion-refresher-content refreshingSpinner="crescent"></ion-refresher-content></ion-refresher>
      <main class="pagina pagina--tabs">
        <div class="barra-chips" role="group" aria-label="Filtrar por estado">
          <button
            *ngFor="let f of filtros"
            type="button"
            class="chip chip--pildora"
            [class.chip--activo]="estadoFiltro === f.valor"
            [attr.aria-pressed]="estadoFiltro === f.valor"
            (click)="cambiarEstado(f.valor)"
          >{{ f.texto }}</button>
        </div>

        <ion-select
          class="selector-canton"
          label="Cantón"
          labelPlacement="stacked"
          interface="action-sheet"
          cancelText="Cerrar"
          [value]="canton ?? ''"
          (ionChange)="cambiarCanton($any($event).detail.value)"
        >
          <ion-select-option value="">Todos los cantones</ion-select-option>
          <ion-select-option *ngFor="let c of cantones" [value]="c">{{ c }}</ion-select-option>
        </ion-select>

        <p *ngIf="estado === 'listo'" class="resumen" aria-live="polite">{{ total === 1 ? '1 destino' : total + ' destinos' }}</p>

        <ion-skeleton-text *ngIf="estado === 'cargando'" [animated]="true" class="sk"></ion-skeleton-text>

        <div *ngIf="estado === 'error'" class="vidrio tarjeta-organica">
          <re-estado-vacio [variante]="red.enLinea() ? 'vacio' : 'sin-red'" titulo="No pudimos cargar la bandeja" [texto]="error">
            <ion-button (click)="cargar()">Reintentar</ion-button>
          </re-estado-vacio>
        </div>

        <ng-container *ngIf="estado === 'listo'">
          <div *ngIf="destinos.length; else vacio" class="lista">
            <re-destino-tarjeta *ngFor="let d of destinos" [destino]="d" [enlace]="['/admin/destino', d.id]" [mostrarEstado]="true" />
          </div>
          <ng-template #vacio>
            <div class="vidrio tarjeta-organica">
              <re-estado-vacio
                [titulo]="estadoFiltro === 'EN_REVISION' ? 'Bandeja al día' : 'Sin destinos en este filtro'"
                [texto]="estadoFiltro === 'EN_REVISION' ? 'No hay destinos esperando revisión. Buen trabajo.' : 'Prueba con otro estado o cantón.'"
              />
            </div>
          </ng-template>
        </ng-container>
      </main>
    </ion-content>
  `,
  styles: [
    `
      .selector-canton {
        --padding-start: 1rem; --padding-end: 1rem;
        background: var(--re-sobre-vidrio); border: 1px solid var(--ion-border-color);
        border-radius: 18px 18px 18px 6px; min-height: 56px; font-weight: 600; margin-bottom: 0.5rem;
      }
      .resumen { margin: 0.5rem 0.2rem 0.9rem; color: var(--re-texto-suave); font-size: 0.88rem; }
      .sk { height: 300px; border-radius: 26px; --background: rgba(var(--re-cyan-rgb), 0.12); }
    `,
  ],
})
export class RevisionPage {
  private readonly gestion = inject(GestionService);
  readonly red = inject(RedService);
  readonly cantones = CANTONES;

  readonly filtros: { valor: EstadoDestino | null; texto: string }[] = [
    { valor: 'EN_REVISION', texto: 'Por revisar' },
    { valor: 'PUBLICADO', texto: 'Publicados' },
    { valor: 'BORRADOR', texto: 'Borradores' },
    { valor: 'ARCHIVADO', texto: 'Archivados' },
    { valor: null, texto: 'Todos' },
  ];

  estadoFiltro: EstadoDestino | null = 'EN_REVISION';
  canton: Canton | null = null;
  destinos: Destino[] = [];
  total = 0;
  estado: 'cargando' | 'listo' | 'error' = 'cargando';
  error = '';
  private version = 0;

  ionViewWillEnter(): void {
    void this.cargar();
  }

  cambiarEstado(e: EstadoDestino | null): void {
    this.estadoFiltro = e;
    void this.cargar();
  }

  cambiarCanton(c: Canton | ''): void {
    this.canton = c || null;
    void this.cargar();
  }

  async cargar(evento?: RefresherCustomEvent): Promise<void> {
    const v = ++this.version; // descarta respuestas de filtros anteriores
    if (!evento) this.estado = 'cargando';
    try {
      const p = await this.gestion.destinosAdmin(this.estadoFiltro, this.canton);
      if (v !== this.version) return;
      this.destinos = p.items;
      this.total = p.total;
      this.estado = 'listo';
    } catch (e) {
      if (v !== this.version) return;
      this.error = e instanceof ErrorApp ? e.message : 'Error inesperado.';
      this.estado = 'error';
    } finally {
      void evento?.target.complete();
    }
  }
}
