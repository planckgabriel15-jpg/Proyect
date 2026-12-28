// =============================================================
// pizarra.js
// Editar el perfil DIRECTAMENTE sobre el dibujo 2D (arrastrar un pliegue, estirar una punta,
// trazar un tramo nuevo). Puro: recibe el perfil y un punto en cm, devuelve un perfil nuevo.
//
// Regla para que las medidas queden "de taller" y no con decimales raros: al arrastrar un punto
// cambia UN SOLO TRAMO (el que termina en ese punto) y el resto de la pieza lo acompaña sin
// deformarse. Las demás medidas no se tocan.
//
// Vértices: 0 = inicio del tramo 1; k = final del tramo k (el pliegue entre el k y el k+1).
// =============================================================

import { redondear } from './numeros.js';
import { calcularGeometria, diferenciaDeAngulos, nombreDeDireccion, normalizarGrados, esDobladillo } from './geometria.js';
import { copiarPerfil, crearTramo } from './perfil.js';

/** Pasos del imán para la medida (cm). Con Mayúsculas apretada se usa el último y 1° de ángulo. */
export const PASOS_IMAN = [1, 0.5, 0.1];
export const MEDIDA_MINIMA_CM = 0.5;
/** Pliegues más cerrados o más abiertos que esto no se proponen al arrastrar (se escriben a mano). */
const GIRO_MINIMO = 5;
const GIRO_MAXIMO = 175;

