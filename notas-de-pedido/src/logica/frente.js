// =============================================================
// frente.js
// FRENTE de la canaleta: el lado que se ve desde la calle (o desde donde
// la mira el cliente). Sirve para decir cuál es la punta IZQUIERDA y cuál
// la DERECHA: se mira la canaleta de frente y la izquierda es la de la
// mano izquierda. Importa sobre todo cuando lleva una sola tapa, o una
// boqueta en una tapa, o tapas distintas en cada punta.
//
// renglon.frente = de qué lado del DIBUJO 2D del perfil está el frente:
//   'izquierda' | 'derecha'. Sin dato = 'izquierda' (es lo que el 3D
//   mostraba antes de que existiera este dato).
//
// En el 3D la pieza se arma siempre con el frente hacia -X (la vista
// "lateral" mira desde el frente) y la punta izquierda en Z = 0. Si el frente
// está a la DERECHA del dibujo, el perfil se espeja para el 3D: es la misma
// canaleta vista desde la otra punta (no cambia nada de lo que se fabrica).
// =============================================================

import { espejarPerfil } from './perfil.js';
import { leerNumero } from './numeros.js';

export const LADOS_FRENTE = ['izquierda', 'derecha'];

export const TEXTO_IZQUIERDA_DERECHA = 'Izquierda y derecha: mirando la canaleta de frente';

/** ¿Este renglón tiene frente? (las canaletas: las que llevan tapas y boquetas) */
export function llevaFrente(renglon) {
  return renglon?.tipoPieza === 'plegada' && Boolean(renglon.accesorios);
}

/** Lado del dibujo 2D donde está el frente ('izquierda' | 'derecha'). */
export function frenteDe(renglon) {
  return renglon?.frente === 'derecha' ? 'derecha' : 'izquierda';
}

export function otroLado(lado) {
  return lado === 'derecha' ? 'izquierda' : 'derecha';
}

/** ¿Importa el frente para fabricar? Sí cuando las dos puntas no son iguales. */
export function frenteImporta(renglon) {
  if (!llevaFrente(renglon)) return false;
  const acc = renglon.accesorios;
  const tapaI = acc.tapaIzquierda || 'ninguna';
  const tapaD = acc.tapaDerecha || 'ninguna';
  if (tapaI !== tapaD) return true;
  if (JSON.stringify(acc.tapaIzquierdaMedidas || null) !== JSON.stringify(acc.tapaDerechaMedidas || null)) return true;
  return (acc.boquetas || []).some((b) => b.ubicacion === 'tapaIzquierda' || b.ubicacion === 'tapaDerecha' || (b.ubicacion || 'fondo') === 'fondo');
}

/**
 * Copia del renglón tal como se arma en 3D: con el frente hacia -X.
 * Si el frente ya está a la izquierda del dibujo devuelve el mismo renglón.
 */
export function renglonParaEl3d(renglon) {
  if (!llevaFrente(renglon) || frenteDe(renglon) !== 'derecha' || !renglon.perfil?.tramos?.length) return renglon;
  const copia = JSON.parse(JSON.stringify(renglon));
  copia.perfil = espejarPerfil(copia.perfil);
  const acc = copia.accesorios;
  for (const campo of ['tapaIzquierdaMedidas', 'tapaDerechaMedidas']) {
    if (acc[campo]?.perfil?.tramos?.length) acc[campo].perfil = espejarPerfil(acc[campo].perfil);
  }
  // El corrimiento de una boqueta en una tapa se mide en el dibujo ("+ derecha"): al espejar cambia de signo.
  for (const b of acc.boquetas || []) {
    if (leerNumero(b.desplazamientoCm)) b.desplazamientoCm = -leerNumero(b.desplazamientoCm);
  }
  copia.frente = 'izquierda';
  return copia;
}
