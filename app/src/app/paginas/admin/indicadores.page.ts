import { NgFor, NgIf } from '@angular/common';
import { Component, inject } from '@angular/core';
import { IonicModule, RefresherCustomEvent } from '@ionic/angular';
import { GestionService } from '../../core/api/gestion.service';
import { ErrorApp } from '../../core/errores';
import { Canton, CANTONES, EstadoReserva, FiltrosIndicadores, Indicadores } from '../../core/modelos';
import { RedService } from '../../core/red.service';
import { CalificacionComponent } from '../../compartido/calificacion/calificacion.component';
import { decimal, formatearDia, hoyLocal } from '../../compartido/formato';
import { HeaderCondensableDirective } from '../../compartido/header-condensable.directive';
import { IconoComponent } from '../../compartido/icono/icono.component';
import { EstadoVacioComponent } from '../../compartido/vacio/estado-vacio.component';

interface Parte {
  estado: EstadoReserva;
  nombre: string;
  n: number;
  /** Proporción sobre el total de reservas (0–1). */
  parte: number;
}

/** Orden fijo de la barra (validado para daltonismo en ese orden de vecinos): Asistidas, Confirmadas, Canceladas. */
const ORDEN: { estado: EstadoReserva; nombre: string }[] = [
  { estado: 'ASISTIDA', nombre: 'Asistidas' },
  { estado: 'CONFIRMADA', nombre: 'Confirmadas' },
  { estado: 'CANCELADA', nombre: 'Canceladas' },
];

const PORCENTAJE = new Intl.NumberFormat('es-EC', { style: 'percent', maximumFractionDigits: 1 });
const ENTERO = new Intl.NumberFormat('es-EC');

/**
 * RF07. Cifras del admin por cantón y rango de fechas de salida (incluye destinos archivados, ver D5).
 * Un valor null se muestra como "Sin datos": 0 % y "sin salidas" no son lo mismo.
 */
