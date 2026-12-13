import { AsyncPipe, NgFor, NgIf } from '@angular/common';
import { Component, inject, OnDestroy, OnInit } from '@angular/core';
import { IonicModule, InfiniteScrollCustomEvent, RefresherCustomEvent } from '@ionic/angular';
import { Subscription } from 'rxjs';
import { CatalogoService } from '../../core/api/catalogo.service';
import { aErrorApp } from '../../core/errores';
import { Canton, CANTONES, Destino, FiltrosCatalogo } from '../../core/modelos';
import { RedService } from '../../core/red.service';
import { iconoDeCategoria } from '../../compartido/formato';
import { HeaderCondensableDirective } from '../../compartido/header-condensable.directive';
import { IconoComponent } from '../../compartido/icono/icono.component';
import { DestinoTarjetaComponent } from '../../compartido/tarjeta/destino-tarjeta.component';
import { EstadoVacioComponent } from '../../compartido/vacio/estado-vacio.component';

const POR_PAGINA = 8;

@Component({
  selector: 're-explorar',
  standalone: true,
  imports: [NgIf, NgFor, AsyncPipe, IonicModule, IconoComponent, DestinoTarjetaComponent, EstadoVacioComponent, HeaderCondensableDirective],
  templateUrl: './explorar.page.html',
  styleUrls: ['./explorar.page.scss'],
})
export class ExplorarPage implements OnInit, OnDestroy {
  private readonly catalogo = inject(CatalogoService);
  readonly red = inject(RedService);

  readonly categorias$ = this.catalogo.categorias$;
  readonly cantones = CANTONES;
  readonly icono = iconoDeCategoria;

  filtros: FiltrosCatalogo = { canton: null, categoria: null, q: '' };
  destinos: Destino[] = [];
  total = 0;
  pagina = 0;
  hayMas = false;
  estado: 'cargando' | 'listo' | 'error' = 'cargando';
  error = '';
  cargandoMas = false;

  private peticion?: Subscription;

  ngOnInit(): void {
    this.recargar();
  }

  ngOnDestroy(): void {
    this.peticion?.unsubscribe();
  }

  get hayFiltros(): boolean {
    return !!(this.filtros.canton || this.filtros.categoria || this.filtros.q.trim());
  }

  buscar(ev: Event): void {
    const valor = (ev as CustomEvent<{ value?: string | null }>).detail.value ?? '';
    this.filtros = { ...this.filtros, q: valor };
    this.recargar();
  }

  elegirCategoria(slug: string | null): void {
    this.filtros = { ...this.filtros, categoria: this.filtros.categoria === slug ? null : slug };
    this.recargar();
  }

  elegirCanton(ev: Event): void {
    const valor = (ev as CustomEvent<{ value?: Canton | '' | null }>).detail.value;
    this.filtros = { ...this.filtros, canton: valor ? valor : null };
    this.recargar();
  }

  limpiar(): void {
    this.filtros = { canton: null, categoria: null, q: '' };
    this.recargar();
  }

  /** Primera página con los filtros actuales. Cancela cualquier petición en vuelo (filtros viejos). */
  recargar(evento?: RefresherCustomEvent): void {
    this.peticion?.unsubscribe();
    this.estado = this.destinos.length && evento ? this.estado : 'cargando';
    this.cargandoMas = false;
    this.peticion = this.catalogo.destinos(this.filtros, 1, POR_PAGINA).subscribe({
      next: (p) => {
        this.destinos = p.items;
        this.total = p.total;
        this.pagina = 1;
        this.hayMas = p.hayMas;
        this.estado = 'listo';
        void evento?.target.complete();
      },
      error: (e: unknown) => {
        this.error = aErrorApp(e).message;
        this.estado = 'error';
        void evento?.target.complete();
      },
    });
  }

  mas(ev: InfiniteScrollCustomEvent): void {
    if (!this.hayMas || this.cargandoMas) {
      void ev.target.complete();
      return;
    }
    this.cargandoMas = true;
    this.peticion = this.catalogo.destinos(this.filtros, this.pagina + 1, POR_PAGINA).subscribe({
      next: (p) => {
        const vistos = new Set(this.destinos.map((d) => d.id));
        this.destinos = [...this.destinos, ...p.items.filter((d) => !vistos.has(d.id))];
        this.pagina = p.page;
        this.hayMas = p.hayMas;
        this.cargandoMas = false;
        void ev.target.complete();
      },
      error: () => {
        this.cargandoMas = false;
        void ev.target.complete();
      },
    });
  }

  porId(_: number, d: Destino): string {
    return d.id;
  }
}
