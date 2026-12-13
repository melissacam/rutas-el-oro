import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AlmacenService } from './almacen.service';
import { API_URL } from './config';
import { aErrorApp } from './errores';
import { Rol, Sesion, Usuario } from './modelos';

interface SesionGuardada {
  accessToken: string;
  /** epoch ms en que vence el token */
  venceEn: number;
  usuario: Usuario;
}

const CLAVE = 'sesion';

@Injectable({ providedIn: 'root' })
export class SesionService {
  private readonly http = inject(HttpClient);
  private readonly almacen = inject(AlmacenService);
  private readonly router = inject(Router);
  private readonly api = inject(API_URL);

  private readonly actual = signal<SesionGuardada | null>(null);

  readonly usuario = computed(() => this.actual()?.usuario ?? null);
  readonly autenticado = computed(() => this.actual() !== null);
  readonly rol = computed<Rol | null>(() => this.actual()?.usuario.rol ?? null);

  get token(): string | null {
    const s = this.actual();
    if (!s) return null;
    return s.venceEn > Date.now() ? s.accessToken : null;
  }

  /** Se llama al iniciar la app (APP_INITIALIZER): recupera la sesión si el token sigue vigente. */
  async restaurar(): Promise<void> {
    const s = await this.almacen.leerGlobal<SesionGuardada>(CLAVE);
    if (s && s.venceEn > Date.now() + 30_000) this.actual.set(s);
    else if (s) await this.almacen.borrarGlobal(CLAVE);
  }

  async ingresar(email: string, password: string): Promise<Usuario> {
    try {
      const s = await firstValueFrom(this.http.post<Sesion>(`${this.api}/auth/login`, { email, password }));
      return await this.establecer(s);
    } catch (e) {
      throw aErrorApp(e);
    }
  }

  async registrarse(nombre: string, email: string, password: string): Promise<Usuario> {
    try {
      const s = await firstValueFrom(this.http.post<Sesion>(`${this.api}/auth/registro`, { nombre, email, password }));
      return await this.establecer(s);
    } catch (e) {
      throw aErrorApp(e);
    }
  }

  /** Borra solo el token. Los datos locales de la cuenta quedan en su espacio `re:<userId>:*`. */
  async salir(destino: string = '/ingresar'): Promise<void> {
    this.actual.set(null);
    await this.almacen.borrarGlobal(CLAVE);
    await this.router.navigateByUrl(destino, { replaceUrl: true });
  }

  /** Token vencido o rechazado (401) durante el uso. */
  async expirada(): Promise<void> {
    if (!this.actual()) return;
    const volver = this.router.url;
    this.actual.set(null);
    await this.almacen.borrarGlobal(CLAVE);
    await this.router.navigate(['/ingresar'], { queryParams: { volver, motivo: 'expirada' }, replaceUrl: true });
  }

  /** Ruta de inicio según rol. */
  inicio(rol: Rol | null = this.rol()): string {
    switch (rol) {
      case 'OPERADOR':
        return '/tabs/panel';
      case 'ADMIN':
        return '/tabs/revision';
      default:
        return '/tabs/explorar';
    }
  }

  private async establecer(s: Sesion): Promise<Usuario> {
    const guardada: SesionGuardada = {
      accessToken: s.accessToken,
      venceEn: Date.now() + s.expiraEn * 1000,
      usuario: s.usuario,
    };
    await this.almacen.guardarGlobal(CLAVE, guardada);
    this.actual.set(guardada);
    return s.usuario;
  }
}
