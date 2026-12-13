import { Component } from '@angular/core';
import { IonicModule } from '@ionic/angular';
import { FondoVivoComponent } from './compartido/fondo-vivo/fondo-vivo.component';

@Component({
  selector: 're-root',
  standalone: true,
  imports: [IonicModule, FondoVivoComponent],
  template: `
    <ion-app>
      <re-fondo-vivo />
      <ion-router-outlet />
    </ion-app>
  `,
})
export class AppComponent {}
