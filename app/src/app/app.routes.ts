import { Routes } from '@angular/router';
import { conRol, soloInvitado } from './core/guards';

/**
 * Los guards solo mejoran la experiencia (no muestran pantallas que el rol no puede usar).
 * Cada operación la vuelve a validar la API con rol + propiedad.
 */
export const routes: Routes = [
  { path: '', redirectTo: 'tabs/explorar', pathMatch: 'full' },
  {
    path: 'ingresar',
    canMatch: [soloInvitado],
    title: 'Ingresar · Rutas de El Oro',
    loadComponent: () => import('./paginas/auth/ingresar.page').then((m) => m.IngresarPage),
  },
  {
    path: 'registro',
    canMatch: [soloInvitado],
    title: 'Crear cuenta · Rutas de El Oro',
    loadComponent: () => import('./paginas/auth/registro.page').then((m) => m.RegistroPage),
  },
  {
    path: 'tabs',
    loadComponent: () => import('./paginas/tabs/tabs.page').then((m) => m.TabsPage),
    children: [
      { path: '', redirectTo: 'explorar', pathMatch: 'full' },
      {
        path: 'explorar',
        title: 'Explorar · Rutas de El Oro',
        loadComponent: () => import('./paginas/explorar/explorar.page').then((m) => m.ExplorarPage),
      },
      {
        path: 'mapa',
        title: 'Mapa · Rutas de El Oro',
        loadComponent: () => import('./paginas/mapa/mapa.page').then((m) => m.MapaPage),
      },
      {
        path: 'itinerario',
        canMatch: [conRol('VISITANTE')],
        title: 'Mi itinerario · Rutas de El Oro',
        loadComponent: () => import('./paginas/itinerario/itinerario.page').then((m) => m.ItinerarioPage),
      },
      {
        path: 'reservas',
        canMatch: [conRol('VISITANTE')],
        title: 'Mis reservas · Rutas de El Oro',
        loadComponent: () => import('./paginas/reservas/mis-reservas.page').then((m) => m.MisReservasPage),
      },
      {
        path: 'panel',
        canMatch: [conRol('OPERADOR')],
        title: 'Mis destinos · Rutas de El Oro',
        loadComponent: () => import('./paginas/operador/panel.page').then((m) => m.PanelPage),
      },
      {
        path: 'revision',
        canMatch: [conRol('ADMIN')],
        title: 'Revisión · Rutas de El Oro',
        loadComponent: () => import('./paginas/admin/revision.page').then((m) => m.RevisionPage),
      },
      {
        path: 'moderacion',
        canMatch: [conRol('ADMIN')],
        title: 'Reseñas · Rutas de El Oro',
        loadComponent: () => import('./paginas/admin/moderacion.page').then((m) => m.ModeracionPage),
      },
      {
        path: 'indicadores',
        canMatch: [conRol('ADMIN')],
        title: 'Indicadores · Rutas de El Oro',
        loadComponent: () => import('./paginas/admin/indicadores.page').then((m) => m.IndicadoresPage),
      },
      {
        path: 'perfil',
        title: 'Perfil · Rutas de El Oro',
        loadComponent: () => import('./paginas/perfil/perfil.page').then((m) => m.PerfilPage),
      },
    ],
  },
  { path: 'destino/:id', loadComponent: () => import('./paginas/destino/destino.page').then((m) => m.DestinoPage) },
  {
    path: 'operador/destino/:id',
    canMatch: [conRol('OPERADOR')],
    loadComponent: () => import('./paginas/operador/destino-form.page').then((m) => m.DestinoFormPage),
  },
  {
    path: 'operador/salida/:id',
    canMatch: [conRol('OPERADOR')],
    loadComponent: () => import('./paginas/operador/salida.page').then((m) => m.SalidaPage),
  },
  {
    path: 'admin/destino/:id',
    canMatch: [conRol('ADMIN')],
    loadComponent: () => import('./paginas/admin/revisar-destino.page').then((m) => m.RevisarDestinoPage),
  },
  {
    path: 'style-guide',
    title: 'Guía de estilo · Rutas de El Oro',
    loadComponent: () => import('./paginas/style-guide/style-guide.page').then((m) => m.StyleGuidePage),
  },
  { path: '**', redirectTo: 'tabs/explorar' },
];
