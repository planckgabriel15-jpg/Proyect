// =============================================================
// croquisSvg.js
// Dibuja el CROQUIS a mano de un trabajo especial (gabinete, tapa cielo, replegado, ramal…),
// como el vendedor lo dibuja hoy en el talonario. Puro: recibe los trazos y devuelve SVG en texto.
//
// renglon.croquis = { ancho, alto, escalaCm, trazos: [...] } con coordenadas en "puntos" del lienzo:
//   { tipo: 'lapiz',   puntos: [[x, y], …] }                trazo a mano alzada
//   { tipo: 'linea',   puntos: [[x1, y1], [x2, y2]] }        línea recta
//   { tipo: 'oculta',  puntos: [[x1, y1], [x2, y2]] }        línea cortada (lo que queda atrás o un pliegue)
//   { tipo: 'plegado', puntos: [[x, y], …] }                 chapa plegada vista de punta (línea gruesa)
//   { tipo: 'rect',    puntos: [[x1, y1], [x2, y2]] }        rectángulo (dos esquinas)
//   { tipo: 'circulo', puntos: [[cx, cy], [x, y]] }          círculo (centro y un punto del borde)
//   { tipo: 'elipse',  puntos: [[x1, y1], [x2, y2]] }        círculo en perspectiva (dos esquinas)
//   { tipo: 'arco',    puntos: [[x1, y1], [x2, y2], [x3, y3]] }  curva que pasa por los tres puntos
//   { tipo: 'cota',    puntos: [[x1, y1], [x2, y2]], texto, auto, diametro }  medida (auto = la mide a escala)
//   { tipo: 'flecha',  puntos: [[x1, y1], [x2, y2]] }        señala algo (la punta va en el segundo punto)
//   { tipo: 'texto',   puntos: [[x, y]], texto }             nota escrita
// `grupo` une los trazos de una forma (se eligen y se mueven juntos). `escalaCm`: cm por cuadradito.
// Todo en negro: se imprime bien en blanco y negro.
// =============================================================

import { escaparTexto } from './perfilSvg.js';
import { textoDeCota, posicionDelNumero, cajaDe, ESCALAS_CM } from '../logica/tablero.js';

export const TIPOS_DE_TRAZO = ['lapiz', 'linea', 'oculta', 'plegado', 'rect', 'circulo', 'elipse', 'arco', 'cota', 'flecha', 'texto'];
export const LIENZO = { ancho: 800, alto: 500 };
/** Tope de puntos guardados (todo el croquis), para no llenar el navegador. */
export const MAXIMO_PUNTOS = 6000;

const r1 = (n) => Math.round(n * 10) / 10;
const numero = (n) => (Number.isFinite(Number(n)) ? Number(n) : null);

/** Deja solo trazos con datos válidos (lo guardado puede venir de cualquier lado). */
export function limpiarCroquis(croquis) {
  if (!croquis || !Array.isArray(croquis.trazos)) return { ...LIENZO, trazos: [] };
  const ancho = numero(croquis.ancho) || LIENZO.ancho;
  const alto = numero(croquis.alto) || LIENZO.alto;
  const dentro = (p) => Array.isArray(p) && p.length === 2 && numero(p[0]) !== null && numero(p[1]) !== null;
  const escalaCm = ESCALAS_CM.includes(Number(croquis.escalaCm)) ? { escalaCm: Number(croquis.escalaCm) } : {};
  const trazos = croquis.trazos
    .filter((t) => t && TIPOS_DE_TRAZO.includes(t.tipo) && Array.isArray(t.puntos) && t.puntos.every(dentro))
    .filter((t) => (t.tipo === 'texto' ? t.puntos.length === 1 && String(t.texto || '').trim() : t.puntos.length >= (t.tipo === 'arco' ? 3 : 2)))
    .map((t) => ({ tipo: t.tipo, puntos: t.puntos.map(([x, y]) => [r1(Number(x)), r1(Number(y))]), ...(t.texto !== undefined ? { texto: String(t.texto).slice(0, 80) } : {}),
      ...(t.tipo === 'cota' && t.auto === true ? { auto: true } : {}), ...(t.tipo === 'cota' && t.diametro === true ? { diametro: true } : {}),
      ...(typeof t.grupo === 'string' && /^g\d+$/.test(t.grupo) ? { grupo: t.grupo } : {}) }));
  return { ancho, alto, ...escalaCm, trazos };
}

/** Cantidad total de puntos (para el tope). */
export function puntosDelCroquis(croquis) {
  return (croquis?.trazos || []).reduce((s, t) => s + (t.puntos?.length || 0), 0);
}

/**
 * Simplifica un trazo a mano: saca los puntos que están a menos de `distancia` del anterior.
 * (Un trazo de 3 segundos trae cientos de puntos casi iguales.)
 */
export function simplificarTrazo(puntos, distancia = 3) {
  const salida = [];
  for (const p of puntos) {
    const ultimo = salida[salida.length - 1];
    if (!ultimo || Math.hypot(p[0] - ultimo[0], p[1] - ultimo[1]) >= distancia) salida.push(p);
  }
  if (puntos.length > 1 && salida[salida.length - 1] !== puntos[puntos.length - 1]) salida.push(puntos[puntos.length - 1]);
  return salida;
}

