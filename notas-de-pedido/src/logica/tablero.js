// =============================================================
// tablero.js
// Cuentas del TABLERO DE DIBUJO de los trabajos especiales (pantallas/croquis.js). Puro.
//   - imán a la cuadrícula, a los puntos ya dibujados y a ángulos de 15°;
//   - elegir, mover, estirar, girar y espejar lo dibujado;
//   - formas para empezar (caja, cilindro, embudo…) con sus medidas EN BLANCO ("?"):
//     el programa nunca inventa una medida, la escribe el vendedor;
//   - escala: cuántos cm vale un cuadradito, para que las cotas se midan solas;
//   - la suma de un plegado dibujado (sirve de desarrollo en un trabajo especial).
// Las coordenadas son las del lienzo (800 × 500). Ver el formato en vistas2d/croquisSvg.js.
// =============================================================

import { redondear, leerNumero, formatearCorto } from './numeros.js';

/** Lado de un cuadradito de la hoja, en puntos del lienzo. */
export const CUADRADITO = 25;
/** Cuántos cm puede valer un cuadradito. */
export const ESCALAS_CM = [0.5, 1, 2, 2.5, 5, 10, 20];
export const ESCALA_POR_DEFECTO_CM = 5;
/** Texto de una medida que todavía no se cargó. */
export const SIN_MEDIDA = '?';

const r1 = (n) => redondear(n, 1);
const distancia = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);

export function escalaDe(croquis) {
  const n = leerNumero(croquis?.escalaCm);
  return n > 0 ? n : ESCALA_POR_DEFECTO_CM;
}

/** Largo en cm entre dos puntos del lienzo, según la escala. */
export function medirEnCm(a, b, escalaCm) {
  return redondear((distancia(a, b) / CUADRADITO) * escalaCm, 1);
}

/** Lo que dice una cota: lo escrito por el vendedor o, si es automática, lo que mide a escala. */
export function textoDeCota(trazo, croquis) {
  return trazo.auto ? formatearCorto(medirEnCm(trazo.puntos[0], trazo.puntos[1], escalaDe(croquis)), 1) : String(trazo.texto ?? '');
}

/** ¿Es una medida sin completar? (en "?" o en blanco) */
function esCotaSinMedida(t) {
  return t.tipo === 'cota' && !t.auto && ['', SIN_MEDIDA].includes(String(t.texto ?? '').trim());
}

/** Cuántas medidas quedaron sin completar. */
export function medidasSinCompletar(croquis) {
  return (croquis?.trazos || []).filter(esCotaSinMedida).length;
}

/** Decisión del área comercial (29/12/2026): con medidas sin completar la pieza no se agrega ni la nota se emite. */
export function validarCroquis(croquis) {
  const faltan = medidasSinCompletar(croquis);
  if (!faltan) return [];
  return [{ nivel: 'error', campo: 'croquis', mensaje: faltan === 1 ? 'Falta 1 medida en el dibujo' : `Faltan ${faltan} medidas en el dibujo` }];
}

/**
 * Desarrollo de lo dibujado con la herramienta "Plegado": la suma de sus lados.
 * Mandan las medidas escritas (si hay una por lado); si ninguna se escribió, se mide a escala.
 * Con más de un plegado, o con medidas escritas a medias, no se adivina: devuelve null.
 */
export function desarrolloDibujado(croquis) {
  const plegados = (croquis?.trazos || []).filter((t) => t.tipo === 'plegado' && t.puntos.length >= 2);
  if (plegados.length !== 1) return null;
  const { puntos } = plegados[0];
  const lados = puntos.length - 1;
  // Solo las medidas del plegado: las líneas y rectángulos de al lado tienen las suyas.
  const { grupo } = plegados[0];
  const cotas = croquis.trazos.filter((t) => t.tipo === 'cota' && (!grupo || t.grupo === grupo));
  if (cotas.some((t) => !t.auto)) {
    if (cotas.length !== lados) return null;
    const medidas = cotas.map((t) => leerNumero(textoDeCota(t, croquis)));
    return medidas.every((n) => n > 0) ? redondear(medidas.reduce((s, n) => s + n, 0), 1) : null;
  }
  let suma = 0;
  for (let i = 1; i <= lados; i++) suma += medirEnCm(puntos[i - 1], puntos[i], escalaDe(croquis));
  return redondear(suma, 1);
}

