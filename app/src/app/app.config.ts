import { ApplicationConfig, importProvidersFrom } from '@angular/core';
import { provideRouter, RouteReuseStrategy, withComponentInputBinding } from '@angular/router';
import { IonicModule, IonicRouteStrategy } from '@ionic/angular';
import { routes } from './app.routes';

// Ionic 7.2 todavía no trae `provideIonicAngular` (llegó en 7.5): se registra con IonicModule.forRoot.
export const appConfig: ApplicationConfig = {
  providers: [
    importProvidersFrom(IonicModule.forRoot({ mode: 'md', animated: true })),
    { provide: RouteReuseStrategy, useClass: IonicRouteStrategy },
    provideRouter(routes, withComponentInputBinding()),
  ],
};
