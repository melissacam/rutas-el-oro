import { InjectionToken } from '@angular/core';
import { Capacitor } from '@capacitor/core';

/**
 * URL base de la API.
 * - Navegador (ng serve): mismo host que sirve la app, puerto 3000.
 * - Emulador Android: 10.0.2.2 es el localhost de la PC.
 * - Dispositivo físico: se puede fijar con localStorage 're.apiUrl' (p. ej. http://192.168.1.20:3000/api).
 */
export function resolverApiUrl(): string {
  const fijada = globalThis.localStorage?.getItem('re.apiUrl');
  if (fijada) return fijada.replace(/\/$/, '');
  if (Capacitor.getPlatform() === 'android') return 'http://10.0.2.2:3000/api';
  return `http://${location.hostname || 'localhost'}:3000/api`;
}

export const API_URL = new InjectionToken<string>('API_URL', { providedIn: 'root', factory: resolverApiUrl });
