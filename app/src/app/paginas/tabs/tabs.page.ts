import { NgFor } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { IonicModule } from '@ionic/angular';
import { Rol } from '../../core/modelos';
import { SesionService } from '../../core/sesion.service';
import { IconoComponent } from '../../compartido/icono/icono.component';
import { NombreIcono } from '../../compartido/icono/iconos';

interface Pestana {
  tab: string;
  texto: string;
  icono: NombreIcono;
}

const EXPLORAR: Pestana = { tab: 'explorar', texto: 'Explorar', icono: 'brujula' };
const MAPA: Pestana = { tab: 'mapa', texto: 'Mapa', icono: 'mapa' };
const PERFIL: Pestana = { tab: 'perfil', texto: 'Perfil', icono: 'perfil' };

function pestanasDe(rol: Rol | null): Pestana[] {
  switch (rol) {
    case 'VISITANTE':
      return [
        EXPLORAR,
        MAPA,
        { tab: 'itinerario', texto: 'Itinerario', icono: 'itinerario' },
        { tab: 'reservas', texto: 'Reservas', icono: 'boleto' },
        PERFIL,
      ];
    case 'OPERADOR':
      return [{ tab: 'panel', texto: 'Destinos', icono: 'hoja' }, EXPLORAR, MAPA, PERFIL];
    case 'ADMIN':
      // Mapa sigue disponible desde la ficha de cada destino ("Ver en el mapa").
      return [
        { tab: 'revision', texto: 'Revisión', icono: 'corregir' },
        { tab: 'moderacion', texto: 'Reseñas', icono: 'resena' },
        { tab: 'indicadores', texto: 'Cifras', icono: 'lingote' },
        EXPLORAR,
        PERFIL,
      ];
    default:
      return [EXPLORAR, MAPA, { ...PERFIL, texto: 'Ingresar' }];
  }
}

@Component({
  selector: 're-tabs',
  standalone: true,
  imports: [NgFor, IonicModule, IconoComponent],
  template: `
    <ion-tabs>
      <ion-tab-bar slot="bottom" class="tab-bar-pildora vidrio">
        <ion-tab-button *ngFor="let p of pestanas(); trackBy: porTab" [tab]="p.tab" class="tab-pildora">
          <re-icono [nombre]="p.icono" />
          <ion-label>{{ p.texto }}</ion-label>
        </ion-tab-button>
      </ion-tab-bar>
    </ion-tabs>
  `,
})
export class TabsPage {
  private readonly sesion = inject(SesionService);
  readonly pestanas = computed(() => pestanasDe(this.sesion.rol()));

  porTab(_: number, p: Pestana): string {
    return p.tab;
  }
}
