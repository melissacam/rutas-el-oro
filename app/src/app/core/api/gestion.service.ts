import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom, Observable } from 'rxjs';
import { API_URL } from '../config';
import { aErrorApp } from '../errores';
import { Canton, Destino, DestinoEntrada, EstadoDestino, FiltrosIndicadores, Indicadores, Pagina, Resena, Reserva, ReservaDeSalida, Salida, SalidaEntrada } from '../modelos';

/** Operaciones de operador y administrador. La API valida rol y propiedad en cada una. */
@Injectable({ providedIn: 'root' })
export class GestionService {
  private readonly http = inject(HttpClient);
  private readonly api = inject(API_URL);

  // ── Operador ──
  misDestinos(estado: EstadoDestino | null, page = 1, limit = 50): Promise<Pagina<Destino>> {
    let params = new HttpParams().set('page', page).set('limit', limit);
    if (estado) params = params.set('estado', estado);
    return this.pedir(this.http.get<Pagina<Destino>>(`${this.api}/operador/destinos`, { params }));
  }

  crearDestino(d: DestinoEntrada): Promise<Destino> {
    return this.pedir(this.http.post<Destino>(`${this.api}/destinos`, d));
  }

  actualizarDestino(id: string, d: Partial<DestinoEntrada>): Promise<Destino> {
    return this.pedir(this.http.patch<Destino>(`${this.api}/destinos/${this.id(id)}`, d));
  }

  enviarARevision(id: string): Promise<Destino> {
    return this.pedir(this.http.post<Destino>(`${this.api}/destinos/${this.id(id)}/enviar-revision`, {}));
  }

  misSalidas(): Promise<Salida[]> {
    return this.pedir(this.http.get<Salida[]>(`${this.api}/operador/salidas`));
  }

  crearSalida(destinoId: string, s: SalidaEntrada): Promise<Salida> {
    return this.pedir(this.http.post<Salida>(`${this.api}/destinos/${this.id(destinoId)}/salidas`, s));
  }

  salida(id: string): Promise<Salida> {
    return this.pedir(this.http.get<Salida>(`${this.api}/salidas/${this.id(id)}`));
  }

  actualizarSalida(id: string, s: Partial<SalidaEntrada>): Promise<Salida> {
    return this.pedir(this.http.patch<Salida>(`${this.api}/salidas/${this.id(id)}`, s));
  }

  cancelarSalida(id: string): Promise<Salida> {
    return this.pedir(this.http.post<Salida>(`${this.api}/salidas/${this.id(id)}/cancelar`, {}));
  }

  reservasDeSalida(id: string): Promise<ReservaDeSalida[]> {
    return this.pedir(this.http.get<ReservaDeSalida[]>(`${this.api}/salidas/${this.id(id)}/reservas`));
  }

  marcarAsistencia(reservaId: string): Promise<Reserva> {
    return this.pedir(this.http.post<Reserva>(`${this.api}/reservas/${this.id(reservaId)}/asistencia`, {}));
  }

  // ── Administrador ──
  destinosAdmin(estado: EstadoDestino | null, canton: Canton | null, page = 1, limit = 50): Promise<Pagina<Destino>> {
    let params = new HttpParams().set('page', page).set('limit', limit);
    if (estado) params = params.set('estado', estado);
    if (canton) params = params.set('canton', canton);
    return this.pedir(this.http.get<Pagina<Destino>>(`${this.api}/admin/destinos`, { params }));
  }

  publicar(id: string): Promise<Destino> {
    return this.pedir(this.http.post<Destino>(`${this.api}/destinos/${this.id(id)}/publicar`, {}));
  }

  devolver(id: string, motivo: string): Promise<Destino> {
    return this.pedir(this.http.post<Destino>(`${this.api}/destinos/${this.id(id)}/devolver`, { motivo }));
  }

  archivar(id: string, motivo?: string): Promise<Destino> {
    return this.pedir(this.http.post<Destino>(`${this.api}/destinos/${this.id(id)}/archivar`, motivo ? { motivo } : {}));
  }

  /**
   * Los días del filtro son de Guayaquil (UTC−5, sin horario de verano): "desde" abarca desde las 00:00
   * y "hasta" hasta las 23:59:59.999 de ese día, para que el último día cuente completo.
   */
  indicadores(f: FiltrosIndicadores): Promise<Indicadores> {
    let params = new HttpParams();
    if (f.canton) params = params.set('canton', f.canton);
    if (f.desde) params = params.set('desde', `${f.desde}T00:00:00.000-05:00`);
    if (f.hasta) params = params.set('hasta', `${f.hasta}T23:59:59.999-05:00`);
    return this.pedir(this.http.get<Indicadores>(`${this.api}/admin/indicadores`, { params }));
  }

  resenasAdmin(visible: boolean | null, page = 1, limit = 10): Promise<Pagina<Resena>> {
    let params = new HttpParams().set('page', page).set('limit', limit);
    if (visible !== null) params = params.set('visible', String(visible));
    return this.pedir(this.http.get<Pagina<Resena>>(`${this.api}/admin/resenas`, { params }));
  }

  ocultarResena(id: string, motivo: string): Promise<Resena> {
    return this.pedir(this.http.post<Resena>(`${this.api}/resenas/${this.id(id)}/ocultar`, { motivo }));
  }

  mostrarResena(id: string): Promise<Resena> {
    return this.pedir(this.http.post<Resena>(`${this.api}/resenas/${this.id(id)}/mostrar`, {}));
  }

  private id(x: string): string {
    return encodeURIComponent(x);
  }

  private async pedir<T>(o: Observable<T>): Promise<T> {
    try {
      return await firstValueFrom(o);
    } catch (e) {
      throw aErrorApp(e);
    }
  }
}
