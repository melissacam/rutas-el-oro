import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { APP_INITIALIZER, ApplicationConfig, importProvidersFrom } from '@angular/core';
import { provideRouter, RouteReuseStrategy, withComponentInputBinding } from '@angular/router';
import { IonicModule, IonicRouteStrategy } from '@ionic/angular';
import { routes } from './app.routes';
import { authInterceptor } from './core/auth.interceptor';
import { SesionService } from './core/sesion.service';
import { TemaService } from './core/tema.service';

/** Antes de la primera navegación: restaurar tema y sesión, para que los guards vean el rol real. */
function iniciar(sesion: SesionService, tema: TemaService): () => Promise<void> {
  return async () => {
    await Promise.all([tema.restaurar(), sesion.restaurar()]);
  };
}

// Ionic 7.2 todavía no trae `provideIonicAngular` (llegó en 7.5): se registra con IonicModule.forRoot.
export const appConfig: ApplicationConfig = {
  providers: [
    importProvidersFrom(IonicModule.forRoot({ mode: 'md', animated: true, backButtonText: '' })),
    { provide: RouteReuseStrategy, useClass: IonicRouteStrategy },
    provideRouter(routes, withComponentInputBinding()),
    provideHttpClient(withInterceptors([authInterceptor])),
    { provide: APP_INITIALIZER, useFactory: iniciar, deps: [SesionService, TemaService], multi: true },
  ],
};
