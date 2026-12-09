// =============================================================
// dias.js
// Fechas en días hábiles ('aaaa-mm-dd', hora local). Puro, sin navegador.
// Lo usan producción (plazos, asignación) y el láser (demora de la orden).
// =============================================================

/** 'aaaa-mm-dd' de una fecha (hora local). */
export function diaDe(fecha) {
  const f = fecha instanceof Date ? fecha : new Date(fecha);
  return `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`;
}

export function fechaLocal(dia) {
  const [a, m, d] = dia.split('-').map(Number);
  return new Date(a, m - 1, d);
}

export function esHabil(dia, diasHabiles = [1, 2, 3, 4, 5]) {
  return diasHabiles.includes(fechaLocal(dia).getDay());
}

/** Suma n días hábiles a 'aaaa-mm-dd' (n = 0 → el mismo día si es hábil, si no el siguiente). */
export function sumarDiasHabiles(dia, n, diasHabiles = [1, 2, 3, 4, 5]) {
  const f = fechaLocal(dia);
  while (!diasHabiles.includes(f.getDay())) f.setDate(f.getDate() + 1);
  let quedan = n;
  while (quedan > 0) {
    f.setDate(f.getDate() + 1);
    if (diasHabiles.includes(f.getDay())) quedan -= 1;
  }
  return diaDe(f);
}

