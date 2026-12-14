import { NgFor, NgIf } from '@angular/common';
import { Component, computed, inject, Input, OnInit } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Capacitor } from '@capacitor/core';
import { IonicModule } from '@ionic/angular';
import { CatalogoService } from '../../core/api/catalogo.service';
import { ResenasApiService } from '../../core/api/resenas.service';
import { ErrorApp } from '../../core/errores';
import { ItinerarioService } from '../../core/itinerario.service';
import { Destino, Resena, Reserva, Salida } from '../../core/modelos';
import { RedService } from '../../core/red.service';
import { SesionService } from '../../core/sesion.service';
import { AvisosService } from '../../compartido/avisos.service';
import { CalificacionComponent } from '../../compartido/calificacion/calificacion.component';
import { EstadoInsigniaComponent } from '../../compartido/estado/estado-insignia.component';
import { cupos, decimal, FechaPipe, iconoDeCategoria } from '../../compartido/formato';
import { IconoComponent } from '../../compartido/icono/icono.component';
import { PortadaDestinoComponent } from '../../compartido/portada/portada-destino.component';
import { EstadoVacioComponent } from '../../compartido/vacio/estado-vacio.component';
import { ReservarHojaComponent } from './reservar-hoja.component';

@Component({
  selector: 're-destino',
  standalone: true,
  imports: [
    NgIf,
    NgFor,
    RouterLink,
    IonicModule,
    IconoComponent,
    PortadaDestinoComponent,
    EstadoInsigniaComponent,
    CalificacionComponent,
    EstadoVacioComponent,
    ReservarHojaComponent,
    FechaPipe,
  ],
  templateUrl: './destino.page.html',
  styleUrls: ['./destino.page.scss'],
})
export class DestinoPage implements OnInit {
  @Input({ required: true }) id!: string;

  private readonly catalogo = inject(CatalogoService);
  private readonly resenasApi = inject(ResenasApiService);
  private readonly router = inject(Router);
  private readonly avisos = inject(AvisosService);
  readonly sesion = inject(SesionService);
  readonly red = inject(RedService);
  readonly itinerario = inject(ItinerarioService);

  readonly cupos = cupos;
  readonly esVisitante = computed(() => this.sesion.rol() === 'VISITANTE');

  destino: Destino | null = null;
  salidas: Salida[] = [];
  estado: 'cargando' | 'listo' | 'error' = 'cargando';
  error: ErrorApp | null = null;
  errorSalidas: string | null = null;
  reservando: Salida | null = null;
  resenas: Resena[] = [];
  totalResenas = 0;
  paginaResenas = 0;
  hayMasResenas = false;
  cargandoResenas = false;
  errorResenas: string | null = null;
  /** Separado de `reservando`: la hoja conserva su contenido mientras se anima al cerrarse. */
  hojaAbierta = false;

  get icono() {
    return iconoDeCategoria(this.destino?.categoria?.icono);
  }
  get esDueno(): boolean {
    return !!this.destino && this.sesion.usuario()?.id === this.destino.operadorId;
  }
  get promedio(): string {
    return decimal(this.destino?.calificacionPromedio ?? 0);
  }
  get volver(): string {
    return `/destino/${this.id}`;
  }

  ngOnInit(): void {
    void this.cargar();
  }

  async cargar(): Promise<void> {
    this.estado = 'cargando';
    this.error = null;
    try {
      const [d] = await Promise.all([this.catalogo.detalle(this.id), this.cargarSalidas()]);
      this.destino = d;
      this.estado = 'listo';
      // Si ya está en el itinerario, su copia offline se pone al día.
      void this.itinerario.refrescarDesde(d);
      void this.cargarResenas(false);
    } catch (e) {
      this.error = e instanceof ErrorApp ? e : null;
      this.estado = 'error';
    }
  }

