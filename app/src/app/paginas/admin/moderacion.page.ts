import { NgFor, NgIf } from '@angular/common';
import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { InfiniteScrollCustomEvent, IonicModule, RefresherCustomEvent } from '@ionic/angular';
import { GestionService } from '../../core/api/gestion.service';
import { ErrorApp } from '../../core/errores';
import { Resena } from '../../core/modelos';
import { RedService } from '../../core/red.service';
import { AvisosService } from '../../compartido/avisos.service';
import { CalificacionComponent } from '../../compartido/calificacion/calificacion.component';
import { EstadoInsigniaComponent } from '../../compartido/estado/estado-insignia.component';
import { FechaPipe } from '../../compartido/formato';
import { HeaderCondensableDirective } from '../../compartido/header-condensable.directive';
import { IconoComponent } from '../../compartido/icono/icono.component';
import { EstadoVacioComponent } from '../../compartido/vacio/estado-vacio.component';

type Filtro = 'visibles' | 'ocultas' | 'todas';
const POR_PAGINA = 10;

/** Moderación de reseñas (ADMIN): ocultar exige motivo; el autor lo ve junto a su reseña. */
@Component({
  selector: 're-moderacion',
  standalone: true,
  imports: [NgIf, NgFor, RouterLink, IonicModule, IconoComponent, EstadoInsigniaComponent, CalificacionComponent, EstadoVacioComponent, HeaderCondensableDirective, FechaPipe],
  template: `
    <ion-header class="header-vidrio ion-no-border">
      <ion-toolbar><ion-title><span class="titulo-header">Reseñas</span></ion-title></ion-toolbar>
    </ion-header>

    <ion-content [fullscreen]="true" [scrollEvents]="true" reHeaderCondensable>
      <ion-refresher slot="fixed" (ionRefresh)="cargar($any($event))"><ion-refresher-content refreshingSpinner="crescent"></ion-refresher-content></ion-refresher>
      <main class="pagina pagina--tabs">
        <ion-segment class="segmento-vidrio" [value]="filtro" (ionChange)="cambiar($any($event).detail.value)">
          <ion-segment-button value="visibles"><ion-label>Visibles</ion-label></ion-segment-button>
          <ion-segment-button value="ocultas"><ion-label>Ocultas</ion-label></ion-segment-button>
          <ion-segment-button value="todas"><ion-label>Todas</ion-label></ion-segment-button>
        </ion-segment>

        <p *ngIf="estado === 'listo'" class="resumen texto-suave" aria-live="polite">{{ total === 1 ? '1 reseña' : total + ' reseñas' }}</p>

        <div *ngIf="estado === 'cargando'" class="lista" aria-busy="true" aria-label="Cargando reseñas">
          <ion-skeleton-text *ngFor="let i of [1, 2]" [animated]="true" class="sk"></ion-skeleton-text>
        </div>

        <div *ngIf="estado === 'error'" class="vidrio tarjeta-organica">
          <re-estado-vacio [variante]="red.enLinea() ? 'vacio' : 'sin-red'" titulo="No pudimos cargar las reseñas" [texto]="error">
            <ion-button (click)="cargar()">Reintentar</ion-button>
          </re-estado-vacio>
        </div>

        <ng-container *ngIf="estado === 'listo'">
          <div *ngIf="resenas.length; else vacio" class="lista">
            <article *ngFor="let r of resenas; trackBy: porId" class="resena vidrio--ligero tarjeta-organica">
              <div class="resena__cabeza">
                <re-estado [estado]="r.visible ? 'VISIBLE' : 'OCULTA'" />
                <re-calificacion [valor]="r.calificacion" />
              </div>
              <h2 class="display"><a *ngIf="r.destino" [routerLink]="['/destino', r.destino.id]">{{ r.destino.nombre }}</a></h2>
              <p class="meta texto-suave">{{ r.autor }} · {{ r.createdAt | fecha: 'completa' }}</p>
              <p class="texto">{{ r.texto }}</p>

              <div *ngIf="r.ocultamiento as o" class="mensaje mensaje--aviso">
                <re-icono nombre="alerta" />
                <div>Oculta el {{ o.fecha | fecha: 'completa' }}<p>Motivo: {{ o.motivo }}</p></div>
              </div>

              <ion-button
                *ngIf="r.visible"
                size="small"
                fill="outline"
                color="danger"
                [disabled]="ocupada === r.id || !red.enLinea()"
                (click)="ocultar(r)"
              >
                <ion-spinner *ngIf="ocupada === r.id" name="crescent" slot="start"></ion-spinner>
                <re-icono *ngIf="ocupada !== r.id" nombre="cancelada" slot="start" />Ocultar
              </ion-button>
              <ion-button *ngIf="!r.visible" size="small" [disabled]="ocupada === r.id || !red.enLinea()" (click)="mostrar(r)">
                <ion-spinner *ngIf="ocupada === r.id" name="crescent" slot="start"></ion-spinner>
                <re-icono *ngIf="ocupada !== r.id" nombre="resena" slot="start" />Volver a mostrar
              </ion-button>
            </article>
          </div>
          <ion-infinite-scroll [disabled]="!hayMas" (ionInfinite)="mas($any($event))">
            <ion-infinite-scroll-content loadingSpinner="crescent" loadingText="Cargando más reseñas…"></ion-infinite-scroll-content>
          </ion-infinite-scroll>
          <ng-template #vacio>
            <div class="vidrio tarjeta-organica">
              <re-estado-vacio
                [titulo]="filtro === 'ocultas' ? 'No hay reseñas ocultas' : 'Aún no hay reseñas'"
                [texto]="filtro === 'ocultas' ? 'Las que ocultes aparecerán aquí con su motivo, por si quieres volver a mostrarlas.' : 'Las reseñas de los visitantes aparecerán aquí apenas se publiquen.'"
              />
            </div>
          </ng-template>
        </ng-container>
      </main>
    </ion-content>
  `,
  styles: [
    `
      .resumen { margin: 0.2rem 0 0.6rem; font-size: 0.88rem; }
      .sk { height: 170px; border-radius: 26px 26px 26px 10px; --background: rgba(var(--re-cyan-rgb), 0.12); margin: 0; }
      .resena { padding: 1rem 1.05rem 1.1rem; }
      .resena__cabeza { display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; flex-wrap: wrap; }
      h2 { margin: 0.6rem 0 0.1rem; font-size: 1.15rem; }
      h2 a { color: inherit; text-decoration: none; }
      h2 a:focus-visible { outline: 2px solid var(--re-texto-cyan); }
      .meta { margin: 0; font-size: 0.85rem; }
      .texto { margin: 0.55rem 0 0.4rem; line-height: 1.5; white-space: pre-line; }
      .mensaje { margin: 0.5rem 0; }
      ion-button { margin: 0.5rem 0 0; }
    `,
  ],
})
export class ModeracionPage {
  private readonly gestion = inject(GestionService);
  private readonly avisos = inject(AvisosService);
  readonly red = inject(RedService);

