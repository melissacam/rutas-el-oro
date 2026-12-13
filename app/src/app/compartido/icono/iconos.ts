/**
 * Set de iconos propio de Rutas de El Oro (24×24, trazo 1.75, extremos redondeados).
 * Cada trazo es un <path>. `relleno` pinta con currentColor; `punteado` dibuja una ruta de puntos.
 * Son constantes del código: nunca se construyen con datos del usuario ni de la API.
 */
export interface Trazo {
  d: string;
  relleno?: boolean;
  punteado?: boolean;
  tenue?: boolean;
}

export const ICONOS = {
  // ── Naturaleza y cultura de El Oro ──
  hoja: [
    // hoja de banano: contorno, nervadura central y rasgaduras
    { d: 'M5 20C5.4 12.2 10.8 5.6 19.2 3.8 19.6 11.6 13.4 18.6 5 20Z' },
    { d: 'M5 20C9.2 15.6 13.6 10.4 19.2 3.8' },
    { d: 'M9.6 15.2l3.2 1.4M12.8 11.6l3.4 1M15.6 8.2l2.8.4', tenue: true },
  ],
  manglar: [
    // copa pequeña, tronco alto y raíces zancudas en arco, más anchas que la copa, entrando al agua
    { d: 'M7.6 7.6c-1.4 0-2.2-1.4-1.4-2.6.5-.7 1.3-.9 2-.7.6-1.2 2-1.9 3.4-1.6 1-.9 2.8-.8 3.7.3 1.5-.2 2.8 1 2.5 2.4-.2 1.3-1.3 2.2-2.6 2.2Z' },
    { d: 'M12 7.6v5.2M12 9.8l2.4-1.6' },
    { d: 'M12 12.4c-1.4-1.2-3.6-1.4-5.4-.4S3.8 15 3.4 18.6M12 12.4c1.4-1.2 3.6-1.4 5.4-.4s2.8 3 3.2 6.6M12 12.8c-1.6.6-2.8 2.6-3 5.8M12 12.8c1.6.6 2.8 2.6 3 5.8' },
    { d: 'M2.4 21c1.6-.9 3.2-.9 4.8 0s3.2.9 4.8 0 3.2-.9 4.8 0 3.2.9 4.8 0', tenue: true },
  ],
  lingote: [
    // lingote de oro con destellos
    { d: 'M3.6 18.4h16.8l-3.1-7.2H6.7Z' },
    { d: 'M7.6 14.6h8.8', tenue: true },
    { d: 'M17.6 3.4v3.2M16 5h3.2M6.4 5.6v2M5.4 6.6h2' },
  ],
  pepita: [
    // pepita de oro irregular (se usa para calificar: nada de estrellas)
    { d: 'M4.2 11.6 8 6l6.2-1.6 4.8 3.2 1.2 5.6-3.4 4.6-6.4 1.2-4.8-2.8Z' },
    { d: 'M8 6l2.6 5.2 5.8 1L19 7.6M10.6 11.2l-6.4.4M10.6 11.2l-1 7.8M16.4 12.2l.4 5.6', tenue: true },
  ],
  cacao: [
    // mazorca de cacao con costillas
    { d: 'M12 3.2C8.4 5.8 7.2 10.6 8 14.8c.6 3.4 2.4 5.8 4 5.8s3.4-2.4 4-5.8c.8-4.2-.4-9-4-11.6Z' },
    { d: 'M10.4 5.6c-1 3.4-1.1 9.4.6 14.6M13.6 5.6c1 3.4 1.1 9.4-.6 14.6', tenue: true },
    { d: 'M12 3.2c0-.9.6-1.6 1.6-1.7' },
  ],
  ola: [
    // ola rompiendo + espuma
    { d: 'M2.8 14.6c2.8 0 3.6-5.4 7.6-5.4 2.8 0 4.2 2.6 2.6 4.4-1 1.1-3 .6-3-.9' },
    { d: 'M13 14.6c1.6-1 3.2-1 4.8 0s2.6.9 3.4.3' },
    { d: 'M2.8 18.8c1.6-1 3.2-1 4.8 0s3.2 1 4.8 0 3.2-1 4.8 0 2.6.9 3.4.3', tenue: true },
  ],
  cerro: [
    // cerros de la parte alta con sol
    { d: 'M2.4 19.4C4.8 13.2 7.4 9 10 9c2 0 3 3 4.8 3 1.6 0 2.8-3.4 4.4-3.4 1.2 0 2 4.4 2.4 10.8' },
    { d: 'M2 19.4h20', tenue: true },
    { d: 'M17.2 3.6a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6Z' },
  ],
  balcon: [
    // casa patrimonial de madera con balcón (Zaruma)
    { d: 'M3.4 9.6 12 4l8.6 5.6' },
    { d: 'M5.6 9v10.6h12.8V9' },
    { d: 'M5.6 13.4h12.8M8.6 13.4v6.2M12 13.4v6.2M15.4 13.4v6.2', tenue: true },
    { d: 'M10.6 9.6h2.8' },
  ],
  brujula: [
    { d: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z' },
    { d: 'M15.6 8.4 13.2 13.2 8.4 15.6 10.8 10.8Z' },
    { d: 'M12 11.1a.9.9 0 1 0 0 1.8.9.9 0 0 0 0-1.8Z', relleno: true },
  ],

  // ── Navegación ──
  ruta: [
    { d: 'M6.2 18.4c.2-3.2 3-4.4 6-5.2s5.8-2.4 5.8-5.6', punteado: true },
    { d: 'M6.2 16.6a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6Z' },
    { d: 'M18 10.2c-2-2-3-3.4-3-4.8a3 3 0 1 1 6 0c0 1.4-1 2.8-3 4.8Z' },
  ],
  boleto: [
    { d: 'M4 7.6C4 6.7 4.7 6 5.6 6h12.8c.9 0 1.6.7 1.6 1.6V10a2 2 0 0 0 0 4v2.4c0 .9-.7 1.6-1.6 1.6H5.6c-.9 0-1.6-.7-1.6-1.6V14a2 2 0 0 0 0-4Z' },
    { d: 'M14.6 6.6v10.8', punteado: true },
  ],
  perfil: [
    { d: 'M12 5a3.4 3.4 0 1 0 0 6.8A3.4 3.4 0 0 0 12 5Z' },
    { d: 'M5.4 19.6c1.1-3.4 3.7-5.2 6.6-5.2s5.5 1.8 6.6 5.2' },
  ],
  mapa: [
    { d: 'M3.6 6.6l5-2 6.8 2.6 5-2v12.8l-5 2-6.8-2.6-5 2Z' },
    { d: 'M8.6 4.6v12.8M15.4 7.2V20', tenue: true },
  ],
  calendario: [
    { d: 'M6 6h12c1.1 0 2 .9 2 2v10c0 1.1-.9 2-2 2H6c-1.1 0-2-.9-2-2V8c0-1.1.9-2 2-2Z' },
    { d: 'M4 10.4h16', tenue: true },
    { d: 'M8.6 4v3.6M15.4 4v3.6' },
  ],
  grupo: [
    { d: 'M9 5.4a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z' },
    { d: 'M3.6 19.2c.7-3 2.9-4.6 5.4-4.6s4.7 1.6 5.4 4.6' },
    { d: 'M15.8 6a2.6 2.6 0 0 1 0 5.2M16.6 14.8c2 .4 3.4 1.8 3.8 4.4', tenue: true },
  ],
  buscar: [
    { d: 'M10.6 4.2a6.4 6.4 0 1 0 0 12.8 6.4 6.4 0 0 0 0-12.8Z' },
    { d: 'm15.4 15.4 4.4 4.4' },
  ],
  filtro: [
    { d: 'M4 6.6h16M7 12h10M10 17.4h4' },
  ],

  // ── Estados (siempre acompañados de texto) ──
  pendiente: [
    // reloj de arena
    { d: 'M7 3.6h10M7 20.4h10' },
    { d: 'M8.2 3.6c0 4.2 3.8 5 3.8 8.4s-3.8 4.2-3.8 8.4M15.8 3.6c0 4.2-3.8 5-3.8 8.4s3.8 4.2 3.8 8.4' },
  ],
  sincronizada: [
    { d: 'M4.6 12.8l4.6 4.4L19.4 6.8' },
  ],
  corregir: [
    { d: 'M15.2 4.6l4.2 4.2L9 19.2H4.8V15Z' },
    { d: 'M13 6.8l4.2 4.2', tenue: true },
  ],
  cancelada: [
    { d: 'M12 3.2a8.8 8.8 0 1 0 0 17.6 8.8 8.8 0 0 0 0-17.6Z' },
    { d: 'M8.8 8.8l6.4 6.4M15.2 8.8l-6.4 6.4' },
  ],
  sinRed: [
    { d: 'M7 18.4h9.8a3.8 3.8 0 0 0 .6-7.6A5.4 5.4 0 0 0 7 12a3.2 3.2 0 0 0 0 6.4Z' },
    { d: 'M4 4l16 16' },
  ],
  // ── Itinerario y reseñas ──
  itinerario: [
    // libreta con tres paradas unidas por una ruta punteada
    { d: 'M6.4 3.6h11.2c1 0 1.8.8 1.8 1.8v13.2c0 1-.8 1.8-1.8 1.8H6.4c-1 0-1.8-.8-1.8-1.8V5.4c0-1 .8-1.8 1.8-1.8Z' },
    { d: 'M8.6 8.2v7.6', punteado: true },
    { d: 'M8.6 6.8a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6ZM8.6 14.6a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6Z', relleno: true },
    { d: 'M11.8 8.1h4.4M11.8 15.9h4.4M11.8 12h3', tenue: true },
  ],
  agregar: [
    { d: 'M12 3.2a8.8 8.8 0 1 0 0 17.6 8.8 8.8 0 0 0 0-17.6Z' },
    { d: 'M12 8.2v7.6M8.2 12h7.6' },
  ],
  quitar: [
    // papelera
    { d: 'M4.6 6.6h14.8M9.6 6.6V4.8c0-.6.4-1 1-1h2.8c.6 0 1 .4 1 1v1.8' },
    { d: 'M6.4 6.6l.9 12.2c.1 1 .9 1.6 1.8 1.6h5.8c.9 0 1.7-.7 1.8-1.6l.9-12.2' },
    { d: 'M10.2 10.4v6M13.8 10.4v6', tenue: true },
  ],
  reordenar: [
    // asa de arrastre: dos columnas de puntos
    {
      d: 'M9 5.2a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6ZM15 5.2a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6ZM9 10.7a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6ZM15 10.7a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6ZM9 16.2a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6ZM15 16.2a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6Z',
      relleno: true,
    },
  ],
  resena: [
    // globo de diálogo con una pepita
    { d: 'M5.6 4.4h12.8c1.2 0 2.2 1 2.2 2.2v8c0 1.2-1 2.2-2.2 2.2H11l-4.4 3.4v-3.4h-1c-1.2 0-2.2-1-2.2-2.2v-8c0-1.2 1-2.2 2.2-2.2Z' },
    { d: 'M12 7.6l2.2 3-2.2 3-2.2-3Z', relleno: true },
  ],
  alerta: [
    { d: 'M12 3.6 21 19.4H3Z' },
    { d: 'M12 9.6v4.4' },
    { d: 'M12 16.3a.9.9 0 1 0 0 1.8.9.9 0 0 0 0-1.8Z', relleno: true },
  ],
} satisfies Record<string, Trazo[]>;

export type NombreIcono = keyof typeof ICONOS;
export const NOMBRES_ICONOS = Object.keys(ICONOS) as NombreIcono[];
