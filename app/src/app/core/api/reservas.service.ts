import { HttpClient, HttpHeaders } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API_URL } from '../config';
import { aErrorApp, ErrorApp } from '../errores';
import { Reserva } from '../modelos';
import { RedService } from '../red.service';

export interface IntentoReserva {
  salidaId: string;
  cupos: number;
  /** UUID generado UNA vez por intento; se reutiliza en los reintentos. */
  clave: string;
}

export interface ResultadoReserva {
  reserva: Reserva;
  /** true si la API devolvió la respuesta guardada (reintento de la misma clave). */
  repetida: boolean;
}

@Injectable({ providedIn: 'root' })
export class ReservasService {
  private readonly http = inject(HttpClient);
  private readonly api = inject(API_URL);
  private readonly red = inject(RedService);

  /**
   * Reservar exige conexión: el cupo solo se garantiza en el servidor (descuento atómico).
   * Si la respuesta se pierde por la red, reintentar con la MISMA clave devuelve la misma reserva
   * en lugar de crear otra (Idempotency-Key).
   */
  async reservar(intento: IntentoReserva): Promise<ResultadoReserva> {
    if (!this.red.enLinea()) {
      throw new ErrorApp(0, 'SIN_RED', 'Para reservar necesitas conexión: así confirmamos que el cupo todavía existe.');
    }
    try {
      const r = await firstValueFrom(
        this.http.post<Reserva>(
          `${this.api}/reservas`,
          { salidaId: intento.salidaId, cupos: intento.cupos },
          { headers: new HttpHeaders({ 'Idempotency-Key': intento.clave }), observe: 'response' },
        ),
      );
      if (!r.body) throw new ErrorApp(500, 'SIN_CUERPO', 'El servidor no devolvió la reserva.');
      return { reserva: r.body, repetida: r.headers.get('Idempotent-Replayed') === 'true' };
    } catch (e) {
      throw aErrorApp(e);
    }
  }

  async mias(): Promise<Reserva[]> {
    try {
      return await firstValueFrom(this.http.get<Reserva[]>(`${this.api}/reservas/mias`));
    } catch (e) {
      throw aErrorApp(e);
    }
  }

  async cancelar(id: string): Promise<Reserva> {
    try {
      return await firstValueFrom(this.http.post<Reserva>(`${this.api}/reservas/${encodeURIComponent(id)}/cancelar`, {}));
    } catch (e) {
      throw aErrorApp(e);
    }
  }
}
