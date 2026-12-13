import { Injectable } from '@angular/core';
import { Preferences } from '@capacitor/preferences';

/**
 * Almacenamiento persistente (Capacitor Preferences: SharedPreferences en Android, localStorage en web).
 *
 * Aislamiento por cuenta (RF01): todo dato personal se guarda bajo `re:<userId>:<clave>`.
 * Al cerrar sesión solo se borra el token; los datos de cada cuenta quedan en su espacio y
 * otra cuenta en el mismo teléfono nunca los lee, porque su prefijo es distinto.
 */
@Injectable({ providedIn: 'root' })
export class AlmacenService {
  async leerGlobal<T>(clave: string): Promise<T | null> {
    return this.parsear<T>((await Preferences.get({ key: `re:${clave}` })).value);
  }

  async guardarGlobal(clave: string, valor: unknown): Promise<void> {
    await Preferences.set({ key: `re:${clave}`, value: JSON.stringify(valor) });
  }

  async borrarGlobal(clave: string): Promise<void> {
    await Preferences.remove({ key: `re:${clave}` });
  }

  async leer<T>(usuarioId: string, clave: string): Promise<T | null> {
    return this.parsear<T>((await Preferences.get({ key: this.claveDe(usuarioId, clave) })).value);
  }

  async guardar(usuarioId: string, clave: string, valor: unknown): Promise<void> {
    await Preferences.set({ key: this.claveDe(usuarioId, clave), value: JSON.stringify(valor) });
  }

  async borrar(usuarioId: string, clave: string): Promise<void> {
    await Preferences.remove({ key: this.claveDe(usuarioId, clave) });
  }

  private claveDe(usuarioId: string, clave: string): string {
    if (!/^[a-f0-9]{24}$/i.test(usuarioId)) throw new Error('usuarioId inválido para el espacio local');
    return `re:${usuarioId}:${clave}`;
  }

  private parsear<T>(crudo: string | null): T | null {
    if (crudo === null) return null;
    try {
      return JSON.parse(crudo) as T;
    } catch {
      return null;
    }
  }
}
