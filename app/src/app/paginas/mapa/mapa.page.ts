import { NgIf } from '@angular/common';
import { Component, inject, Input, OnChanges, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { firstValueFrom } from 'rxjs';
import { CatalogoService } from '../../core/api/catalogo.service';
import { aErrorApp } from '../../core/errores';
import { Coordenadas, Destino } from '../../core/modelos';
import { RedService } from '../../core/red.service';
import { IconoComponent } from '../../compartido/icono/icono.component';
import { MapaComponent, MarcadorMapa } from '../../compartido/mapa/mapa.component';

type Tono = NonNullable<MarcadorMapa['tono']>;

function tonoPin(slug: string | undefined): Tono {
  if (slug === 'playa-y-manglar') return 'cyan';
  if (slug === 'naturaleza-y-bosque' || slug === 'aventura') return 'mint';
  return 'amber';
}

@Component({
  selector: 're-mapa-page',
  standalone: true,
  imports: [NgIf, IonicModule, IconoComponent, MapaComponent],
  template: `
    <ion-content [fullscreen]="true" [scrollY]="false">
      <re-mapa
        class="mapa-completo"
        [marcadores]="marcadores"
        [resaltado]="destino ?? null"
        [centro]="centro"
        [zoom]="centro ? 12 : 9"
        etiqueta="Mapa de destinos publicados en El Oro"
        (abrir)="abrir($event)"
      />

      <!-- Velo bajo la barra de estado: sobre teselas claras los iconos del sistema dejarían de verse. -->
      <div class="velo-estado" aria-hidden="true"></div>

      <div class="panel vidrio" role="status" aria-live="polite">
        <re-icono nombre="mapa" />
        <div>
          <strong>{{ titulo }}</strong>
          <span>{{ detalle }}</span>
        </div>
        <ion-button *ngIf="error" size="small" fill="clear" (click)="cargar()">Reintentar</ion-button>
      </div>
    </ion-content>
  `,
  styles: [
    `
      .mapa-completo { position: absolute; inset: 0; }
      .velo-estado {
        position: absolute;
        z-index: 450;
        top: 0;
        left: 0;
        right: 0;
        height: calc(var(--ion-safe-area-top, 0px) + 20px);
        pointer-events: none;
        background: linear-gradient(to bottom, rgba(11, 20, 48, 0.7), rgba(11, 20, 48, 0));
      }
      :host-context(body.tema-claro) .velo-estado {
        background: linear-gradient(to bottom, rgba(243, 247, 251, 0.85), rgba(243, 247, 251, 0));
      }
      .panel {
        position: absolute;
        z-index: 500;
        top: calc(12px + var(--ion-safe-area-top, 0px));
        left: 12px;
        right: 12px;
        display: flex;
        align-items: center;
        gap: 0.7rem;
        padding: 0.7rem 0.9rem;
        border-radius: 22px 22px 22px 8px;
        background: var(--re-vidrio-fondo), var(--re-velo-barra);
      }
      .panel re-icono { font-size: 1.6rem; color: var(--re-texto-cyan); flex: none; }
      .panel div { display: grid; gap: 0.1rem; flex: 1; min-width: 0; }
      .panel strong { font: 750 1rem/1.2 var(--re-fuente-display); }
      .panel span { color: var(--re-texto-suave); font-size: 0.82rem; }
    `,
  ],
})
export class MapaPage implements OnInit, OnChanges {
  /** ?destino=<id> desde "Ver en el mapa" del detalle. */
  @Input() destino?: string;

  private readonly catalogo = inject(CatalogoService);
  private readonly router = inject(Router);
  private readonly red = inject(RedService);

  destinos: Destino[] = [];
  marcadores: MarcadorMapa[] = [];
  centro: Coordenadas | null = null;
  cargando = true;
  error: string | null = null;

  get titulo(): string {
    if (this.cargando) return 'Cargando destinos…';
    if (this.error) return 'No pudimos cargar los destinos';
    const d = this.destinos.find((x) => x.id === this.destino);
    return d ? d.nombre : `${this.destinos.length} destinos publicados`;
  }

  get detalle(): string {
    if (this.error) return this.red.enLinea() ? this.error : 'Sin conexión: el mapa necesita señal para dibujarse.';
    const d = this.destinos.find((x) => x.id === this.destino);
    if (d) return `${d.canton} · ${d.coordenadas.lat.toFixed(4)}, ${d.coordenadas.lng.toFixed(4)}`;
    return 'Toca un punto para ver el destino.';
  }

  ngOnInit(): void {
    void this.cargar();
  }

  ngOnChanges(): void {
    this.actualizarCentro();
  }

  async cargar(): Promise<void> {
    this.cargando = true;
    this.error = null;
    try {
      const todos: Destino[] = [];
      for (let page = 1; page <= 10; page++) {
        const p = await firstValueFrom(this.catalogo.destinos({ canton: null, categoria: null, q: '' }, page, 50));
        todos.push(...p.items);
        if (!p.hayMas) break;
      }
      this.destinos = todos;
      this.marcadores = todos.map((d) => ({
        id: d.id,
        coordenadas: d.coordenadas,
        titulo: d.nombre,
        subtitulo: `${d.canton} · ${d.categoria?.nombre ?? 'Sin categoría'}`,
        tono: tonoPin(d.categoria?.slug),
      }));
      this.actualizarCentro();
    } catch (e) {
      this.error = aErrorApp(e).message;
    } finally {
      this.cargando = false;
    }
  }

  abrir(id: string): void {
    void this.router.navigate(['/destino', id]);
  }

  private actualizarCentro(): void {
    const d = this.destinos.find((x) => x.id === this.destino);
    this.centro = d ? d.coordenadas : null;
  }
}
