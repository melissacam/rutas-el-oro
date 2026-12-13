import { NgFor, NgIf } from '@angular/common';
import { ChangeDetectionStrategy, Component } from '@angular/core';
import { IonicModule } from '@ionic/angular';
import { CalificacionComponent } from '../../compartido/calificacion/calificacion.component';
import { EstadoInsigniaComponent, EstadoVisible } from '../../compartido/estado/estado-insignia.component';
import { HeaderCondensableDirective } from '../../compartido/header-condensable.directive';
import { IconoComponent } from '../../compartido/icono/icono.component';
import { NOMBRES_ICONOS, NombreIcono } from '../../compartido/icono/iconos';
import { EstadoVacioComponent } from '../../compartido/vacio/estado-vacio.component';

interface Muestra {
  nombre: string;
  hex: string;
  variable: string;
  /** Contraste sobre el fondo oscuro #0B1430 (texto del color sobre el fondo). */
  sobreOscuro: string;
  /** Variante usada como texto sobre fondo claro #F3F7FB y su contraste. */
  sobreClaro: string;
}

/** Contrastes calculados con la fórmula WCAG 2.x (luminancia relativa). Mínimo AA texto normal: 4.5:1. */
const PALETA: readonly Muestra[] = [
  { nombre: 'Menta', hex: '#34E5A4', variable: '--re-mint', sobreOscuro: '11.14:1', sobreClaro: '#0F714D · 5.59:1' },
  { nombre: 'Cian', hex: '#34CDE5', variable: '--re-cyan', sobreOscuro: '9.52:1', sobreClaro: '#0F6471 · 6.33:1' },
  { nombre: 'Azul', hex: '#3475E5', variable: '--re-blue', sobreOscuro: '4.17:1 → texto con tint 7.15:1', sobreClaro: '#14479F · 8.02:1' },
  { nombre: 'Magenta', hex: '#E53475', variable: '--re-magenta', sobreOscuro: '4.39:1 → texto con tint 6.79:1', sobreClaro: '#9F1447 · 7.32:1' },
  { nombre: 'Ámbar', hex: '#E5A434', variable: '--re-amber', sobreOscuro: '8.38:1', sobreClaro: '#714D0F · 7.04:1' },
];

@Component({
  selector: 're-style-guide',
  standalone: true,
  imports: [
    NgFor,
    NgIf,
    IonicModule,
    IconoComponent,
    EstadoInsigniaComponent,
    EstadoVacioComponent,
    CalificacionComponent,
    HeaderCondensableDirective,
  ],
  changeDetection: ChangeDetectionStrategy.Default,
  templateUrl: './style-guide.page.html',
  styleUrls: ['./style-guide.page.scss'],
})
export class StyleGuidePage {
  readonly paleta = PALETA;
  readonly iconosRegion: readonly NombreIcono[] = ['hoja', 'manglar', 'lingote', 'pepita', 'cacao', 'ola', 'cerro', 'balcon', 'brujula'];
  readonly iconos = NOMBRES_ICONOS.filter((n) => !this.iconosRegion.includes(n));
  readonly estadosDestino: readonly EstadoVisible[] = ['BORRADOR', 'EN_REVISION', 'PUBLICADO', 'ARCHIVADO'];
  readonly estadosReserva: readonly EstadoVisible[] = ['PROGRAMADA', 'CONFIRMADA', 'ASISTIDA', 'CANCELADA'];
  readonly estadosCola: readonly EstadoVisible[] = ['PENDIENTE', 'SINCRONIZADA', 'REQUIERE_CORRECCION'];

  readonly categorias: readonly { id: string; texto: string; icono: NombreIcono }[] = [
    { id: 'manglar', texto: 'Manglar y playa', icono: 'manglar' },
    { id: 'patrimonio', texto: 'Patrimonio', icono: 'balcon' },
    { id: 'naturaleza', texto: 'Naturaleza', icono: 'hoja' },
    { id: 'mineria', texto: 'Ruta del oro', icono: 'lingote' },
    { id: 'cacao', texto: 'Cacao y café', icono: 'cacao' },
    { id: 'montana', texto: 'Parte alta', icono: 'cerro' },
  ];
  readonly seleccionadas = new Set<string>(['manglar']);

  readonly pestanas: readonly { texto: string; icono: NombreIcono }[] = [
    { texto: 'Explorar', icono: 'brujula' },
    { texto: 'Mapa', icono: 'mapa' },
    { texto: 'Mi ruta', icono: 'ruta' },
    { texto: 'Reservas', icono: 'boleto' },
    { texto: 'Perfil', icono: 'perfil' },
  ];
  pestanaActiva = 0;

  temaClaro = false;
  calificacion: number | null = 4;
  cargando = false;
  correo = 'daniela@correo';
  correoTocado = true;

  get correoInvalido(): boolean {
    return this.correoTocado && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(this.correo);
  }

  alternarCategoria(id: string): void {
    if (this.seleccionadas.has(id)) this.seleccionadas.delete(id);
    else this.seleccionadas.add(id);
  }

  alternarTema(claro: boolean): void {
    this.temaClaro = claro;
    document.body.classList.toggle('tema-claro', claro);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', claro ? '#F3F7FB' : '#0B1430');
  }

  simularCarga(): void {
    this.cargando = true;
    setTimeout(() => (this.cargando = false), 1600);
  }

  alEscribirCorreo(ev: Event): void {
    this.correo = String((ev as CustomEvent<{ value?: string | null }>).detail.value ?? '');
    this.correoTocado = true;
  }
}