/** Una cota automática por cada lado de un plegado, del lado de afuera. */
export function cotasDelPlegado(puntos) {
  const c = cajaDe([{ tipo: 'plegado', puntos }]);
  const centro = [(c.x1 + c.x2) / 2, (c.y1 + c.y2) / 2];
  const salida = [];
  for (let i = 1; i < puntos.length; i++) {
    const [a, b] = [puntos[i - 1], puntos[i]];
    const largo = distancia(a, b);
    if (largo < 1) continue;
    let n = [-(b[1] - a[1]) / largo, (b[0] - a[0]) / largo];
    const medio = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    if ((medio[0] - centro[0]) * n[0] + (medio[1] - centro[1]) * n[1] < 0) n = [-n[0], -n[1]];
    const correr = ([x, y]) => [r1(x + n[0] * CUADRADITO), r1(y + n[1] * CUADRADITO)];
    salida.push({ tipo: 'cota', puntos: [correr(a), correr(b)], auto: true });
  }
  return salida;
}

// ---------- medidas que se ponen solas ----------
// Pedido del área comercial (29/12/2026): líneas, rectángulos y círculos salen con su medida.

/** Lo que se mide solo al dibujarlo. (El lápiz y la línea oculta no: son ayudas, no la pieza.) */
export const SE_MIDEN_SOLOS = ['linea', 'rect', 'circulo', 'arco', 'plegado'];
const HOJA = { ancho: 800, alto: 500 };

/** Cota al costado de un segmento: del lado de afuera del dibujo y sin salirse de la hoja. */
function cotaAlCostado(a, b, trazos, preferida = null) {
  const largo = distancia(a, b);
  if (largo < 1) return [];
  let n = [-(b[1] - a[1]) / largo, (b[0] - a[0]) / largo];
  const medio = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const resto = cajaDe(trazos.filter((t) => !['cota', 'texto', 'flecha'].includes(t.tipo)));
  // Hacia afuera de lo ya dibujado; si está solo, abajo o a la izquierda.
  const lado = preferida
    || (resto ? [medio[0] - (resto.x1 + resto.x2) / 2, medio[1] - (resto.y1 + resto.y2) / 2] : [0, 0]);
  const hacia = lado[0] * n[0] + lado[1] * n[1];
  if (Math.abs(hacia) > 1 ? hacia < 0 : n[1] < -0.01 || (Math.abs(n[1]) <= 0.01 && n[0] > 0)) n = [-n[0], -n[1]];
  const correr = (s) => [a, b].map(([x, y]) => [r1(x + n[0] * CUADRADITO * s), r1(y + n[1] * CUADRADITO * s)]);
  const entra = ([[x1, y1], [x2, y2]]) => {
    const [x, y] = [(x1 + x2) / 2, (y1 + y2) / 2];
    return x >= 12 && y >= 12 && x <= HOJA.ancho - 12 && y <= HOJA.alto - 12;
  };
  const puntos = !entra(correr(1)) && entra(correr(-1)) ? correr(-1) : correr(1);
  return [{ tipo: 'cota', puntos, auto: true }];
}

/**
 * Medidas de una figura recién dibujada, a escala: largo de la línea, ancho y alto del rectángulo,
 * diámetro del círculo, abertura y altura de la curva y cada lado del plegado.
 * @param {object} figura  @param {Array} trazos  lo que ya está dibujado (para no poner la medida encima)
 */