@Component({
  selector: 're-indicadores',
  standalone: true,
  imports: [NgIf, NgFor, IonicModule, IconoComponent, CalificacionComponent, EstadoVacioComponent, HeaderCondensableDirective],
  template: `
    <ion-header class="header-vidrio ion-no-border">
      <ion-toolbar><ion-title><span class="titulo-header">Indicadores</span></ion-title></ion-toolbar>
    </ion-header>

    <ion-content [fullscreen]="true" [scrollEvents]="true" reHeaderCondensable>
      <ion-refresher slot="fixed" (ionRefresh)="cargar($any($event))"><ion-refresher-content refreshingSpinner="crescent"></ion-refresher-content></ion-refresher>
      <main class="pagina pagina--tabs">
        <!-- Filtros: una fila arriba de las cifras -->
        <section class="filtros vidrio--ligero tarjeta-organica" aria-label="Filtros">
          <ion-select
            class="filtro-canton"
            label="Cantón"
            labelPlacement="stacked"
            interface="action-sheet"
            cancelText="Cerrar"
            [value]="f.canton ?? ''"
            (ionChange)="fijar({ canton: $any($event).detail.value || null })"
          >
            <ion-select-option value="">Toda la provincia</ion-select-option>
            <ion-select-option *ngFor="let c of cantones" [value]="c">{{ c }}</ion-select-option>
          </ion-select>
          <div class="fechas">
            <label class="fecha">
              <span>Salidas desde</span>
              <span class="fecha-campo">
                <input type="date" [class.fecha--vacia]="!f.desde" [max]="f.hasta ?? ''" [value]="f.desde ?? ''" (change)="fijar({ desde: $any($event.target).value || null })" />
                <span *ngIf="!f.desde" class="fecha-campo__vacia" aria-hidden="true">Sin límite</span>
              </span>
            </label>
            <label class="fecha">
              <span>Hasta</span>
              <span class="fecha-campo">
                <input type="date" [class.fecha--vacia]="!f.hasta" [min]="f.desde ?? ''" [value]="f.hasta ?? ''" (change)="fijar({ hasta: $any($event.target).value || null })" />
                <span *ngIf="!f.hasta" class="fecha-campo__vacia" aria-hidden="true">Sin límite</span>
              </span>
            </label>
          </div>
          <p *ngIf="errorRango" class="campo__error" role="alert"><re-icono nombre="alerta" />{{ errorRango }}</p>
          <div class="atajos">
            <button type="button" class="chip chip--pildora" [class.chip--activo]="!f.desde && !f.hasta" [attr.aria-pressed]="!f.desde && !f.hasta" (click)="rango(null)">Todo</button>
            <button *ngFor="let n of [30, 90]" type="button" class="chip chip--pildora" [class.chip--activo]="esAtajo(n)" [attr.aria-pressed]="esAtajo(n)" (click)="rango(n)">Últimos {{ n }} días</button>
          </div>
        </section>

        <p class="alcance texto-suave" aria-live="polite">{{ alcance }}</p>

        <div *ngIf="estado === 'cargando'" class="lista" aria-busy="true" aria-label="Calculando indicadores">
          <ion-skeleton-text [animated]="true" class="sk sk--alto"></ion-skeleton-text>
          <ion-skeleton-text [animated]="true" class="sk"></ion-skeleton-text>
        </div>

        <div *ngIf="estado === 'error'" class="vidrio tarjeta-organica">
          <re-estado-vacio [variante]="red.enLinea() ? 'vacio' : 'sin-red'" titulo="No pudimos calcular los indicadores" [texto]="error">
            <ion-button (click)="cargar()">Reintentar</ion-button>
          </re-estado-vacio>
        </div>

        <ng-container *ngIf="estado === 'listo' && datos as d">
          <!-- Cifra principal: ocupación + medidor -->
          <section class="heroe vidrio tarjeta-organica" aria-labelledby="t-ocupacion">
            <h2 id="t-ocupacion" class="etiqueta">Ocupación</h2>
            <p class="heroe__valor cifra">{{ d.ocupacion === null ? 'Sin datos' : porcentaje(d.ocupacion) }}</p>
            <div
              class="medidor"
              role="meter"
              aria-label="Ocupación de cupos"
              [attr.aria-valuenow]="d.ocupacion === null ? null : d.ocupacion * 100"
              aria-valuemin="0"
              aria-valuemax="100"
              [attr.aria-valuetext]="d.ocupacion === null ? 'Sin datos' : porcentaje(d.ocupacion)"
            >
              <span class="medidor__relleno" [style.width.%]="(d.ocupacion ?? 0) * 100"></span>
            </div>
            <p class="heroe__pie texto-suave">
              {{ d.capacidadTotal ? entero(d.cuposOcupados) + ' de ' + entero(d.capacidadTotal) + ' cupos ocupados (confirmados y asistidos)' : 'No hay salidas en este filtro.' }}
            </p>
          </section>

          <!-- Fila de cifras -->
          <section class="kpis" aria-label="Resumen">
            <div class="kpi vidrio--ligero tarjeta-organica">
              <h3 class="etiqueta">Salidas</h3>
              <p class="kpi__valor cifra">{{ entero(d.salidas) }}</p>
              <p class="kpi__nota texto-suave">sin contar canceladas</p>
            </div>
            <div class="kpi vidrio--ligero tarjeta-organica">
              <h3 class="etiqueta">Calificación</h3>
              <p class="kpi__valor cifra">{{ d.calificacionPromedio === null ? 'Sin datos' : promedio(d.calificacionPromedio) }}</p>
              <re-calificacion *ngIf="d.calificacionPromedio !== null" [valor]="d.calificacionPromedio" />
            </div>
            <div class="kpi vidrio--ligero tarjeta-organica">
              <h3 class="etiqueta">Reseñas visibles</h3>
              <p class="kpi__valor cifra">{{ entero(d.resenasVisibles) }}</p>
              <p class="kpi__nota texto-suave">las ocultas no cuentan</p>
            </div>
          </section>

          <!-- Reservas por estado: barra segmentada fina + tabla (la tabla es la vista accesible) -->
          <section class="bloque vidrio--ligero tarjeta-organica" aria-labelledby="t-reservas">
            <div class="bloque__cabeza">
              <h2 id="t-reservas" class="etiqueta">Reservas por estado</h2>
              <span class="cifra">{{ entero(totalReservas) }}</span>
            </div>
            <div *ngIf="totalReservas; else sinReservas" class="segmentos" role="img" [attr.aria-label]="resumenPartes">
              <span
                *ngFor="let p of partes"
                class="segmento"
                [class]="'segmento seg-' + p.estado"
                [style.flex-grow]="p.n"
                [hidden]="!p.n"
                [attr.title]="p.nombre + ': ' + entero(p.n) + ' (' + porcentaje(p.parte) + ')'"
              ></span>
            </div>
            <ng-template #sinReservas><p class="texto-suave sin-datos">Sin datos: no hay reservas en este filtro.</p></ng-template>
            <table class="tabla">
              <caption class="solo-lectores">Reservas por estado</caption>
              <thead class="solo-lectores"><tr><th scope="col">Estado</th><th scope="col">Reservas</th><th scope="col">Porcentaje</th></tr></thead>
              <tbody>
                <tr *ngFor="let p of partes">
                  <th scope="row"><span class="muestra" [class]="'muestra seg-' + p.estado" aria-hidden="true"></span>{{ p.nombre }}</th>
                  <td class="cifra">{{ entero(p.n) }}</td>
                  <td class="cifra texto-suave">{{ totalReservas ? porcentaje(p.parte) : '—' }}</td>
                </tr>
              </tbody>
            </table>
          </section>
        </ng-container>
      </main>
    </ion-content>
  `,
  styles: [
    `
      :host {
        /* Paleta validada (scripts/validate_palette.js) en este orden de vecinos, sobre #0b1430 y #f3f7fb */
        --seg-asistida: #1fb889;
        --seg-confirmada: #3475e5;
        --seg-cancelada: #e53475;
        --medidor: var(--re-cyan);
        --medidor-pista: rgba(var(--re-cyan-rgb), 0.2);
      }
      :host-context(body.tema-claro) {
        --seg-asistida: #0f8f66;
        --seg-confirmada: #2f62c8;
        --seg-cancelada: #c92b63;
        --medidor: #0f6471;
        --medidor-pista: rgba(15, 100, 113, 0.16);
      }
      .filtros { padding: 0.6rem 1rem 0.9rem; display: grid; gap: 0.6rem; }
      .filtro-canton { --padding-start: 0; }
      .fechas { display: grid; grid-template-columns: 1fr 1fr; gap: 0.6rem; }
      .fecha { display: grid; gap: 0.25rem; font-size: 0.78rem; font-weight: 700; color: var(--re-texto-suave); }
      .fecha input {
        min-height: 44px;
        padding: 0.35rem 0.6rem;
        border-radius: 12px;
        border: 1px solid rgba(255, 255, 255, 0.22);
        background: rgba(var(--re-blue-rgb), 0.12);
        color: var(--ion-text-color);
        font: 600 0.92rem var(--re-fuente-texto);
        color-scheme: dark;
        min-width: 0;
      }
      :host-context(body.tema-claro) .fecha input { color-scheme: light; border-color: rgba(14, 27, 46, 0.2); }
      .fecha input:focus-visible { outline: 2px solid var(--re-texto-cyan); outline-offset: 1px; }
      .atajos { display: flex; gap: 0.4rem; flex-wrap: wrap; }
      .alcance { margin: 0.7rem 0.2rem 0.6rem; font-size: 0.86rem; }
      .sk { height: 110px; border-radius: 26px 26px 26px 10px; --background: rgba(var(--re-cyan-rgb), 0.12); margin: 0; }
      .sk--alto { height: 170px; }
      .etiqueta { margin: 0; font: 700 0.82rem/1.2 var(--re-fuente-texto); color: var(--re-texto-suave); letter-spacing: 0.01em; }

      .heroe { padding: 1.1rem 1.2rem 1.2rem; }
      .heroe .heroe__valor.cifra { margin: 0.25rem 0 0.75rem; font: 700 3.4rem/1 var(--re-fuente-display); letter-spacing: -0.02em; }
      .medidor { height: 10px; border-radius: 999px; background: var(--medidor-pista); overflow: hidden; }
      .medidor__relleno { display: block; height: 100%; border-radius: 999px; background: var(--medidor); transition: width 400ms var(--re-ease); }
      .heroe__pie { margin: 0.6rem 0 0; font-size: 0.88rem; }

      .kpis { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.6rem; margin: 0.75rem 0; }
      .kpi { padding: 0.8rem 0.75rem 0.85rem; min-width: 0; }
      .kpi .kpi__valor.cifra { margin: 0.35rem 0 0.15rem; font: 700 1.55rem/1.1 var(--re-fuente-display); }
      .kpi__nota { margin: 0; font-size: 0.74rem; line-height: 1.3; }
      .kpi re-calificacion { --tam: 0.85rem; }

      .bloque { padding: 1rem 1.1rem 0.8rem; }
      .bloque__cabeza { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 0.7rem; }
      .segmentos { display: flex; gap: 2px; height: 8px; }
      .segmento { display: block; flex-basis: 0; min-width: 4px; border-radius: 999px; }
      .seg-ASISTIDA { background: var(--seg-asistida); }
      .seg-CONFIRMADA { background: var(--seg-confirmada); }
      .seg-CANCELADA { background: var(--seg-cancelada); }
      .sin-datos { margin: 0; font-size: 0.88rem; }
      .tabla { width: 100%; border-collapse: collapse; margin-top: 0.7rem; font-size: 0.92rem; }
      .tabla th, .tabla td { padding: 0.45rem 0; border-top: 1px solid rgba(255, 255, 255, 0.08); }
      :host-context(body.tema-claro) .tabla th, :host-context(body.tema-claro) .tabla td { border-top-color: rgba(14, 27, 46, 0.08); }
      .tabla th { text-align: left; font-weight: 600; display: flex; align-items: center; gap: 0.5rem; }
      .tabla td { text-align: right; width: 5.5rem; }
      .muestra { display: inline-block; width: 10px; height: 10px; border-radius: 3px; flex: none; }
      .solo-lectores { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
      @media (max-width: 370px) { .kpis { grid-template-columns: 1fr 1fr; } }
    `,
  ],
})
export class IndicadoresPage {
  private readonly gestion = inject(GestionService);
  readonly red = inject(RedService);
  readonly cantones = CANTONES;

