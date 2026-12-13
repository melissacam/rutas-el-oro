import { Injectable, NgZone, signal } from '@angular/core';
import { Network } from '@capacitor/network';

/** Estado de conectividad (Capacitor Network; en web usa navigator.onLine + eventos online/offline). */
@Injectable({ providedIn: 'root' })
export class RedService {
  private readonly _enLinea = signal(typeof navigator === 'undefined' ? true : navigator.onLine);
  readonly enLinea = this._enLinea.asReadonly();

  constructor(zona: NgZone) {
    void Network.getStatus().then((s) => this._enLinea.set(s.connected));
    void Network.addListener('networkStatusChange', (s) => zona.run(() => this._enLinea.set(s.connected)));
  }
}