export function cotasDeFigura(figura, trazos = []) {
  const [a, b] = figura.puntos;
  switch (figura.tipo) {
    case 'linea': return cotaAlCostado(a, b, trazos);
    case 'arco': {
      const [, medio, fin] = figura.puntos;
      const largo = distancia(a, fin);
      if (largo < 1) return [];
      // La abertura del lado de adentro y la altura de la curva al costado de la punta.
      const [ux, uy] = [((fin[0] - a[0]) / largo) * CUADRADITO, ((fin[1] - a[1]) / largo) * CUADRADITO];
      const alto = [medio[0] - (a[0] + fin[0]) / 2, medio[1] - (a[1] + fin[1]) / 2];
      const pie = [r1(fin[0] + ux), r1(fin[1] + uy)];
      return [...cotaAlCostado(a, fin, [], [-alto[0], -alto[1]]),
        { tipo: 'cota', puntos: [pie, [r1(pie[0] + alto[0]), r1(pie[1] + alto[1])]], auto: true }];
    }
    case 'rect': {
      const [x1, x2] = [Math.min(a[0], b[0]), Math.max(a[0], b[0])];
      const [y1, y2] = [Math.min(a[1], b[1]), Math.max(a[1], b[1])];
      return [...cotaAlCostado([x1, y2], [x2, y2], [], [0, 9]).map((t) => (t.puntos[0][1] < y2 ? cotaAlCostado([x1, y1], [x2, y1], [], [0, -9])[0] : t)),
        ...cotaAlCostado([x1, y2], [x1, y1], [], [-9, 0]).map((t) => (t.puntos[0][0] > x1 ? cotaAlCostado([x2, y2], [x2, y1], [], [9, 0])[0] : t))];
    }
    case 'circulo': {
      const r = distancia(a, b);
      if (r < 1) return [];
      // En un círculo chico el número taparía el dibujo: va arriba (o abajo, si no hay lugar).
      const y = r >= 2 * CUADRADITO ? a[1] : r1(a[1] + (a[1] - r < 45 ? r + 32 : -(r + 12)));
      return [{ tipo: 'cota', puntos: [[r1(a[0] - r), y], [r1(a[0] + r), y]], auto: true, diametro: true }];
    }
    case 'plegado': return cotasDelPlegado(figura.puntos);
    default: return [];
  }
}

/** Agrega una figura con sus medidas, todo junto (se mueve y se borra de una vez). */
export function ponerConMedidas(trazos, figura) {
  const cotas = cotasDeFigura(figura, trazos);
  const grupo = cotas.length ? { grupo: nuevoGrupo(trazos) } : {};
  const nuevos = [figura, ...cotas].map((t) => ({ ...t, ...grupo }));
  return { trazos: trazos.concat(nuevos), indices: nuevos.map((_, k) => trazos.length + k) };
}

/** Agrega un plegado con sus cotas, todo junto en una forma. */
export function ponerPlegado(trazos, puntos) {
  return ponerConMedidas(trazos, { tipo: 'plegado', puntos });
}

/** Si lo elegido es UNA figura (con o sin sus medidas), su índice; si no, -1. */
export function figuraElegida(trazos, indices) {
  const figuras = indices.filter((i) => trazos[i]?.tipo !== 'cota');
  return figuras.length === 1 && SE_MIDEN_SOLOS.includes(trazos[figuras[0]].tipo) ? figuras[0] : -1;
}

/** Cambia los puntos de una figura y corre sus medidas con ella (lo escrito a mano se conserva). */
export function cambiarFigura(trazos, indices, figura, puntos) {
  const cotas = indices.filter((i) => trazos[i].tipo === 'cota');
  const nueva = { ...trazos[figura], puntos };
  const nuevas = cotasDeFigura(nueva, trazos.filter((_, i) => !indices.includes(i)));
  return trazos.map((t, i) => {
    if (i === figura) return nueva;
    const k = cotas.indexOf(i);
    return k >= 0 && nuevas.length === cotas.length ? { ...t, puntos: nuevas[k].puntos } : t;
  });
}

/** Le pone las medidas a una figura que no las tiene, o se las saca. @returns {{trazos, indices}} */
export function alternarMedidas(trazos, indices) {
  const i = figuraElegida(trazos, indices);
  if (i < 0) return { trazos, indices };
  const { grupo: _g, ...figura } = trazos[i];
  const resto = trazos.filter((_, k) => !indices.includes(k));
  return indices.length > 1 ? { trazos: resto.concat([figura]), indices: [resto.length] } : ponerConMedidas(resto, figura);
}

// ---------- imán ----------

/**
 * Acomoda un punto: primero a un punto ya dibujado (para cerrar formas), después al ángulo de la
 * línea que se está haciendo y por último a la cuadrícula (medio cuadradito).
 * @param {[number, number]} p
 * @param {{trazos?: Array, desde?: [number, number]|null, alcance?: number}} opciones
 */
