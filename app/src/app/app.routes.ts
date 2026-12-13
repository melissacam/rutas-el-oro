import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: 'style-guide',
    loadComponent: () => import('./paginas/style-guide/style-guide.page').then((m) => m.StyleGuidePage),
    title: 'Guía de estilo · Rutas de El Oro',
  },
  { path: '', pathMatch: 'full', redirectTo: 'style-guide' },
  { path: '**', redirectTo: 'style-guide' },
];
