import { Pipe, PipeTransform } from '@angular/core';
import { NombreIcono, ICONOS } from './icono/iconos';

const ZONA = 'America/Guayaquil';

const FORMATOS = {
  corta: new Intl.DateTimeFormat('es-EC', { weekday: 'short', day: 'numeric', month: 'short', timeZone: ZONA }),
  hora: new Intl.DateTimeFormat('es-EC', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: ZONA }),
  larga: new Intl.DateTimeFormat('es-EC', { weekday: 'long', day: 'numeric', month: 'long', timeZone: ZONA }),
  completa: new Intl.DateTimeFormat('es-EC', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: ZONA,
  }),
} as const;

export type FormatoFecha = keyof typeof FORMATOS | 'cortaHora';

export function formatearFecha(iso: string | Date | null | undefined, formato: FormatoFecha = 'corta'): string {
  if (!iso) return '—';
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return '—';
  if (formato === 'cortaHora') return `${limpiar(FORMATOS.corta.format(d))} · ${FORMATOS.hora.format(d)}`;
  return limpiar(FORMATOS[formato].format(d));
}

/** "sáb, 20 dic" → "Sáb 20 dic" */
function limpiar(s: string): string {
  const t = s.replace(/\./g, '').replace(',', '');
  return t.charAt(0).toUpperCase() + t.slice(1);
}

@Pipe({ name: 'fecha', standalone: true })
export class FechaPipe implements PipeTransform {
  transform(v: string | Date | null | undefined, formato: FormatoFecha = 'corta'): string {
    return formatearFecha(v, formato);
  }
}

/** "4.6" → "4,6" (coma decimal en Ecuador). */
export function decimal(n: number, digitos = 1): string {
  return n.toLocaleString('es-EC', { minimumFractionDigits: digitos, maximumFractionDigits: digitos });
}

export function cupos(n: number): string {
  return n === 1 ? '1 cupo' : `${n} cupos`;
}

/** El icono de la categoría viene de la API: solo se acepta si existe en el set propio. */
export function iconoDeCategoria(icono: string | null | undefined): NombreIcono {
  return icono && icono in ICONOS ? (icono as NombreIcono) : 'brujula';
}

/** Tono de portada por categoría (sin fotos se ilustra con la paleta). */
export function tonoDeCategoria(slug: string | null | undefined): 'costa' | 'patrimonio' | 'bosque' | 'oro' | 'cacao' | 'altura' {
  switch (slug) {
    case 'playa-y-manglar':
      return 'costa';
    case 'patrimonio':
      return 'patrimonio';
    case 'naturaleza-y-bosque':
      return 'bosque';
    case 'mineria-y-oro':
      return 'oro';
    case 'gastronomia':
      return 'cacao';
    default:
      return 'altura';
  }
}