  f: FiltrosIndicadores = { canton: null, desde: null, hasta: null };
  datos: Indicadores | null = null;
  estado: 'cargando' | 'listo' | 'error' = 'cargando';
  error = '';
  errorRango: string | null = null;
  private version = 0;

  ionViewWillEnter(): void {
    void this.cargar();
  }

  get alcance(): string {
    const lugar = this.f.canton ?? 'Toda la provincia';
    const desde = this.f.desde ? formatearDia(this.f.desde).toLocaleLowerCase('es-EC') : null;
    const hasta = this.f.hasta ? formatearDia(this.f.hasta).toLocaleLowerCase('es-EC') : null;
    const periodo = desde && hasta ? `del ${desde} al ${hasta}` : desde ? `desde el ${desde}` : hasta ? `hasta el ${hasta}` : 'todas las fechas';
    return `${lugar} · ${periodo}. Incluye destinos archivados.`;
  }

  get totalReservas(): number {
    const r = this.datos?.reservasPorEstado;
    return r ? r.ASISTIDA + r.CONFIRMADA + r.CANCELADA : 0;
  }

  get partes(): Parte[] {
    const r = this.datos?.reservasPorEstado;
    const total = this.totalReservas;
    return ORDEN.map((o) => {
      const n = r?.[o.estado] ?? 0;
      return { ...o, n, parte: total ? n / total : 0 };
    });
  }