export function imanarEnTablero(p, { trazos = [], desde = null, alcance = 9 } = {}) {
  let cerca = null;
  for (const t of trazos) {
    if (t.tipo === 'lapiz' || t.tipo === 'texto') continue;
    for (const q of puntosNotables(t)) {
      const d = distancia(p, q);
      if (d <= alcance && (!cerca || d < cerca.d) && !(desde && distancia(desde, q) < 1)) cerca = { d, q };
    }
  }
  if (cerca) return [...cerca.q];
  const paso = CUADRADITO / 2;
  const enGrilla = [r1(Math.round(p[0] / paso) * paso), r1(Math.round(p[1] / paso) * paso)];
  if (!desde) return enGrilla;
  // Casi horizontal o casi vertical: se endereza (es lo que se quiso dibujar).
  if (Math.abs(enGrilla[0] - desde[0]) < 1 || Math.abs(enGrilla[1] - desde[1]) < 1) return enGrilla;
  const angulo = Math.atan2(p[1] - desde[1], p[0] - desde[0]);
  const giro = Math.PI / 12;
  const recto = Math.round(angulo / giro) * giro;
  if (Math.abs(angulo - recto) < 0.06) {
    const largo = Math.round(distancia(desde, p) / paso) * paso;
    return [r1(desde[0] + largo * Math.cos(recto)), r1(desde[1] + largo * Math.sin(recto))];
  }
  return enGrilla;
}

/** Esquinas y puntas de un trazo (a donde se pega el imán). */
export function puntosNotables(t) {
  const [a, b] = t.puntos;
  if (t.tipo === 'rect' || t.tipo === 'elipse') {
    const mx = (a[0] + b[0]) / 2;
    const my = (a[1] + b[1]) / 2;
    return t.tipo === 'rect' ? [a, b, [a[0], b[1]], [b[0], a[1]]] : [[a[0], my], [b[0], my], [mx, a[1]], [mx, b[1]]];
  }
  return t.puntos;
}

// ---------- elegir ----------

/** Rectángulo que ocupan los trazos. */
export function cajaDe(trazos) {
  let caja = null;
  const sumar = (x, y) => {
    caja = caja ? { x1: Math.min(caja.x1, x), y1: Math.min(caja.y1, y), x2: Math.max(caja.x2, x), y2: Math.max(caja.y2, y) } : { x1: x, y1: y, x2: x, y2: y };
  };
  for (const t of trazos) {
    if (t.tipo === 'circulo') {
      const r = distancia(t.puntos[0], t.puntos[1]);
      sumar(t.puntos[0][0] - r, t.puntos[0][1] - r);
      sumar(t.puntos[0][0] + r, t.puntos[0][1] + r);
    } else if (t.tipo === 'texto') {
      const [x, y] = t.puntos[0];
      sumar(x, y - 18);
      sumar(x + String(t.texto || '').length * 11, y + 4);
    } else t.puntos.forEach(([x, y]) => sumar(x, y));
  }
  return caja;
}

