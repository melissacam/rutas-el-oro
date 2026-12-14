import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom, timeout, TimeoutError } from 'rxjs';
import { API_URL } from '../config';
import { aErrorApp, ErrorApp } from '../errores';
import { Pagina, Resena, ResenaEntrada } from '../modelos';

/** Más que esto sin respuesta se trata como falla de red: el borrador sigue en la cola. */
const ESPERA_MS = 15_000;

@Injectable({ providedIn: 'root' })
export class ResenasApiService {
  private readonly http = inject(HttpClient);
  private readonly api = inject(API_URL);

  /** 201 = nueva, 200 = el mismo borrador ya estaba sincronizado (reenvío). */
  async crear(entrada: ResenaEntrada): Promise<{ resena: Resena; yaExistia: boolean }> {
    try {
      const r = await firstValueFrom(
        this.http.post<Resena>(`${this.api}/resenas`, entrada, { observe: 'response' }).pipe(timeout(ESPERA_MS)),
      );
      if (!r.body) throw new ErrorApp(500, 'SIN_CUERPO', 'El servidor no devolvió la reseña.');
      return { resena: r.body, yaExistia: r.status === 200 };
    } catch (e) {
      if (e instanceof TimeoutError) throw new ErrorApp(0, 'TIEMPO_AGOTADO', 'El servidor tardó demasiado en responder.');
      throw aErrorApp(e);
    }
  }

  /** Editar una reseña ya publicada: requiere conexión (no pasa por la cola). */
  async editar(id: string, cambios: { calificacion?: number; texto?: string }): Promise<Resena> {
    try {
      return await firstValueFrom(this.http.patch<Resena>(`${this.api}/resenas/${encodeURIComponent(id)}`, cambios));
    } catch (e) {
      throw aErrorApp(e);
    }
  }

  async mias(): Promise<Resena[]> {
    try {
      return await firstValueFrom(this.http.get<Resena[]>(`${this.api}/resenas/mias`));
    } catch (e) {
      throw aErrorApp(e);
    }
  }

  async deDestino(destinoId: string, page = 1, limit = 10): Promise<Pagina<Resena>> {
    try {
      return await firstValueFrom(
        this.http.get<Pagina<Resena>>(`${this.api}/destinos/${encodeURIComponent(destinoId)}/resenas`, {
          params: { page, limit },
        }),
      );
    } catch (e) {
      throw aErrorApp(e);
    }
  }
}