  get resumenPartes(): string {
    return 'Reservas por estado: ' + this.partes.map((p) => `${p.nombre} ${p.n} (${this.porcentaje(p.parte)})`).join(', ');
  }

  porcentaje(x: number): string {
    return PORCENTAJE.format(x);
  }
  entero(n: number): string {
    return ENTERO.format(n);
  }
  promedio(x: number): string {
    return `${decimal(x)} de 5`;
  }

  fijar(cambio: Partial<FiltrosIndicadores>): void {
    this.f = { ...this.f, ...cambio };
    void this.cargar();
  }

  esAtajo(dias: number): boolean {
    return this.f.hasta === hoyLocal() && this.f.desde === this.haceDias(dias);
  }

  private haceDias(dias: number): string {
    const d = new Date(`${hoyLocal()}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() - dias);
    return d.toISOString().slice(0, 10);
  }

  rango(dias: number | null): void {
    if (dias === null) {
      this.f = { ...this.f, desde: null, hasta: null };
    } else {
      this.f = { ...this.f, desde: this.haceDias(dias), hasta: hoyLocal() };
    }
    void this.cargar();
  }

  async cargar(ev?: RefresherCustomEvent): Promise<void> {
    if (this.f.desde && this.f.hasta && this.f.desde > this.f.hasta) {
      this.errorRango = 'La fecha "desde" debe ser anterior o igual a "hasta".';
      void ev?.target.complete();
      return;
    }
    this.errorRango = null;
    const v = ++this.version;
    if (!this.datos) this.estado = 'cargando';
    try {
      const d = await this.gestion.indicadores(this.f);
      if (v !== this.version) return;
      this.datos = d;
      this.estado = 'listo';
    } catch (e) {
      if (v !== this.version) return;
      const err = e instanceof ErrorApp ? e : null;
      this.error = err?.detalleDe('hasta') ?? err?.message ?? 'Error inesperado.';
      this.estado = 'error';
    } finally {
      void ev?.target.complete();
    }
  }
}