function distanciaASegmento(p, a, b) {
  const largo2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2;
  const t = largo2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / largo2)) : 0;
  return distancia(p, [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
}

/** Qué tan lejos está el punto de la línea del trazo. */
export function distanciaATrazo(p, t) {
  const [a, b] = t.puntos;
  if (t.tipo === 'circulo') return Math.abs(distancia(p, a) - distancia(a, b));
  if (t.tipo === 'texto') {
    const c = cajaDe([t]);
    return p[0] >= c.x1 && p[0] <= c.x2 && p[1] >= c.y1 && p[1] <= c.y2 ? 0 : Infinity;
  }
  if (t.tipo === 'elipse') {
    const rx = Math.max(1, Math.abs(b[0] - a[0]) / 2);
    const ry = Math.max(1, Math.abs(b[1] - a[1]) / 2);
    const k = Math.hypot((p[0] - (a[0] + b[0]) / 2) / rx, (p[1] - (a[1] + b[1]) / 2) / ry);
    return Math.abs(k - 1) * Math.min(rx, ry);
  }
  if (t.tipo === 'cota') {
    // También vale tocar el número.
    const numero = posicionDelNumero(t);
    if (distancia(p, numero) < 16) return 0;
  }
  const lados = t.tipo === 'rect' ? [a, [b[0], a[1]], b, [a[0], b[1]], a] : t.puntos;
  let menor = Infinity;
  for (let i = 1; i < lados.length; i++) menor = Math.min(menor, distanciaASegmento(p, lados[i - 1], lados[i]));
  return menor;
}

/**
 * Dónde va el número de una cota: en el medio de la línea, cortándola (así nunca pisa la pieza).
 * Si la cota es muy corta y taparía las flechas, va al costado.
 */
export function posicionDelNumero(t) {
  const [a, b] = t.puntos;
  const medio = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const largo = distancia(a, b);
  if (largo >= 60) return medio;
  let angulo = Math.atan2(b[1] - a[1], b[0] - a[0]);
  // Siempre del mismo lado, se haya arrastrado para donde se haya arrastrado.
  if (angulo > Math.PI / 2 + 1e-6 || angulo <= -Math.PI / 2 + 1e-6) angulo += Math.PI;
  const lejos = 14 + Math.abs(Math.sin(angulo)) * 8;
  return [medio[0] + Math.sin(angulo) * lejos, medio[1] - Math.cos(angulo) * lejos];
}

/** Índice del trazo tocado (gana el más cercano; a igual distancia, el de más arriba). −1 si no hay. */
export function trazoEnPunto(trazos, p, alcance = 12) {
  let mejor = -1;
  let menor = alcance;
  trazos.forEach((t, i) => {
    const d = distanciaATrazo(p, t);
    if (d <= menor) { menor = d; mejor = i; }
  });
  return mejor;
}

/** Los trazos que van juntos: una forma entera o uno solo. */
export function indicesDelGrupo(trazos, indice) {
  const grupo = trazos[indice]?.grupo;
  if (!grupo) return trazos[indice] ? [indice] : [];
  return trazos.map((t, i) => (t.grupo === grupo ? i : -1)).filter((i) => i >= 0);
}

// ---------- transformar (siempre devuelven copias) ----------

const conPuntos = (trazos, indices, f) => trazos.map((t, i) => (indices.includes(i) ? { ...t, puntos: t.puntos.map(f) } : t));

export function moverTrazos(trazos, indices, dx, dy) {
  return conPuntos(trazos, indices, ([x, y]) => [r1(x + dx), r1(y + dy)]);
}

/** Estira desde la esquina de abajo a la derecha: la de arriba a la izquierda queda quieta. */
export function estirarTrazos(trazos, indices, ancho, alto) {
  const caja = cajaDe(indices.map((i) => trazos[i]).filter((t) => t.tipo !== 'texto')) || cajaDe(indices.map((i) => trazos[i]));
  const fx = caja.x2 - caja.x1 > 1 ? Math.max(10, ancho) / (caja.x2 - caja.x1) : 1;
  const fy = caja.y2 - caja.y1 > 1 ? Math.max(10, alto) / (caja.y2 - caja.y1) : 1;
  return trazos.map((t, i) => {
    if (!indices.includes(i)) return t;
    const f = ([x, y]) => [r1(caja.x1 + (x - caja.x1) * fx), r1(caja.y1 + (y - caja.y1) * fy)];
    if (t.tipo !== 'circulo') return { ...t, puntos: t.puntos.map(f) };
    // Un círculo sigue siendo círculo: crece parejo.
    const c = f(t.puntos[0]);
    const r = distancia(t.puntos[0], t.puntos[1]) * Math.min(fx, fy);
    return { ...t, puntos: [c, [r1(c[0] + r), c[1]]] };
  });
}

/** Gira 90° alrededor del centro de lo elegido. */
export function girarTrazos(trazos, indices) {
  const c = cajaDe(indices.map((i) => trazos[i]));
  const cx = (c.x1 + c.x2) / 2;
  const cy = (c.y1 + c.y2) / 2;
  return conPuntos(trazos, indices, ([x, y]) => [r1(cx - (y - cy)), r1(cy + (x - cx))]);
}

/** Espeja de izquierda a derecha. */
export function espejarTrazos(trazos, indices) {
  const c = cajaDe(indices.map((i) => trazos[i]));
  return conPuntos(trazos, indices, ([x, y]) => [r1(c.x1 + c.x2 - x), y]);
}

let ultimoGrupo = 0;
const nuevoGrupo = (trazos) => {
  let id;
  do { ultimoGrupo += 1; id = `g${ultimoGrupo}`; } while (trazos.some((t) => t.grupo === id));
  return id;
};

/** Copia lo elegido un cuadradito más allá. @returns {{trazos, indices}} */
export function duplicarTrazos(trazos, indices) {
  const grupo = indices.length > 1 ? nuevoGrupo(trazos) : undefined;
  const copias = indices.map((i) => {
    const { grupo: _viejo, ...t } = trazos[i];
    return { ...t, puntos: t.puntos.map(([x, y]) => [x + CUADRADITO, y + CUADRADITO]), ...(grupo ? { grupo } : {}) };
  });
  return { trazos: trazos.concat(copias), indices: copias.map((_, k) => trazos.length + k) };
}

/** Separa una forma en sus líneas (para corregir una sola). */
export function desagrupar(trazos, indices) {
  return trazos.map((t, i) => { if (!indices.includes(i)) return t; const { grupo: _g, ...resto } = t; return resto; });
}

// ---------- formas para empezar ----------

const linea = (...p) => ({ tipo: 'linea', puntos: p });
const oculta = (...p) => ({ tipo: 'oculta', puntos: p });
const plegado = (...p) => ({ tipo: 'plegado', puntos: p });
const elipse = (...p) => ({ tipo: 'elipse', puntos: p });
const cota = (...p) => ({ tipo: 'cota', puntos: p, texto: SIN_MEDIDA });

/**
 * Formas geométricas generales (no son productos). Entran en un cuadro de 300 × 250 y se
 * estiran después. Todas las cotas arrancan en "?".
 */
export const FORMAS = [
  { id: 'caja', nombre: 'Caja', trazos: [
    { tipo: 'rect', puntos: [[0, 75], [200, 250]] },
    linea([0, 75], [75, 0]), linea([200, 75], [275, 0]), linea([200, 250], [275, 175]), linea([75, 0], [275, 0]), linea([275, 0], [275, 175]),
    cota([0, 275], [200, 275]), cota([-25, 250], [-25, 75]), cota([225, 262], [300, 187]),
  ] },
  { id: 'bandeja', nombre: 'Bandeja', trazos: [
    { tipo: 'rect', puntos: [[0, 0], [300, 200]] }, { tipo: 'rect', puntos: [[25, 25], [275, 175]] },
    linea([0, 0], [25, 25]), linea([300, 0], [275, 25]), linea([0, 200], [25, 175]), linea([300, 200], [275, 175]),
    cota([0, 225], [300, 225]), cota([-25, 200], [-25, 0]),
  ] },
  { id: 'tapa', nombre: 'Tapa con agujero', trazos: [
    { tipo: 'rect', puntos: [[0, 0], [250, 200]] }, { tipo: 'circulo', puntos: [[125, 100], [175, 100]] },
    cota([0, 225], [250, 225]), cota([-25, 200], [-25, 0]), { ...cota([75, 100], [175, 100]), diametro: true },
  ] },
  { id: 'cilindro', nombre: 'Caño', trazos: [
    elipse([0, 0], [150, 50]), linea([0, 25], [0, 225]), linea([150, 25], [150, 225]), elipse([0, 200], [150, 250]),
    cota([0, -25], [150, -25]), cota([-25, 225], [-25, 25]),
  ] },
  { id: 'embudo', nombre: 'Embudo', trazos: [
    elipse([75, 0], [175, 25]), linea([75, 12.5], [0, 200]), linea([175, 12.5], [250, 200]), elipse([0, 175], [250, 225]),
    cota([75, -25], [175, -25]), cota([0, 250], [250, 250]), cota([-25, 200], [-25, 12.5]),
  ] },
  { id: 'transicion', nombre: 'De cuadrado a redondo', trazos: [
    elipse([87.5, 0], [187.5, 25]), linea([0, 150], [100, 200], [275, 175], [175, 137.5]), linea([175, 137.5], [0, 150]),
    linea([0, 150], [87.5, 12.5]), linea([100, 200], [137.5, 25]), linea([275, 175], [187.5, 12.5]),
    cota([87.5, -25], [187.5, -25]), cota([0, 175], [100, 225]), cota([112.5, 225], [287.5, 200]), cota([-25, 150], [-25, 12.5]),
  ] },
  { id: 'base', nombre: 'Base', trazos: [
    linea([0, 250], [60, 200], [360, 200], [300, 250]), linea([300, 250], [0, 250]),
    elipse([130, 0], [230, 25]), linea([130, 12.5], [130, 225]), linea([230, 12.5], [230, 225]), { tipo: 'arco', puntos: [[130, 225], [180, 237.5], [230, 225]] },
    { ...cota([130, -25], [230, -25]), diametro: true }, cota([105, 225], [105, 12.5]), cota([0, 275], [300, 275]), cota([325, 250], [385, 200]),
  ] },
  { id: 'base_pendiente', nombre: 'Base con pendiente', trazos: [
    linea([0, 250], [60, 290], [360, 190], [300, 150]), linea([300, 150], [0, 250]),
    elipse([130, 0], [230, 25]), linea([130, 12.5], [130, 236.7]), linea([230, 12.5], [230, 203.3]), { tipo: 'arco', puntos: [[130, 236.7], [186, 236], [230, 203.3]] },
    oculta([60, 290], [360, 290]),
    { ...cota([130, -25], [230, -25]), diametro: true }, cota([105, 236.7], [105, 12.5]), cota([255, 203.3], [255, 12.5]),
    cota([68, 315], [368, 215]), cota([-20, 265], [40, 305]), cota([395, 290], [395, 190]),
  ] },
  { id: 'l', nombre: 'Ángulo L', trazos: [plegado([0, 0], [0, 200], [200, 200]), cota([-25, 200], [-25, 0]), cota([0, 225], [200, 225])] },
  { id: 'u', nombre: 'U', trazos: [plegado([0, 0], [0, 150], [200, 150], [200, 0]), cota([-25, 150], [-25, 0]), cota([0, 175], [200, 175]), cota([225, 150], [225, 0])] },
  { id: 'z', nombre: 'Z', trazos: [plegado([0, 0], [125, 0], [125, 150], [250, 150]), cota([0, -25], [125, -25]), cota([150, 150], [150, 0]), cota([125, 175], [250, 175])] },
  { id: 'codo', nombre: 'Codo', trazos: [
    linea([0, 250], [0, 100], [100, 0], [250, 0]), linea([100, 250], [100, 150], [150, 100], [250, 100]), linea([0, 250], [100, 250]), linea([250, 0], [250, 100]),
    oculta([0, 100], [100, 150]), oculta([100, 0], [150, 100]),
    cota([0, 275], [100, 275]), cota([-25, 250], [-25, 0]), cota([0, -25], [250, -25]),
  ] },
];

/**
 * Pone una forma en el lienzo, centrada donde se pide.
 * Las líneas de varios puntos se separan de a dos (así cada una se puede corregir).
 * @returns {{trazos: Array, indices: number[]}}
 */
export function ponerForma(trazos, idForma, centro) {
  const forma = FORMAS.find((f) => f.id === idForma);
  if (!forma) return { trazos, indices: [] };
  const grupo = nuevoGrupo(trazos);
  const caja = cajaDe(forma.trazos);
  const paso = CUADRADITO / 2;
  const dx = Math.round((centro[0] - (caja.x1 + caja.x2) / 2) / paso) * paso;
  const dy = Math.round((centro[1] - (caja.y1 + caja.y2) / 2) / paso) * paso;
  const nuevos = [];
  for (const t of forma.trazos) {
    const puntos = t.puntos.map(([x, y]) => [x + dx, y + dy]);
    if ((t.tipo === 'linea' || t.tipo === 'oculta') && puntos.length > 2) {
      for (let i = 1; i < puntos.length; i++) nuevos.push({ tipo: t.tipo, puntos: [puntos[i - 1], puntos[i]], grupo });
    } else nuevos.push({ ...t, puntos, grupo });
  }
  return { trazos: trazos.concat(nuevos), indices: nuevos.map((_, k) => trazos.length + k) };
}

/** La próxima medida en "?" (primero las de lo elegido), para cargarlas de corrido con Enter. */
export function proximaSinMedida(trazos, desde = -1) {
  for (let k = 1; k <= trazos.length; k++) {
    const i = (desde + k) % trazos.length;
    if (esCotaSinMedida(trazos[i])) return i;
  }
  return -1;
}
