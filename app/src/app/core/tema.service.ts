import { inject, Injectable, signal } from '@angular/core';
import { AlmacenService } from './almacen.service';

export type Tema = 'oscuro' | 'claro';

/** Preferencia de tema del dispositivo (no es dato personal: se guarda global). */
@Injectable({ providedIn: 'root' })
export class TemaService {
  private readonly almacen = inject(AlmacenService);
  readonly tema = signal<Tema>('oscuro');

  async restaurar(): Promise<void> {
    this.aplicar((await this.almacen.leerGlobal<Tema>('tema')) ?? 'oscuro');
  }

  async cambiar(t: Tema): Promise<void> {
    this.aplicar(t);
    await this.almacen.guardarGlobal('tema', t);
  }

  private aplicar(t: Tema): void {
    this.tema.set(t);
    document.body.classList.toggle('tema-claro', t === 'claro');
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'claro' ? '#F3F7FB' : '#0B1430');
  }
}
