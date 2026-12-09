// =============================================================
// vistaCortada.js
// "Vista cortada" (como en los planos: la pieza se corta y se muestran
// solo las partes que importan). Un plegado muy largo (una canaleta de
// 6 m con un perfil de 15 cm) en 3D queda como un palito y no se ven las
// tapas ni las boquetas. Con la vista cortada se ven:
//   - las dos puntas (con sus tapas),
//   - cada boqueta del fondo, cada corte y cada unión del empalme,
// y el largo que no tiene nada (siempre igual) se reemplaza por un corte
// angosto con el texto de cuánto se sacó. Las cotas siguen diciendo las
// medidas REALES.
//
// Solo arma el plan (qué tramos del largo se ven y cómo se corren): el 3D lo
// aplica en vistas3d/vistaCortada3d.js. No cambia nada de lo que se fabrica.
// =============================================================

import { leerNumero } from './numeros.js';
import { calcularGeometria, calcularLimites } from './geometria.js';
import { tienePendiente, perfilFinal } from './pendiente.js';
import { huellaDeCorte } from './cortes.js';
import { huellaDeBoqueta, normalizarBoqueta } from './accesoriosCanaleta.js';
import { tramosDeChapa, posicionesDeUniones } from './empalme.js';

/** Valores por defecto (se pueden cambiar en config.json → vistaCortada). */
export const VISTA_CORTADA_POR_DEFECTO = {
  // Se corta si el largo es más de N veces el lado mayor del perfil.
  desdeVecesElPerfil: 8,
  // Cuánto se ve alrededor de cada cosa importante: N veces el lado mayor del perfil (con un mínimo).
  margenVecesElPerfil: 1.5,
  margenMinimoCm: 15,
  // Ancho del corte en el dibujo: N veces el lado mayor del perfil (con un mínimo).
  huecoVecesElPerfil: 0.8,
  huecoMinimoCm: 8,
};

/** Lado mayor del perfil (ancho o alto), en cm. */
export function ladoDelPerfil(renglon, config) {
  if (!renglon?.perfil?.tramos?.length) return 0;
  const puntos = calcularGeometria(renglon.perfil, config).puntos
    .concat(tienePendiente(renglon) ? calcularGeometria(perfilFinal(renglon.perfil), config).puntos : []);
  const limites = calcularLimites(puntos);
  return Math.max(limites.ancho, limites.alto);
}

/** Posiciones (a lo largo, desde la punta izquierda) de las cosas que hay que ver, con su medio ancho. */
export function puntosImportantes(renglon, config) {
  const largo = leerNumero(renglon.largoCm);
  const puntos = [{ z: 0, medio: 0, que: 'punta izquierda' }, { z: largo, medio: 0, que: 'punta derecha' }];
  for (const original of renglon.accesorios?.boquetas || []) {
    const b = normalizarBoqueta(original, config);
    if (b.ubicacion !== 'fondo') continue;
    const huella = huellaDeBoqueta(b);
    const medio = huella.forma === 'circulo' ? huella.diametro / 2 : huella.alto / 2;
    puntos.push({ z: leerNumero(b.posicionCm) || 0, medio: Number.isFinite(medio) ? medio : 0, que: 'boqueta' });
  }
  for (const corte of renglon.cortes || []) {
    const huella = huellaDeCorte(corte);
    const medio = huella.forma === 'circulo' ? huella.diametro / 2 : huella.alto / 2;
    puntos.push({ z: leerNumero(corte.posicionCm) || 0, medio: Number.isFinite(medio) ? medio : 0, que: 'corte' });
  }
  const tramos = tramosDeChapa(renglon, config);
  if (tramos.length > 1) {
    for (const z of posicionesDeUniones(tramos, config.empalme?.solapeCm ?? 0)) puntos.push({ z, medio: 0, que: 'unión' });
  }
  return puntos
    .map((p) => ({ ...p, z: Math.min(Math.max(p.z, 0), largo) }))
    .sort((a, b) => a.z - b.z);
}

/**
 * @returns {null | {
 *   largoCm, largoMostradoCm,
 *   ventanas: Array<{desde, hasta, corrimiento}>,   // tramos que se ven (cm reales); se dibujan en z - corrimiento
 *   huecos: Array<{desde, hasta, ocultoCm, mostradoDesde, mostradoHasta}>,
 *   aMostrado: (z) => number,
 * }}  null = no hace falta cortar
 */
export function planearVistaCortada(renglon, config) {
  if (renglon?.tipoPieza !== 'plegada' || renglon.usaLargo === false) return null;
  const largo = leerNumero(renglon.largoCm);
  const lado = ladoDelPerfil(renglon, config);
  if (!(largo > 0) || !(lado > 0)) return null;
  const opciones = { ...VISTA_CORTADA_POR_DEFECTO, ...(config?.vistaCortada || {}) };
  if (largo <= opciones.desdeVecesElPerfil * lado) return null;

  const margen = Math.max(opciones.margenVecesElPerfil * lado, opciones.margenMinimoCm);
  const hueco = Math.max(opciones.huecoVecesElPerfil * lado, opciones.huecoMinimoCm);

  // Tramos que se ven: alrededor de cada punto importante, juntando los que se tocan.
  const tramosVistos = [];
  for (const p of puntosImportantes(renglon, config)) {
    const desde = Math.max(0, p.z - p.medio - margen);
    const hasta = Math.min(largo, p.z + p.medio + margen);
    const ultimo = tramosVistos[tramosVistos.length - 1];
    // Si lo que queda entre dos tramos es poco (menos de 3 cortes de ancho), no vale la pena cortar.
    if (ultimo && desde - ultimo.hasta < 3 * hueco) ultimo.hasta = Math.max(ultimo.hasta, hasta);
    else tramosVistos.push({ desde, hasta });
  }
  if (tramosVistos.length < 2) return null;

  const ventanas = [];
  const huecos = [];
  let corrimiento = 0;
  tramosVistos.forEach((t, i) => {
    if (i > 0) {
      const anterior = tramosVistos[i - 1];
      const ocultoCm = t.desde - anterior.hasta;
      const mostradoDesde = anterior.hasta - corrimiento;
      corrimiento += ocultoCm - hueco;
      huecos.push({ desde: anterior.hasta, hasta: t.desde, ocultoCm, mostradoDesde, mostradoHasta: t.desde - corrimiento });
    }
    ventanas.push({ desde: t.desde, hasta: t.hasta, corrimiento });
  });

  const aMostrado = (z) => {
    for (const v of ventanas) if (z >= v.desde - 1e-6 && z <= v.hasta + 1e-6) return z - v.corrimiento;
    for (const h of huecos) {
      if (z > h.desde && z < h.hasta) return h.mostradoDesde + ((z - h.desde) / h.ocultoCm) * (h.mostradoHasta - h.mostradoDesde);
    }
    if (z < 0) return z;
    return z - ventanas[ventanas.length - 1].corrimiento; // pasado el largo (cotas, tapas)
  };

  return { largoCm: largo, largoMostradoCm: aMostrado(largo), ventanas, huecos, aMostrado };
}
