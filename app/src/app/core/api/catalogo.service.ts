import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom, Observable, shareReplay } from 'rxjs';
import { API_URL } from '../config';
import { aErrorApp } from '../errores';
import { Categoria, Destino, FiltrosCatalogo, Pagina, Salida } from '../modelos';

@Injectable({ providedIn: 'root' })
export class CatalogoService {
  private readonly http = inject(HttpClient);
  private readonly api = inject(API_URL);

  /** Las categorías casi no cambian: una sola petición por sesión de la app. */
  readonly categorias$: Observable<Categoria[]> = this.http
    .get<Categoria[]>(`${this.api}/categorias`)
    .pipe(shareReplay({ bufferSize: 1, refCount: false }));

  destinos(f: FiltrosCatalogo, page: number, limit = 10): Observable<Pagina<Destino>> {
    let params = new HttpParams().set('page', page).set('limit', limit);
    if (f.canton) params = params.set('canton', f.canton);
    if (f.categoria) params = params.set('categoria', f.categoria);
    const q = f.q.trim();
    if (q) params = params.set('q', q);
    return this.http.get<Pagina<Destino>>(`${this.api}/destinos`, { params });
  }

  async detalle(id: string): Promise<Destino> {
    return this.pedir(this.http.get<Destino>(`${this.api}/destinos/${encodeURIComponent(id)}`));
  }

  async salidas(destinoId: string): Promise<Salida[]> {
    return this.pedir(this.http.get<Salida[]>(`${this.api}/destinos/${encodeURIComponent(destinoId)}/salidas`));
  }

  private async pedir<T>(o: Observable<T>): Promise<T> {
    try {
      return await firstValueFrom(o);
    } catch (e) {
      throw aErrorApp(e);
    }
  }
}
