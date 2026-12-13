import { inject, Injectable } from '@angular/core';
import { AlertController, ToastController } from '@ionic/angular';

type Tono = 'exito' | 'error' | 'info';

/** Avisos breves (toast) y confirmaciones. El tono se comunica con texto, no solo con color. */
@Injectable({ providedIn: 'root' })
export class AvisosService {
  private readonly toasts = inject(ToastController);
  private readonly alertas = inject(AlertController);

  async mostrar(mensaje: string, tono: Tono = 'info', duracion = 3200): Promise<void> {
    const t = await this.toasts.create({
      message: mensaje,
      duration: duracion,
      position: 'top',
      cssClass: `aviso-toast aviso-toast--${tono}`,
      buttons: [{ text: 'Cerrar', role: 'cancel' }],
    });
    await t.present();
  }

  async confirmar(opciones: { titulo: string; mensaje: string; aceptar: string; peligro?: boolean }): Promise<boolean> {
    const a = await this.alertas.create({
      header: opciones.titulo,
      message: opciones.mensaje,
      cssClass: 'alerta-vidrio',
      buttons: [
        { text: 'Volver', role: 'cancel' },
        { text: opciones.aceptar, role: 'confirm', cssClass: opciones.peligro ? 'boton-peligro' : '' },
      ],
    });
    await a.present();
    const { role } = await a.onDidDismiss();
    return role === 'confirm';
  }

  /** Pide un texto obligatorio (p. ej. motivo para devolver a borrador). null = canceló. */
  async pedirTexto(opciones: { titulo: string; mensaje: string; etiqueta: string; aceptar: string }): Promise<string | null> {
    const a = await this.alertas.create({
      header: opciones.titulo,
      message: opciones.mensaje,
      cssClass: 'alerta-vidrio',
      inputs: [{ name: 'texto', type: 'textarea', placeholder: opciones.etiqueta, attributes: { 'aria-label': opciones.etiqueta, maxlength: 500 } }],
      buttons: [
        { text: 'Volver', role: 'cancel' },
        {
          text: opciones.aceptar,
          role: 'confirm',
          handler: (v: { texto?: string }) => (v.texto ?? '').trim().length >= 5,
        },
      ],
    });
    await a.present();
    const { role, data } = await a.onDidDismiss<{ values?: { texto?: string } }>();
    if (role !== 'confirm') return null;
    return (data?.values?.texto ?? '').trim();
  }
}