function flechita(x, y, angulo) {
  const largo = 9;
  const a1 = angulo + Math.PI - 0.4;
  const a2 = angulo + Math.PI + 0.4;
  return `<polyline class="croquis-trazo" points="${r1(x + largo * Math.cos(a1))},${r1(y + largo * Math.sin(a1))} ${r1(x)},${r1(y)} ${r1(x + largo * Math.cos(a2))},${r1(y + largo * Math.sin(a2))}"/>`;
}

/** Curva suave que pasa por el punto del medio. */
function curva([a, m, b]) {
  return `M${a[0]},${a[1]} Q${r1(2 * m[0] - (a[0] + b[0]) / 2)},${r1(2 * m[1] - (a[1] + b[1]) / 2)} ${b[0]},${b[1]}`;
}

/** Un trazo suelto en SVG (el tablero lo usa también para la vista previa). */
export function trazoSvg(t, croquis = {}) {
  const [a, b] = t.puntos;
  switch (t.tipo) {
    case 'lapiz': return `<polyline class="croquis-trazo" points="${t.puntos.map(([x, y]) => `${x},${y}`).join(' ')}"/>`;
    case 'linea': return `<line class="croquis-trazo" x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}"/>`;
    case 'oculta': return `<line class="croquis-oculta" x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}"/>`;
    case 'plegado': return `<polyline class="croquis-plegado" points="${t.puntos.map(([x, y]) => `${x},${y}`).join(' ')}"/>`;
    case 'elipse': return `<ellipse class="croquis-trazo" cx="${r1((a[0] + b[0]) / 2)}" cy="${r1((a[1] + b[1]) / 2)}" rx="${r1(Math.abs(b[0] - a[0]) / 2)}" ry="${r1(Math.abs(b[1] - a[1]) / 2)}"/>`;
    case 'arco': return `<path class="croquis-trazo" d="${curva(t.puntos)}"/>`;
    case 'flecha': return `<line class="croquis-cota" x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}"/>${flechita(b[0], b[1], Math.atan2(b[1] - a[1], b[0] - a[0]))}`;
    case 'rect': return `<rect class="croquis-trazo" x="${Math.min(a[0], b[0])}" y="${Math.min(a[1], b[1])}" width="${r1(Math.abs(b[0] - a[0]))}" height="${r1(Math.abs(b[1] - a[1]))}"/>`;
    case 'circulo': return `<circle class="croquis-trazo" cx="${a[0]}" cy="${a[1]}" r="${r1(Math.hypot(b[0] - a[0], b[1] - a[1]))}"/>`;
    case 'cota': {
      const angulo = Math.atan2(b[1] - a[1], b[0] - a[0]);
      const [nx, ny] = posicionDelNumero(t);
      return `<line class="croquis-cota" x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}"/>`
        + flechita(a[0], a[1], angulo + Math.PI) + flechita(b[0], b[1], angulo)
        + `<text class="croquis-texto" x="${r1(nx)}" y="${r1(ny + 6)}" text-anchor="middle">${t.diametro ? 'Ø ' : ''}${escaparTexto(textoDeCota(t, croquis))}</text>`;
    }
    case 'texto': return `<text class="croquis-texto" x="${a[0]}" y="${a[1]}">${escaparTexto(t.texto || '')}</text>`;
    default: return '';
  }
}

/**
 * @param {object} croquis  renglon.croquis
 * @param {{ancho?: number, alto?: number, conMarco?: boolean, recortar?: boolean}} [opciones]
 *   tamaño en pantalla (el dibujo se escala); recortar = sin el blanco de alrededor (nota, ficha e impresión)
 * @returns {string} SVG ('' si no hay trazos)
 */
export function svgDelCroquis(croquis, opciones = {}) {
  const limpio = limpiarCroquis(croquis);
  if (!limpio.trazos.length) return '';
  let caja = [0, 0, limpio.ancho, limpio.alto];
  let ancho = opciones.ancho || 560;
  if (opciones.recortar) {
    const c = cajaDe(limpio.trazos);
    const margen = 28; // lugar para los números de las cotas del borde
    caja = [c.x1 - margen, c.y1 - margen, c.x2 - c.x1 + 2 * margen, c.y2 - c.y1 + 2 * margen].map(r1);
    // Un dibujo chico no se agranda: los números quedan todos del mismo tamaño.
    ancho = Math.round(Math.min(ancho, (caja[2] * ancho) / limpio.ancho * 1.5));
  }
  const alto = opciones.alto || Math.round((ancho * caja[3]) / caja[2]);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${caja.join(' ')}" width="${ancho}" height="${alto}" class="croquis-svg" role="img" aria-label="Croquis del trabajo">`
    + '<style>.croquis-trazo{fill:none;stroke:#000;stroke-width:2.5;stroke-linecap:round;stroke-linejoin:round}.croquis-plegado{fill:none;stroke:#000;stroke-width:4.5;stroke-linecap:round;stroke-linejoin:round}.croquis-oculta{stroke:#000;stroke-width:1.6;stroke-dasharray:9 6}.croquis-cota{stroke:#000;stroke-width:1.2}.croquis-texto{font:600 20px system-ui,sans-serif;fill:#000;paint-order:stroke;stroke:#fff;stroke-width:8px;stroke-linejoin:round}</style>'
    + (opciones.conMarco ? `<rect x="1" y="1" width="${limpio.ancho - 2}" height="${limpio.alto - 2}" fill="none" stroke="#999" stroke-dasharray="6 4"/>` : '')
    + limpio.trazos.map((t) => trazoSvg(t, limpio)).join('')
    + '</svg>';
}
