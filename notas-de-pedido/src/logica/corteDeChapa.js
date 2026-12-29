// =============================================================
// corteDeChapa.js
// PLAN DE CORTE: de dónde sale cada tira de una nota (de un recorte guardado o de una chapa
// nueva) y qué recortes quedan.
//
// La guillotina corta de lado a lado, así que cada corte parte un rectángulo en dos. El plan
// hace lo mismo que el operario:
//   1) ordena las piezas de la más ancha a la más angosta (First Fit Decreasing);
//   2) cada pieza va al sobrante donde mejor entra (el que menos chapa deja): primero los
//      recortes del depósito, después lo que queda de las chapas ya abiertas;
//   3) si no entra en ninguno, abre una chapa nueva;
//   4) lo que queda se parte en dos: la tira del costado (a todo el largo) y la punta.
// Es una regla rápida, no el óptimo matemático (el problema exacto es NP-difícil).
// Fuentes: docs/REFERENCIAS.md → sección 6. Puro: se prueba con node --test.
// =============================================================

import { redondear } from './numeros.js';

const TOL = 1e-6;
const area = (r) => r.anchoCm * r.largoCm;

/** ¿La pieza entra en el rectángulo? Devuelve cómo ({anchoCm, largoCm} ya girada si hace falta) o null. */
export function entraEn(pieza, rect, permitirGirar = true) {
  if (pieza.anchoCm <= rect.anchoCm + TOL && pieza.largoCm <= rect.largoCm + TOL) return { anchoCm: pieza.anchoCm, largoCm: pieza.largoCm, girada: false };
  if (permitirGirar && pieza.largoCm <= rect.anchoCm + TOL && pieza.anchoCm <= rect.largoCm + TOL) return { anchoCm: pieza.largoCm, largoCm: pieza.anchoCm, girada: true };
  return null;
}

/** ¿Vale la pena guardar este sobrante? */
export function esAprovechable(rect, reglas) {
  return Math.min(rect.anchoCm, rect.largoCm) >= reglas.anchoMinimoCm - TOL
    && Math.max(rect.anchoCm, rect.largoCm) >= reglas.largoMinimoCm - TOL;
}

/** Los dos sobrantes de cortar la pieza: la tira del costado a todo el largo y la punta. */
function partir(rect, puesta) {
  return [
    { anchoCm: redondear(rect.anchoCm - puesta.anchoCm, 3), largoCm: rect.largoCm },
    { anchoCm: puesta.anchoCm, largoCm: redondear(rect.largoCm - puesta.largoCm, 3) },
  ].filter((r) => r.anchoCm > TOL && r.largoCm > TOL).map((r) => ({ ...r, origen: rect.origen }));
}

/**
 * @param {Array<{ref, anchoCm, largoCm, cantidad}>} piezas  todas del mismo material, calibre y color
 * @param {Array<{id, anchoCm, largoCm}>} recortes  disponibles de esa misma chapa
 * @param {{anchoChapaCm, largoChapaCm, margenCm, recortes: {anchoMinimoCm, largoMinimoCm, permitirGirar, maximoPiezasPorPlan}}} opciones
 * @returns {{chapas: number, origenes: Array<{tipo: 'recorte'|'chapa', id, anchoCm, largoCm, piezas: Array}>,
 *   recortesUsados: string[], recortesNuevos: Array<{anchoCm, largoCm, origen}>, desperdicioM2: number,
 *   utilM2: number, estimado: boolean}}
 */
