// =============================================================
// croquisSvg.js
// Dibuja el CROQUIS a mano de un trabajo especial (gabinete, tapa cielo, replegado, ramal…),
// como el vendedor lo dibuja hoy en el talonario. Puro: recibe los trazos y devuelve SVG en texto.
//
// renglon.croquis = { ancho, alto, trazos: [...] } con coordenadas en "puntos" del lienzo:
//   { tipo: 'lapiz',   puntos: [[x, y], …] }                trazo a mano alzada
//   { tipo: 'linea',   puntos: [[x1, y1], [x2, y2]] }        línea recta
//   { tipo: 'rect',    puntos: [[x1, y1], [x2, y2]] }        rectángulo (dos esquinas)
//   { tipo: 'circulo', puntos: [[cx, cy], [x, y]] }          círculo (centro y un punto del borde)
//   { tipo: 'cota',    puntos: [[x1, y1], [x2, y2]], texto } medida con flechitas y su número
//   { tipo: 'texto',   puntos: [[x, y]], texto }             nota escrita
// Todo en negro: se imprime bien en blanco y negro.
// =============================================================

import { escaparTexto } from './perfilSvg.js';

export const TIPOS_DE_TRAZO = ['lapiz', 'linea', 'rect', 'circulo', 'cota', 'texto'];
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
  const trazos = croquis.trazos
    .filter((t) => t && TIPOS_DE_TRAZO.includes(t.tipo) && Array.isArray(t.puntos) && t.puntos.every(dentro))
    .filter((t) => (t.tipo === 'texto' ? t.puntos.length === 1 && String(t.texto || '').trim() : t.puntos.length >= 2))
    .map((t) => ({ tipo: t.tipo, puntos: t.puntos.map(([x, y]) => [r1(Number(x)), r1(Number(y))]), ...(t.texto !== undefined ? { texto: String(t.texto).slice(0, 80) } : {}) }));
  return { ancho, alto, trazos };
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

function trazoSvg(t) {
  const [a, b] = t.puntos;
  switch (t.tipo) {
    case 'lapiz': return `<polyline class="croquis-trazo" points="${t.puntos.map(([x, y]) => `${x},${y}`).join(' ')}"/>`;
    case 'linea': return `<line class="croquis-trazo" x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}"/>`;
    case 'rect': return `<rect class="croquis-trazo" x="${Math.min(a[0], b[0])}" y="${Math.min(a[1], b[1])}" width="${r1(Math.abs(b[0] - a[0]))}" height="${r1(Math.abs(b[1] - a[1]))}"/>`;
    case 'circulo': return `<circle class="croquis-trazo" cx="${a[0]}" cy="${a[1]}" r="${r1(Math.hypot(b[0] - a[0], b[1] - a[1]))}"/>`;
    case 'cota': {
      const angulo = Math.atan2(b[1] - a[1], b[0] - a[0]);
      const medioX = (a[0] + b[0]) / 2;
      const medioY = (a[1] + b[1]) / 2;
      // El número va al costado de la línea, del lado de arriba.
      const nx = Math.sin(angulo) * 12;
      const ny = -Math.cos(angulo) * 12;
      return `<line class="croquis-cota" x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}"/>`
        + flechita(a[0], a[1], angulo + Math.PI) + flechita(b[0], b[1], angulo)
        + `<text class="croquis-texto" x="${r1(medioX + nx)}" y="${r1(medioY + ny + 5)}" text-anchor="middle">${escaparTexto(t.texto || '')}</text>`;
    }
    case 'texto': return `<text class="croquis-texto" x="${a[0]}" y="${a[1]}">${escaparTexto(t.texto || '')}</text>`;
    default: return '';
  }
}

/**
 * @param {object} croquis  renglon.croquis
 * @param {{ancho?: number, alto?: number, conMarco?: boolean}} [opciones]  tamaño en pantalla (el dibujo se escala)
 * @returns {string} SVG ('' si no hay trazos)
 */
export function svgDelCroquis(croquis, opciones = {}) {
  const limpio = limpiarCroquis(croquis);
  if (!limpio.trazos.length) return '';
  const ancho = opciones.ancho || 560;
  const alto = opciones.alto || Math.round((ancho * limpio.alto) / limpio.ancho);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${limpio.ancho} ${limpio.alto}" width="${ancho}" height="${alto}" class="croquis-svg" role="img" aria-label="Croquis del trabajo">`
    + '<style>.croquis-trazo{fill:none;stroke:#000;stroke-width:2.5;stroke-linecap:round;stroke-linejoin:round}.croquis-cota{stroke:#000;stroke-width:1.2}.croquis-texto{font:600 20px system-ui,sans-serif;fill:#000}</style>'
    + (opciones.conMarco ? `<rect x="1" y="1" width="${limpio.ancho - 2}" height="${limpio.alto - 2}" fill="none" stroke="#999" stroke-dasharray="6 4"/>` : '')
    + limpio.trazos.map(trazoSvg).join('')
    + '</svg>';
}
