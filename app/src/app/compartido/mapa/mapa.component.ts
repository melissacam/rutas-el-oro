import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  EventEmitter,
  Input,
  NgZone,
  OnChanges,
  OnDestroy,
  Output,
  SimpleChanges,
  ViewChild,
} from '@angular/core';
import * as L from 'leaflet';
import { BBOX_EL_ORO, CENTRO_EL_ORO, Coordenadas } from '../../core/modelos';

export interface MarcadorMapa {
  id: string;
  coordenadas: Coordenadas;
  titulo: string;
  subtitulo?: string;
  tono?: 'cyan' | 'mint' | 'amber' | 'magenta';
}

/** Pin propio (gota con punto). SVG constante: no lleva datos del usuario. */
function icono(tono: MarcadorMapa['tono'] = 'cyan', grande = false): L.DivIcon {
  const t = grande ? 46 : 36;
  return L.divIcon({
    className: `re-pin re-pin--${tono}`,
    iconSize: [t, t],
    iconAnchor: [t / 2, t - 2],
    popupAnchor: [0, -t + 6],
    html:
      '<svg viewBox="0 0 36 36" aria-hidden="true"><path class="re-pin__gota" d="M18 34c-1-4.2-3.6-7.4-6.6-10.6C8.6 20.4 6 17.6 6 13.4 6 6.8 11.4 2 18 2s12 4.8 12 11.4c0 4.2-2.6 7-5.4 10C21.6 26.6 19 29.8 18 34Z"/><circle class="re-pin__punto" cx="18" cy="13.5" r="4.6"/></svg>',
  });
}

/**
 * Mapa Leaflet + OpenStreetMap.
 * - Modo lista: marcadores con popup (texto armado con textContent, nunca HTML con datos).
 * - Modo selector (`seleccionable`): un toque fija la coordenada y se emite en `elegir`.
 */
@Component({
  selector: 're-mapa',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<div #lienzo class="lienzo" [attr.aria-label]="etiqueta" role="application"></div>`,
  styles: [
    `
      :host { display: block; position: relative; min-height: 240px; border-radius: inherit; overflow: hidden; }
      .lienzo { position: absolute; top: 0; left: 0; width: 100%; height: 100%; background: #0f1a3a; }
    `,
  ],
})
export class MapaComponent implements AfterViewInit, OnChanges, OnDestroy {
  @Input() marcadores: readonly MarcadorMapa[] = [];
  @Input() centro: Coordenadas | null = null;
  @Input() zoom = 9;
  @Input() seleccionable = false;
  @Input() seleccion: Coordenadas | null = null;
  @Input() resaltado: string | null = null;
  @Input() etiqueta = 'Mapa de la provincia de El Oro';
  @Output() readonly elegir = new EventEmitter<Coordenadas>();
  @Output() readonly abrir = new EventEmitter<string>();

  @ViewChild('lienzo', { static: true }) private lienzo!: ElementRef<HTMLDivElement>;

  private mapa: L.Map | null = null;
  private capa = L.layerGroup();
  private pinSeleccion: L.Marker | null = null;
  private observador: ResizeObserver | null = null;

  constructor(private readonly zona: NgZone) {}

  ngAfterViewInit(): void {
    // Leaflet fuera de la zona de Angular: sus eventos de arrastre no disparan detección de cambios.
    this.zona.runOutsideAngular(() => {
      const limites = L.latLngBounds([BBOX_EL_ORO.latMin - 0.4, BBOX_EL_ORO.lngMin - 0.5], [BBOX_EL_ORO.latMax + 0.4, BBOX_EL_ORO.lngMax + 0.5]);
      const c = this.centro ?? CENTRO_EL_ORO;
      this.mapa = L.map(this.lienzo.nativeElement, {
        center: [c.lat, c.lng],
        zoom: this.zoom,
        minZoom: 8,
        maxBounds: limites,
        zoomControl: false,
        attributionControl: true,
      });
      L.control.zoom({ position: 'bottomright' }).addTo(this.mapa);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 18,
        attribution: '&copy; colaboradores de <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(this.mapa);
      // Borde de la provincia (bbox aproximado que valida la API)
      L.rectangle(
        [
          [BBOX_EL_ORO.latMin, BBOX_EL_ORO.lngMin],
          [BBOX_EL_ORO.latMax, BBOX_EL_ORO.lngMax],
        ],
        { color: '#34CDE5', weight: 1, dashArray: '4 6', fill: false, interactive: false },
      ).addTo(this.mapa);
      this.capa.addTo(this.mapa);

      this.mapa.on('click', (ev: L.LeafletMouseEvent) => {
        if (!this.seleccionable) return;
        const coords = { lat: redondear(ev.latlng.lat), lng: redondear(ev.latlng.lng) };
        this.zona.run(() => this.elegir.emit(coords));
      });

      // ion-content cambia de tamaño al entrar la página: Leaflet necesita recalcular.
      this.observador = new ResizeObserver(() => this.mapa?.invalidateSize());
      this.observador.observe(this.lienzo.nativeElement);
    });
    this.pintarMarcadores();
    this.pintarSeleccion();
  }

  ngOnChanges(c: SimpleChanges): void {
    if (!this.mapa) return;
    if (c['marcadores'] || c['resaltado']) this.pintarMarcadores();
    if (c['seleccion']) this.pintarSeleccion();
    if (c['centro'] && this.centro) this.mapa.setView([this.centro.lat, this.centro.lng], Math.max(this.mapa.getZoom(), this.zoom));
  }

  ngOnDestroy(): void {
    this.observador?.disconnect();
    this.mapa?.remove();
    this.mapa = null;
  }

  private pintarMarcadores(): void {
    this.capa.clearLayers();
    for (const m of this.marcadores) {
      const destacado = m.id === this.resaltado;
      const marcador = L.marker([m.coordenadas.lat, m.coordenadas.lng], {
        icon: icono(destacado ? 'magenta' : m.tono, destacado),
        title: m.titulo,
        alt: m.titulo,
        keyboard: true,
        zIndexOffset: destacado ? 1000 : 0,
      });
      marcador.bindPopup(() => this.popup(m), { closeButton: false, className: 're-popup' });
      marcador.addTo(this.capa);
      if (destacado) this.zona.runOutsideAngular(() => marcador.openPopup());
    }
  }

  private popup(m: MarcadorMapa): HTMLElement {
    const caja = document.createElement('div');
    const t = document.createElement('strong');
    t.textContent = m.titulo;
    caja.appendChild(t);
    if (m.subtitulo) {
      const s = document.createElement('span');
      s.textContent = m.subtitulo;
      caja.appendChild(s);
    }
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = 'Ver destino';
    b.addEventListener('click', () => this.zona.run(() => this.abrir.emit(m.id)));
    caja.appendChild(b);
    return caja;
  }

  private pintarSeleccion(): void {
    if (!this.mapa) return;
    if (!this.seleccion) {
      this.pinSeleccion?.remove();
      this.pinSeleccion = null;
      return;
    }
    const ll: L.LatLngExpression = [this.seleccion.lat, this.seleccion.lng];
    if (this.pinSeleccion) this.pinSeleccion.setLatLng(ll);
    else this.pinSeleccion = L.marker(ll, { icon: icono('amber', true), interactive: false }).addTo(this.mapa);
  }
}

function redondear(n: number): number {
  return Math.round(n * 1e5) / 1e5;
}