  async cargarSalidas(): Promise<void> {
    try {
      // Al dueño y al admin la API les da también las pasadas y canceladas (para gestionarlas);
      // esta ficha es "Próximas salidas", igual para todos.
      const ahora = Date.now();
      this.salidas = (await this.catalogo.salidas(this.id)).filter(
        (s) => s.estado === 'PROGRAMADA' && new Date(s.fechaInicio).getTime() > ahora,
      );
      this.errorSalidas = null;
      if (this.reservando) this.reservando = this.salidas.find((s) => s.id === this.reservando?.id) ?? this.reservando;
    } catch (e) {
      this.errorSalidas = e instanceof ErrorApp ? e.message : 'No pudimos cargar las salidas.';
    }
  }

  /** Solo reseñas visibles (la API nunca devuelve las ocultas en este listado). */
  async cargarResenas(siguiente: boolean): Promise<void> {
    this.cargandoResenas = true;
    this.errorResenas = null;
    try {
      const p = await this.resenasApi.deDestino(this.id, siguiente ? this.paginaResenas + 1 : 1, 5);
      const ya = new Set(siguiente ? this.resenas.map((r) => r.id) : []);
      this.resenas = siguiente ? [...this.resenas, ...p.items.filter((r) => !ya.has(r.id))] : p.items;
      this.totalResenas = p.total;
      this.paginaResenas = p.page;
      this.hayMasResenas = p.hayMas;
    } catch (e) {
      this.errorResenas = e instanceof ErrorApp ? e.message : 'No pudimos cargar las reseñas.';
    } finally {
      this.cargandoResenas = false;
    }
  }

  porIdResena(_: number, r: Resena): string {
    return r.id;
  }

  /** Funciona sin red: el itinerario vive en el teléfono. */
  async alternarItinerario(): Promise<void> {
    const d = this.destino;
    if (!d) return;
    if (this.itinerario.contiene(d.id)) {
      await this.itinerario.quitar(d.id);
      await this.avisos.mostrar('Quitado de tu itinerario.', 'info');
    } else {
      await this.itinerario.agregar(d);
      await this.avisos.mostrar('Agregado a tu itinerario. Lo verás aunque no tengas señal.', 'exito');
    }
  }

  motivoCerrada(s: Salida): string {
    if (s.estado === 'CANCELADA') return 'Salida cancelada';
    if (s.cuposDisponibles === 0) return 'Sin cupos';
    return 'Reservas cerradas';
  }

  abrirReserva(s: Salida): void {
    this.reservando = s;
    this.hojaAbierta = true;
  }

  hojaCerrada(): void {
    this.hojaAbierta = false;
    this.reservando = null;
  }

  async reservada(r: { reserva: Reserva; repetida: boolean }): Promise<void> {
    this.hojaAbierta = false;
    // Reflejo inmediato con la respuesta del servidor; luego se recarga la disponibilidad real.
    if (!r.repetida) {
      this.salidas = this.salidas.map((s) =>
        s.id === r.reserva.salidaId ? { ...s, cuposDisponibles: Math.max(0, s.cuposDisponibles - r.reserva.cupos) } : s,
      );
    }
    await this.avisos.mostrar(
      r.repetida
        ? 'Esa reserva ya estaba confirmada: no se tomaron cupos extra.'
        : `Listo: ${cupos(r.reserva.cupos)} confirmado${r.reserva.cupos === 1 ? '' : 's'}. Lo verás en Reservas.`,
      'exito',
    );
    await this.cargarSalidas();
  }

  verEnMapa(): void {
    void this.router.navigate(['/tabs/mapa'], { queryParams: { destino: this.id } });
  }

  /** App de mapas del teléfono (intent geo:) o OpenStreetMap en el navegador. */
  abrirAppMapas(): void {
    if (!this.destino) return;
    const { lat, lng } = this.destino.coordenadas;
    if (Capacitor.isNativePlatform()) {
      const etiqueta = encodeURIComponent(this.destino.nombre);
      window.location.href = `geo:${lat},${lng}?q=${lat},${lng}(${etiqueta})`;
    } else {
      window.open(`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=15/${lat}/${lng}`, '_blank', 'noopener');
    }
  }

  porId(_: number, s: Salida): string {
    return s.id;
  }
}
