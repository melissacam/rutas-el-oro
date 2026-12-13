/** Conversión entre ISO (API, UTC) y el valor de <input type="datetime-local"> (hora local del teléfono). */

function dos(n: number): string {
  return String(n).padStart(2, '0');
}

export function aValorLocal(iso: string | Date): string {
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}T${dos(d.getHours())}:${dos(d.getMinutes())}`;
}

/** null si el valor está vacío o no es una fecha válida. */
export function deValorLocal(valor: string | null | undefined): Date | null {
  if (!valor) return null;
  const d = new Date(valor);
  return Number.isNaN(d.getTime()) ? null : d;
}