const enPaso = (valor, paso) => redondear(Math.round(valor / paso) * paso, 4);
const gradosEntre = (a, b) => normalizarGrados((Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI);
const giroPosible = (giro) => Math.abs(giro) >= GIRO_MINIMO && Math.abs(giro) <= GIRO_MAXIMO;

/** El giro entre dos direcciones, escrito como pliegue: ángulo interior y sentido. */
export function plieguePara(direccionAntes, direccionDespues) {
  const giro = diferenciaDeAngulos(direccionAntes, direccionDespues);
  return { anguloPliegue: redondear(180 - Math.abs(giro), 1), sentido: giro >= 0 ? 'izquierda' : 'derecha' };
}

/** ¿La dirección del tramo está atada a un dobladillo? (vuelve sobre el de al lado: solo cambia la medida) */
export function direccionFija(tramos, indice) {
  return esDobladillo(tramos[indice]) || esDobladillo(tramos[indice + 1])
    || (indice === 1 && esDobladillo(tramos[0]));
}

/**
 * La mejor dirección para un tramo cerca de `deseada`.
 * Prueba los múltiplos del paso (medidos desde el tramo de al lado) y la dirección que ya tenía:
 * si solo se quiere alargar un tramo a 97°, no se le cambia el ángulo a 90° sin querer.
 */
function acomodarDireccion(deseada, { antes = null, despues = null, actual = null, paso }) {
  const base = antes ?? despues ?? 0;
  const candidatas = [];
  for (let g = 0; g < 360; g += paso) candidatas.push(normalizarGrados(base + g));
  const sirven = candidatas.filter((d) => (antes === null || giroPosible(diferenciaDeAngulos(antes, d)))
    && (despues === null || giroPosible(diferenciaDeAngulos(d, despues))));
  if (actual !== null) sirven.push(actual);
  if (!sirven.length) return actual ?? deseada;
  return sirven.reduce((mejor, d) => (Math.abs(diferenciaDeAngulos(d, deseada)) < Math.abs(diferenciaDeAngulos(mejor, deseada)) - 1e-6 ? d : mejor));
}

/** Los pasos de imán según lo elegido: fino = 0,1 cm y 1°. */
export function pasosDelIman(config, { pasoCm = null, fino = false } = {}) {
  if (fino) return { cm: PASOS_IMAN[PASOS_IMAN.length - 1], grados: 1 };
  return { cm: pasoCm || config.dibujo.imanCuadriculaCm, grados: config.dibujo.imanAnguloGrados };
}

/**
 * Mueve un vértice hasta `destino` (cm, en las coordenadas de calcularGeometria del perfil recibido).
 * @param {object} perfil
 * @param {number} vertice  0 = inicio; k = final del tramo k
 * @param {{x: number, y: number}} destino
 * @param {object} config
 * @param {{pasoCm?: number, fino?: boolean}} [iman]
 * @returns {{perfil: object, indice: number}} el perfil nuevo y el tramo que cambió
 */
export function moverVertice(perfil, vertice, destino, config, iman = {}) {
  const nuevo = copiarPerfil(perfil);
  const { segmentos } = calcularGeometria(perfil, config);
  if (!segmentos.length) return { perfil: nuevo, indice: 0 };
  const indice = Math.max(0, Math.min(segmentos.length, vertice) - 1);
  const segmento = segmentos[indice];
  const pasos = pasosDelIman(config, iman);
  // El vértice 0 arrastra el inicio: queda quieto el final del tramo 1.
  const [desde, hasta] = vertice === 0 ? [destino, segmento.fin] : [segmento.inicio, destino];

  const antes = indice > 0 ? segmentos[indice - 1].direccion : null;
  const despues = segmentos[indice + 1]?.direccion ?? null;
  const deseada = gradosEntre(desde, hasta);
  const fija = direccionFija(nuevo.tramos, indice);
  const direccion = fija ? segmento.direccion
    : acomodarDireccion(deseada, { antes, despues, actual: segmento.direccion, paso: pasos.grados });

  // La medida es lo que avanzó el puntero EN esa dirección (no la distancia en diagonal).
  const radianes = (direccion * Math.PI) / 180;
  const avance = (hasta.x - desde.x) * Math.cos(radianes) + (hasta.y - desde.y) * Math.sin(radianes);
  nuevo.tramos[indice].medidaCm = Math.max(MEDIDA_MINIMA_CM, enPaso(avance, pasos.cm));

  if (!fija && direccion !== segmento.direccion) {
    if (indice === 0) nuevo.direccionInicial = nombreDeDireccion(direccion);
    else Object.assign(nuevo.tramos[indice], plieguePara(antes, direccion));
    // El tramo siguiente conserva su dirección en el dibujo: cambia el ángulo del pliegue entre los dos.
    if (despues !== null) Object.assign(nuevo.tramos[indice + 1], plieguePara(direccion, despues));
  }
  return { perfil: nuevo, indice };
}

/**
 * Traza un tramo nuevo desde una punta de la pieza hasta `destino`.
 * Con el perfil vacío, `destino` se mide desde el punto de arranque (0, 0).
 * @param {'inicio'|'fin'} extremo
 * @returns {{perfil: object, indice: number}|null} null si el punto está pegado a la punta (no hay tramo)
 */
export function trazarTramo(perfil, extremo, destino, config, iman = {}) {
  const nuevo = copiarPerfil(perfil);
  const { segmentos } = calcularGeometria(perfil, config);
  const pasos = pasosDelIman(config, iman);

  if (!segmentos.length) {
    const largo = enPaso(Math.hypot(destino.x, destino.y), pasos.cm);
    if (largo < MEDIDA_MINIMA_CM) return null;
    const direccion = enPaso(gradosEntre({ x: 0, y: 0 }, destino), pasos.grados);
    nuevo.direccionInicial = nombreDeDireccion(direccion);
    nuevo.tramos = [crearTramo({ medidaCm: largo })];
    return { perfil: nuevo, indice: 0 };
  }

  const alFinal = extremo !== 'inicio';
  if (!puntaLibre(perfil, extremo)) return null;
  const vecino = alFinal ? segmentos[segmentos.length - 1] : segmentos[0];
  const punta = alFinal ? vecino.fin : vecino.inicio;
  const [desde, hasta] = alFinal ? [punta, destino] : [destino, punta];
  const direccion = acomodarDireccion(gradosEntre(desde, hasta), {
    antes: alFinal ? vecino.direccion : null, despues: alFinal ? null : vecino.direccion, paso: pasos.grados,
  });
  const radianes = (direccion * Math.PI) / 180;
  const largo = enPaso((hasta.x - desde.x) * Math.cos(radianes) + (hasta.y - desde.y) * Math.sin(radianes), pasos.cm);
  if (largo < MEDIDA_MINIMA_CM) return null;

  if (alFinal) {
    nuevo.tramos.push(crearTramo({ medidaCm: largo, ...plieguePara(vecino.direccion, direccion) }));
    return { perfil: nuevo, indice: nuevo.tramos.length - 1 };
  }
  // Al principio: el tramo nuevo pasa a ser el 1 y el pliegue queda en el que era el primero.
  Object.assign(nuevo.tramos[0], plieguePara(direccion, vecino.direccion));
  nuevo.tramos.unshift(crearTramo({ medidaCm: largo }));
  nuevo.direccionInicial = nombreDeDireccion(direccion);
  return { perfil: nuevo, indice: 0 };
}

/** ¿Se puede seguir la pieza desde esa punta? (un dobladillo es siempre una punta terminada) */
export function puntaLibre(perfil, extremo) {
  const { tramos } = perfil;
  return !tramos.length || !esDobladillo(extremo === 'inicio' ? tramos[0] : tramos[tramos.length - 1]);
}

/** Dobla para el otro lado: cambia el sentido del pliegue con el que arranca el tramo. */
export function invertirPliegue(perfil, indice) {
  const nuevo = copiarPerfil(perfil);
  const tramo = nuevo.tramos[indice];
  if (!tramo || indice === 0) return nuevo;
  tramo.sentido = tramo.sentido === 'derecha' ? 'izquierda' : 'derecha';
  return nuevo;
}