  filtro: Filtro = 'visibles';
  resenas: Resena[] = [];
  total = 0;
  pagina = 1;
  hayMas = false;
  estado: 'cargando' | 'listo' | 'error' = 'cargando';
  error = '';
  ocupada: string | null = null;
  /** Descarta respuestas de un filtro anterior que lleguen tarde. */
  private version = 0;

  ionViewWillEnter(): void {
    void this.cargar();
  }

  cambiar(f: Filtro): void {
    if (f === this.filtro) return;
    this.filtro = f;
    this.resenas = [];
    void this.cargar();
  }

  private get visible(): boolean | null {
    return this.filtro === 'todas' ? null : this.filtro === 'visibles';
  }

  async cargar(ev?: RefresherCustomEvent): Promise<void> {
    const v = ++this.version;
    if (!this.resenas.length) this.estado = 'cargando';
    try {
      const p = await this.gestion.resenasAdmin(this.visible, 1, POR_PAGINA);
      if (v !== this.version) return;
      this.resenas = p.items;
      this.total = p.total;
      this.pagina = 1;
      this.hayMas = p.hayMas;
      this.estado = 'listo';
    } catch (e) {
      if (v !== this.version) return;
      this.error = e instanceof ErrorApp ? e.message : 'Error inesperado.';
      this.estado = 'error';
    } finally {
      void ev?.target.complete();
    }
  }

  async mas(ev: InfiniteScrollCustomEvent): Promise<void> {
    const v = this.version;
    try {
      const p = await this.gestion.resenasAdmin(this.visible, this.pagina + 1, POR_PAGINA);
      if (v !== this.version) return;
      const ya = new Set(this.resenas.map((r) => r.id));
      this.resenas = [...this.resenas, ...p.items.filter((r) => !ya.has(r.id))];
      this.pagina = p.page;
      this.hayMas = p.hayMas;
    } catch (e) {
      await this.avisos.mostrar(e instanceof ErrorApp ? e.message : 'No pudimos cargar más.', 'error');
    } finally {
      void ev.target.complete();
    }
  }

  async ocultar(r: Resena): Promise<void> {
    const motivo = await this.avisos.pedirTexto({
      titulo: 'Ocultar reseña',
      mensaje: 'Deja de verse en el catálogo y en el promedio. El autor verá el motivo.',
      etiqueta: 'Motivo (mínimo 5 caracteres)',
      aceptar: 'Ocultar',
    });
    if (!motivo) return;
    await this.aplicar(r, () => this.gestion.ocultarResena(r.id, motivo), 'Reseña oculta. El autor verá el motivo.');
  }

  async mostrar(r: Resena): Promise<void> {
    const ok = await this.avisos.confirmar({
      titulo: '¿Volver a mostrarla?',
      mensaje: 'Aparecerá otra vez en la ficha del destino y contará en el promedio.',
      aceptar: 'Mostrar',
    });
    if (!ok) return;
    await this.aplicar(r, () => this.gestion.mostrarResena(r.id), 'La reseña vuelve a estar visible.');
  }

  /** Con filtro Visibles/Ocultas, la reseña cambiada sale de la lista; con Todas, se actualiza en su lugar. */
  private async aplicar(r: Resena, accion: () => Promise<Resena>, exito: string): Promise<void> {
    this.ocupada = r.id;
    try {
      const nueva = await accion();
      if (this.filtro === 'todas') {
        this.resenas = this.resenas.map((x) => (x.id === r.id ? nueva : x));
      } else {
        this.resenas = this.resenas.filter((x) => x.id !== r.id);
        this.total = Math.max(0, this.total - 1);
      }
      await this.avisos.mostrar(exito, 'exito');
    } catch (e) {
      // 409: otro admin ya la cambió → se recarga para mostrar el estado real.
      await this.avisos.mostrar(e instanceof ErrorApp ? e.message : 'No pudimos aplicar el cambio.', 'error');
      await this.cargar();
    } finally {
      this.ocupada = null;
    }
  }

  porId(_: number, r: Resena): string {
    return r.id;
  }
}