export function planificarCorte(piezas, recortes, opciones) {
  const { anchoChapaCm, largoChapaCm, margenCm = 0, recortes: reglas } = opciones;
  const utiles = piezas.flatMap((p) => dividirAncho(p, anchoChapaCm, margenCm)).filter((p) => p.anchoCm > 0 && p.largoCm > 0 && p.cantidad > 0);
  const utilM2 = redondear(utiles.reduce((s, p) => s + area(p) * p.cantidad, 0) / 10000, 4);
  const total = utiles.reduce((s, p) => s + p.cantidad, 0);
  const chapaM2 = (anchoChapaCm * largoChapaCm) / 10000;

  // Pedidos enormes: se estima por superficie de tiras, sin recortes (no congela la pantalla).
  if (total > reglas.maximoPiezasPorPlan) {
    const chapas = Math.ceil(utiles.reduce((s, p) => s + p.cantidad / porChapa(p, anchoChapaCm - margenCm, anchoChapaCm, largoChapaCm), 0) - TOL);
    return { chapas, origenes: [], recortesUsados: [], recortesNuevos: [], desperdicioM2: redondear(chapas * chapaM2 - utilM2, 4), utilM2, estimado: true };
  }

  const sueltas = utiles.flatMap((p) => Array.from({ length: p.cantidad }, () => ({ ref: p.ref, anchoCm: p.anchoCm, largoCm: p.largoCm })))
    .sort((a, b) => b.anchoCm - a.anchoCm || b.largoCm - a.largoCm);
  const origenes = [];
  const enRecortes = recortes.map((r) => ({ anchoCm: r.anchoCm, largoCm: r.largoCm, origen: { tipo: 'recorte', id: r.id, anchoCm: r.anchoCm, largoCm: r.largoCm, piezas: [] } }));
  const enChapas = [];
  let chapas = 0;

  const mejor = (lista, pieza) => {
    let elegido = null;
    lista.forEach((rect, i) => {
      const puesta = entraEn(pieza, rect, reglas.permitirGirar);
      if (!puesta) return;
      const sobra = area(rect) - area(pieza);
      if (!elegido || sobra < elegido.sobra - TOL) elegido = { i, puesta, sobra };
    });
    return elegido;
  };

  for (const pieza of sueltas) {
    let lista = enRecortes;
    let elegido = mejor(enRecortes, pieza);
    if (!elegido) { lista = enChapas; elegido = mejor(enChapas, pieza); }
    if (!elegido) {
      chapas += 1;
      const ancho = pieza.anchoCm > anchoChapaCm - margenCm ? anchoChapaCm : anchoChapaCm - margenCm;
      enChapas.push({ anchoCm: ancho, largoCm: largoChapaCm, origen: { tipo: 'chapa', id: chapas, anchoCm: anchoChapaCm, largoCm: largoChapaCm, piezas: [] } });
      elegido = mejor(enChapas, pieza);
      if (!elegido) { enChapas.pop(); chapas -= 1; continue; } // no entra ni en una chapa entera (la validación ya lo avisa)
    }
    const [rect] = lista.splice(elegido.i, 1);
    if (!rect.origen.piezas.length) origenes.push(rect.origen);
    const igual = rect.origen.piezas.find((p) => p.ref === pieza.ref && p.anchoCm === pieza.anchoCm && p.largoCm === pieza.largoCm);
    if (igual) igual.cantidad += 1;
    else rect.origen.piezas.push({ ref: pieza.ref, anchoCm: pieza.anchoCm, largoCm: pieza.largoCm, cantidad: 1 });
    lista.push(...partir(rect, elegido.puesta));
  }

  const sobrantes = [...enRecortes, ...enChapas].filter((r) => r.origen.piezas.length);
  const recortesNuevos = sobrantes.filter((r) => esAprovechable(r, reglas))
    .map((r) => ({ anchoCm: redondear(Math.min(r.anchoCm, r.largoCm), 1), largoCm: redondear(Math.max(r.anchoCm, r.largoCm), 1), origen: { tipo: r.origen.tipo, id: r.origen.id } }));
  const entraM2 = origenes.reduce((s, o) => s + area(o), 0) / 10000;
  const guardaM2 = recortesNuevos.reduce((s, r) => s + area(r), 0) / 10000;
  return {
    chapas, origenes, recortesNuevos,
    recortesUsados: origenes.filter((o) => o.tipo === 'recorte').map((o) => o.id),
    desperdicioM2: redondear(Math.max(0, entraM2 - guardaM2 - utilM2), 4), utilM2, estimado: false,
  };
}

/** Un desarrollo más ancho que la chapa se arma con dos o más tiras soldadas a lo largo. */
function dividirAncho(pieza, anchoChapaCm, margenCm) {
  if (pieza.anchoCm <= anchoChapaCm + TOL) return [pieza];
  const tira = anchoChapaCm - margenCm;
  const enteras = Math.floor(pieza.anchoCm / tira + TOL);
  const resto = redondear(pieza.anchoCm - enteras * tira, 2);
  return [{ ...pieza, anchoCm: tira, cantidad: pieza.cantidad * enteras }, { ...pieza, anchoCm: resto }];
}

const porChapa = (p, anchoUtil, anchoChapa, largo) => Math.max(1, Math.floor((p.anchoCm > anchoUtil ? anchoChapa : anchoUtil) / p.anchoCm + TOL)) * Math.max(1, Math.floor(largo / p.largoCm + TOL));
