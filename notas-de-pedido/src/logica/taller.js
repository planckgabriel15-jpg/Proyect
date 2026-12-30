// =============================================================
// taller.js
// TALLER DE CHAPA: cuentas del editor donde se diseña una pieza de chapa con pliegues, cortes y
// agujeros (pantallas/taller.js). Puro: cada operación recibe el modelo y devuelve otro, o tira un
// Error con el motivo en criollo. Por eso se puede mostrar la vista previa sin arriesgar lo hecho.
//
// modelo = { version: 1, proximo, piezas: [pieza] }
// pieza  = { id, tipo: 'chapa', nombre, pos: [x, y, z], giro: [°x, °y, °z], caras: [cara] }
//        | { id, tipo: 'tubo', nombre, pos, giro, d1, d2, alto }        (caño, o cono si d1 ≠ d2)
// cara   = { id, puntos: [[x, y]…], bordes: [id…], union, bisagra, huecos: [hueco] }
//   puntos: contorno en cm, en sentido antihorario. bordes[i] = nombre del lado que va de puntos[i]
//   a puntos[i+1]; los que empiezan con "c" son pedacitos de una curva (no se pliegan ni se acotan).
//   union = null en la cara base; si no, { cara, borde, desde, largo, angulo }: nace del pliegue sobre
//   ese borde de la otra cara. La cara plegada tiene su propio plano: el pliegue es y = 0.
//   angulo = el que queda ENTRE las caras, con signo: + hacia arriba, − hacia abajo (como en los
//   plegados: 90 = escuadra, 135 = medio abierto, 180 = plano).
// hueco  = { id, forma: 'redondo'|'rect'|'ranura'|'libre', x, y, d | a, b, giro | puntos }
//
// El DESPLEGADO es la misma estructura con todos los pliegues abiertos. El largo de cada cara se
// suma tal cual, sin descontar el radio del pliegue: la misma regla del desarrollo de siempre.
// =============================================================

import { redondear, formatearCorto, leerNumero } from './numeros.js';
import { puntoEnPoligono, distanciaASegmento } from './poligonos.js';

const TOL = 1e-6;
const rad = (g) => (g * Math.PI) / 180;
const r3 = (n) => redondear(n, 4);
const punto = (x, y) => [r3(x), r3(y)];
const copiar = (m) => JSON.parse(JSON.stringify(m));
const cm = (n) => formatearCorto(n, 1);
const falla = (texto) => { throw new Error(texto); };

export const modeloVacio = () => ({ version: 1, proximo: 1, piezas: [] });
export const tieneTaller = (renglon) => Boolean(renglon?.taller?.piezas?.length);

const nuevoId = (modelo, letra) => `${letra}${modelo.proximo++}`;
export const buscarPieza = (modelo, id) => modelo.piezas.find((p) => p.id === id) || falla('Esa parte ya no está');
export const buscarCara = (pieza, id) => pieza.caras?.find((c) => c.id === id) || falla('Esa cara ya no está');
const aObjeto = ([x, y]) => ({ x, y });

/** Extremos, largo y dirección de un lado de la cara. */
export function ladoDe(cara, borde) {
  const i = cara.bordes.indexOf(borde);
  if (i < 0) falla('Ese lado ya no está');
  const p = cara.puntos[i];
  const q = cara.puntos[(i + 1) % cara.puntos.length];
  const largo = Math.hypot(q[0] - p[0], q[1] - p[1]);
  return { i, p, q, largo, d: [(q[0] - p[0]) / largo, (q[1] - p[1]) / largo] };
}

export const esCurvo = (borde) => borde.startsWith('c');
export const hijasDe = (pieza, caraId, borde = null) => pieza.caras.filter((c) => c.union?.cara === caraId && (borde === null || c.union.borde === borde));

export function areaDe(puntos) {
  return puntos.reduce((s, p, i) => { const q = puntos[(i + 1) % puntos.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
}
export function cajaDePuntos(puntos) {
  const xs = puntos.map((p) => p[0]);
  const ys = puntos.map((p) => p[1]);
  return { x1: Math.min(...xs), y1: Math.min(...ys), x2: Math.max(...xs), y2: Math.max(...ys) };
}

/** Número que escribió el vendedor, ya revisado. */
export function medida(valor, nombre, { minimo = 0, maximo = 2000, incluyeMinimo = false } = {}) {
  const n = leerNumero(valor);
  if (valor === '' || valor === null || valor === undefined) falla(`Falta ${nombre}`);
  if (!Number.isFinite(n)) falla(`${nombre}: tiene que ser un número`);
  if (incluyeMinimo ? n < minimo : n <= minimo) falla(`${nombre}: tiene que ser ${incluyeMinimo ? 'desde' : 'más de'} ${minimo}`);
  if (n > maximo) falla(`${nombre}: no puede pasar de ${maximo}`);
  return n;
}

// ---------- empezar ----------

function caraNueva(modelo, puntos, curva = false) {
  let lista = puntos.map(([x, y]) => punto(x, y));
  if (areaDe(lista) < 0) lista = lista.reverse();
  return { id: nuevoId(modelo, 'k'), puntos: lista, bordes: lista.map(() => nuevoId(modelo, curva ? 'c' : 'b')), union: null, bisagra: null, huecos: [] };
}
const rectangulo = (a, b) => [[0, 0], [a, 0], [a, b], [0, b]];
const circulo = (d, n = 48) => Array.from({ length: n }, (_, i) => [(d / 2) * (1 + Math.cos((2 * Math.PI * i) / n)), (d / 2) * (1 + Math.sin((2 * Math.PI * i) / n))]);

/** Con qué se puede empezar (o qué parte agregar). Las medidas las escribe siempre el vendedor. */
export const PARTES = [
  { id: 'chapa', texto: 'Chapa', campos: [['a', 'Ancho'], ['b', 'Largo']] },
  { id: 'disco', texto: 'Disco', campos: [['d', 'Diámetro']] },
  { id: 'bandeja', texto: 'Bandeja o caja', campos: [['a', 'Ancho'], ['b', 'Largo'], ['h', 'Alto']] },
  { id: 'ele', texto: 'L', campos: [['a', 'Un ala'], ['b', 'La otra ala'], ['l', 'Largo']] },
  { id: 'u', texto: 'U', campos: [['a', 'Fondo'], ['b', 'Un ala'], ['c', 'La otra ala'], ['l', 'Largo']] },
  { id: 'zeta', texto: 'Z', campos: [['a', 'Alma'], ['b', 'Ala de arriba'], ['c', 'Ala de abajo'], ['l', 'Largo']] },
  { id: 'cuadrado', texto: 'Caño rectangular', campos: [['a', 'Un lado'], ['b', 'El otro lado'], ['l', 'Largo']] },
  { id: 'cano', texto: 'Caño redondo', campos: [['d', 'Diámetro'], ['l', 'Largo']] },
  { id: 'cono', texto: 'Cono o reducción', campos: [['d', 'Diámetro de abajo'], ['e', 'Diámetro de arriba'], ['l', 'Alto']] },
  { id: 'libre', texto: 'Contorno dibujado', campos: [] },
];

/** Agrega una parte ya armada. valores = lo que escribió el vendedor; en 'libre', { puntos }. */
export function agregarParte(original, tipo, valores) {
  let modelo = copiar(original);
  const parte = PARTES.find((p) => p.id === tipo) || falla('Forma desconocida');
  if (modelo.piezas.length >= 30) falla('Ya hay 30 partes: es el máximo');
  const v = Object.fromEntries(parte.campos.map(([id, nombre]) => [id, medida(valores[id], nombre, { maximo: 1000 })]));
  const caja = cajaDelModelo(modelo);
  const pieza = { id: nuevoId(modelo, 'p'), tipo: 'chapa', nombre: parte.texto, pos: [caja ? r3(caja.max[0] + 5) : 0, 0, 0], giro: [0, 0, 0], caras: [] };
  modelo.piezas.push(pieza);
  if (tipo === 'cano' || tipo === 'cono') {
    Object.assign(pieza, { tipo: 'tubo', d1: v.d, d2: tipo === 'cano' ? v.d : v.e, alto: v.l });
    pieza.pos[0] = caja ? r3(caja.max[0] + 5 + Math.max(pieza.d1, pieza.d2) / 2) : 0;
    delete pieza.caras;
    return modelo;
  }
  if (tipo === 'libre') {
    revisarContorno(valores.puntos);
    pieza.caras.push(caraNueva(modelo, valores.puntos));
    return modelo;
  }
  const base = caraNueva(modelo, tipo === 'disco' ? circulo(v.d) : rectangulo(v.a, tipo === 'chapa' || tipo === 'bandeja' ? v.b : v.l), tipo === 'disco');
  pieza.caras.push(base);
  const [abajo, derecha, arriba, izquierda] = base.bordes;
  const plegar = (cara, borde, alto, angulo) => { modelo = agregarPliegue(modelo, { pieza: pieza.id, cara, borde, alto, angulo }); return modelo.piezas.at(-1).caras.at(-1); };
  if (tipo === 'bandeja') for (const b of [abajo, derecha, arriba, izquierda]) plegar(base.id, b, v.h, 90);
  if (tipo === 'ele') plegar(base.id, derecha, v.b, 90);
  if (tipo === 'u') { plegar(base.id, izquierda, v.b, 90); plegar(base.id, derecha, v.c, 90); }
  if (tipo === 'zeta') { plegar(base.id, izquierda, v.b, 90); plegar(base.id, derecha, v.c, -90); }
  if (tipo === 'cuadrado') {
    const dos = plegar(base.id, derecha, v.b, 90);
    const tres = plegar(dos.id, dos.bordes[2], v.a, 90);
    plegar(tres.id, tres.bordes[2], v.b, 90);
  }
  return modelo;
}

function revisarContorno(puntos) {
  if (!Array.isArray(puntos) || puntos.length < 3) falla('El contorno necesita por lo menos 3 puntos');
  if (Math.abs(areaDe(puntos)) < 0.01) falla('El contorno no encierra nada');
  const n = puntos.length;
  for (let i = 0; i < n; i++) {
    if (Math.hypot(puntos[i][0] - puntos[(i + 1) % n][0], puntos[i][1] - puntos[(i + 1) % n][1]) < 0.05) falla('Hay dos puntos pegados');
    for (let j = i + 2; j < n; j++) if (!(i === 0 && j === n - 1) && seCruzan(puntos[i], puntos[i + 1], puntos[j], puntos[(j + 1) % n])) falla('El contorno se cruza a sí mismo');
  }
}
function seCruzan(a, b, c, d) {
  const giro = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  return giro(a, b, c) * giro(a, b, d) < -TOL && giro(c, d, a) * giro(c, d, b) < -TOL;
}

// ---------- plegar ----------

/** Tramo del lado que todavía no tiene un pliegue: { desde, largo } (el más largo). */
export function tramoLibre(pieza, cara, borde) {
  const { largo } = ladoDe(cara, borde);
  let mejor = { desde: 0, largo: 0 };
  let desde = 0;
  for (const u of hijasDe(pieza, cara.id, borde).map((c) => c.union).sort((a, b) => a.desde - b.desde).concat({ desde: largo, largo: 0 })) {
    if (u.desde - desde > mejor.largo + TOL) mejor = { desde: r3(desde), largo: r3(u.desde - desde) };
    desde = Math.max(desde, u.desde + u.largo);
  }
  return mejor;
}

/**
 * Nace una cara (pestaña, ala, pared) de un lado de otra.
 * @param {{pieza, cara, borde, alto, angulo, desde?, largo?, sesgo?}} op  sesgo = cuánto se achica cada punta (cm)
 */
export function agregarPliegue(original, op) {
  const modelo = copiar(original);
  const pieza = buscarPieza(modelo, op.pieza);
  const cara = buscarCara(pieza, op.cara);
  if (esCurvo(op.borde)) falla('Un lado curvo no se puede plegar');
  if (op.borde === cara.bisagra) falla('Ese lado ya es un pliegue');
  const lado = ladoDe(cara, op.borde);
  const libre = tramoLibre(pieza, cara, op.borde);
  if (libre.largo < 0.05) falla('Ese lado ya tiene un pliegue en todo el largo');
  const alto = medida(op.alto, 'el alto de la cara nueva', { maximo: 1000 });
  const angulo = anguloValido(op.angulo);
  const desde = op.desde === undefined || op.desde === '' ? libre.desde : medida(op.desde, 'Empieza a', { incluyeMinimo: true });
  const largo = op.largo === undefined || op.largo === '' ? Math.min(libre.largo, r3(lado.largo - desde)) : medida(op.largo, 'Largo del pliegue');
  const sesgo = op.sesgo === undefined || op.sesgo === '' ? 0 : medida(op.sesgo, 'Achique de las puntas', { incluyeMinimo: true });
  if (desde + largo > lado.largo + 0.01) falla(`El pliegue se pasa del lado, que mide ${cm(lado.largo)}`);
  if (hijasDe(pieza, cara.id, op.borde).some(({ union: u }) => desde < u.desde + u.largo - 0.01 && u.desde < desde + largo - 0.01)) falla('Se encima con otro pliegue del mismo lado');
  if (sesgo * 2 > largo + TOL) falla('El achique de las puntas es más grande que el pliegue');
  const enPunta = Math.abs(sesgo * 2 - largo) < 0.05;
  const puntos = enPunta ? [[0, 0], [largo, 0], [largo / 2, alto]] : [[0, 0], [largo, 0], [largo - sesgo, alto], [sesgo, alto]];
  const nueva = caraNueva(modelo, puntos);
  nueva.union = { cara: cara.id, borde: op.borde, desde: r3(desde), largo: r3(largo), angulo };
  nueva.bisagra = nueva.bordes[0];
  pieza.caras.push(nueva);
  return modelo;
}

function anguloValido(valor) {
  const n = leerNumero(valor);
  if (!Number.isFinite(n) || valor === '') falla('Falta el ángulo');
  if (Math.abs(n) > 180) falla('El ángulo va de 0 a 180');
  return n;
}

export function cambiarAngulo(original, { pieza, cara, angulo }) {
  const modelo = copiar(original);
  const c = buscarCara(buscarPieza(modelo, pieza), cara);
  if (!c.union) falla('La cara base no tiene pliegue');
  c.union.angulo = anguloValido(angulo);
  return modelo;
}

// ---------- partir una cara con una línea (cortar o doblar) ----------

/** Parte la cara por la recta a→b. Devuelve los dos contornos { izq, der } con sus lados. */
function partirCara(modelo, pieza, cara, a, b) {
  const largo = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (largo < 0.05) falla('Marcá dos puntos separados');
  const lado = (p) => ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / largo;
  const s = cara.puntos.map((p) => { const v = lado(p); return Math.abs(v) < 0.01 ? 0 : v; });
  const izq = { puntos: [], bordes: [] };
  const der = { puntos: [], bordes: [] };
  const poner = (l, p, borde) => { l.puntos.push(p); l.bordes.push(borde); };
  const nuevoIzq = nuevoId(modelo, 'b');
  const nuevoDer = nuevoId(modelo, 'b');
  let cruces = 0;
  let bisagraPartida = null; // nombre del otro pedazo, si la recta atraviesa el pliegue de unión
  const n = cara.puntos.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const [p, q, borde] = [cara.puntos[i], cara.puntos[j], cara.bordes[i]];
    if (s[i] === 0) {
      cruces += 1;
      if (s[j] === 0) falla('La línea pasa por un lado de la cara: movela un poco');
      poner(izq, p, s[j] > 0 ? borde : nuevoIzq);
      poner(der, p, s[j] < 0 ? borde : nuevoDer);
      continue;
    }
    const mio = s[i] > 0 ? izq : der;
    if (s[i] * s[j] >= 0) { poner(mio, p, borde); continue; }
    cruces += 1;
    const t = s[i] / (s[i] - s[j]);
    const x = punto(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t);
    const hastaX = Math.hypot(x[0] - p[0], x[1] - p[1]);
    // El nombre del lado se queda con el pedazo donde está su pliegue; el otro pedazo estrena nombre.
    let quedaEnElSegundo = false;
    for (const h of hijasDe(pieza, cara.id, borde)) {
      if (h.union.desde >= hastaX - 0.01) { quedaEnElSegundo = true; h.union.desde = r3(Math.max(0, h.union.desde - hastaX)); } else if (h.union.desde + h.union.largo > hastaX + 0.01) falla('La línea cruza un pliegue: sacalo primero, o hacé el corte antes de plegar');
    }
    const otro = nuevoId(modelo, esCurvo(borde) ? 'c' : 'b');
    if (borde === cara.bisagra) bisagraPartida = otro;
    poner(mio, p, quedaEnElSegundo ? otro : borde);
    poner(mio, x, s[i] > 0 ? nuevoIzq : nuevoDer);
    poner(s[i] > 0 ? der : izq, x, quedaEnElSegundo ? borde : otro);
  }
  if (cruces !== 2) falla(cruces < 2 ? 'La línea no atraviesa la cara de lado a lado' : 'La línea atraviesa la cara más de una vez');
  const huecos = { izq: [], der: [] };
  for (const hueco of cara.huecos) {
    const lados = contornoDeHueco(hueco).map(lado);
    if (lados.every((v) => v > -0.01)) huecos.izq.push(hueco);
    else if (lados.every((v) => v < 0.01)) huecos.der.push(hueco);
    else falla('La línea pasa por un agujero');
  }
  return { bisagraPartida, izq: { ...izq, huecos: huecos.izq, corte: nuevoIzq }, der: { ...der, huecos: huecos.der, corte: nuevoDer } };
}

/** Qué mitad es la "fija": la que está pegada al resto de la pieza; en la cara base, la más grande. */
function mitadFija(cara, partes) {
  if (partes.bisagraPartida) return null;
  if (cara.bisagra) return partes.izq.bordes.includes(cara.bisagra) ? 'izq' : 'der';
  return Math.abs(areaDe(partes.izq.puntos)) >= Math.abs(areaDe(partes.der.puntos)) ? 'izq' : 'der';
}

/** Dobla la cara por la recta a→b: la mitad suelta pasa a ser otra cara. */
export function doblarPorLinea(original, { pieza: piezaId, cara: caraId, a, b, angulo }) {
  const modelo = copiar(original);
  const pieza = buscarPieza(modelo, piezaId);
  const cara = buscarCara(pieza, caraId);
  const valido = anguloValido(angulo);
  const partes = partirCara(modelo, pieza, cara, a, b);
  const fija = mitadFija(cara, partes);
  if (!fija) falla('La línea cruza el pliegue que une esta cara con la otra');
  const queda = partes[fija];
  const dobla = partes[fija === 'izq' ? 'der' : 'izq'];
  Object.assign(cara, { puntos: queda.puntos, bordes: queda.bordes, huecos: queda.huecos });
  const l = ladoDe(cara, queda.corte);
  const aLaCaraNueva = ([x, y]) => punto((x - l.q[0]) * -l.d[0] + (y - l.q[1]) * -l.d[1], (x - l.q[0]) * l.d[1] + (y - l.q[1]) * -l.d[0]);
  const giroDelEje = (Math.atan2(-l.d[1], -l.d[0]) * 180) / Math.PI;
  const nueva = {
    id: nuevoId(modelo, 'k'), puntos: dobla.puntos.map(aLaCaraNueva), bordes: dobla.bordes, bisagra: dobla.corte,
    union: { cara: cara.id, borde: queda.corte, desde: 0, largo: r3(l.largo), angulo: valido },
    huecos: dobla.huecos.map((x) => {
      const [hx, hy] = aLaCaraNueva([x.x, x.y]);
      return { ...x, x: hx, y: hy, ...(x.giro !== undefined ? { giro: r3(x.giro - giroDelEje) } : {}), ...(x.puntos ? { puntos: x.puntos.map((p) => girar(p, -giroDelEje)) } : {}) };
    }),
  };
  for (const h of hijasDe(pieza, cara.id)) if (nueva.bordes.includes(h.union.borde)) h.union.cara = nueva.id;
  pieza.caras.push(nueva);
  return modelo;
}

/** Corta por la recta a→b y saca un pedazo. sacar = 'chico' | 'grande' (por superficie). */
export function cortarPorLinea(original, { pieza: piezaId, cara: caraId, a, b, sacar = 'chico' }) {
  const modelo = copiar(original);
  const pieza = buscarPieza(modelo, piezaId);
  const cara = buscarCara(pieza, caraId);
  const partes = partirCara(modelo, pieza, cara, a, b);
  const izqGrande = Math.abs(areaDe(partes.izq.puntos)) >= Math.abs(areaDe(partes.der.puntos));
  const queda = (sacar === 'chico') === izqGrande ? partes.izq : partes.der;
  if (partes.bisagraPartida && queda.bordes.includes(partes.bisagraPartida)) cara.bisagra = partes.bisagraPartida;
  if (cara.bisagra && !queda.bordes.includes(cara.bisagra)) falla('Quedaría suelto: ese pedazo es el que está pegado al resto. Elegí sacar el otro');
  Object.assign(cara, { puntos: queda.puntos, bordes: queda.bordes, huecos: queda.huecos });
  acomodarBisagra(cara);
  for (const h of hijasDe(pieza, cara.id)) if (!cara.bordes.includes(h.union.borde)) borrarRama(pieza, h.id);
  return modelo;
}

/** Si un corte acortó el pliegue de unión, corre el plano de la cara para que siga empezando en 0. */
function acomodarBisagra(cara) {
  if (!cara.bisagra) return;
  const l = ladoDe(cara, cara.bisagra);
  const [x1, x2] = [l.p[0], l.q[0]];
  const u = cara.union.desde + cara.union.largo;
  cara.union.desde = r3(u - x2);
  cara.union.largo = r3(x2 - x1);
  if (Math.abs(x1) < TOL) return;
  cara.puntos = cara.puntos.map(([x, y]) => punto(x - x1, y));
  cara.huecos = cara.huecos.map((h) => ({ ...h, x: r3(h.x - x1) }));
}

// ---------- esquinas y muescas ----------

export const TRABAJOS_DE_ESQUINA = [
  { valor: 'chaflan', texto: 'Cortar en diagonal' }, { valor: 'redondeo', texto: 'Redondear' }, { valor: 'muesca', texto: 'Sacar un cuadrado' },
];

/** Trabaja la punta donde empieza el lado `borde`. a = sobre el lado anterior; b = sobre este (redondeo: a = radio). */
export function trabajarEsquina(original, { pieza: piezaId, cara: caraId, borde, trabajo, a, b }) {
  const modelo = copiar(original);
  const pieza = buscarPieza(modelo, piezaId);
  const cara = buscarCara(pieza, caraId);
  const sale = ladoDe(cara, borde);
  const n = cara.puntos.length;
  const entra = ladoDe(cara, cara.bordes[(sale.i + n - 1) % n]);
  const bordeQueEntra = cara.bordes[entra.i];
  if (esCurvo(borde) || esCurvo(bordeQueEntra)) falla('Esa punta es parte de una curva');
  let corteEntra;
  let corteSale;
  let medio = [];
  const p = sale.p;
  if (trabajo === 'redondeo') {
    const radio = medida(a, 'Radio');
    const cruz = entra.d[0] * sale.d[1] - entra.d[1] * sale.d[0];
    const giro = Math.atan2(cruz, entra.d[0] * sale.d[0] + entra.d[1] * sale.d[1]);
    if (Math.abs(giro) < 0.02) falla('Ahí no hay una esquina');
    corteEntra = corteSale = radio * Math.tan(Math.abs(giro) / 2);
    const s = Math.sign(giro);
    const ini = [p[0] - entra.d[0] * corteEntra, p[1] - entra.d[1] * corteEntra];
    const centro = [ini[0] - entra.d[1] * radio * s, ini[1] + entra.d[0] * radio * s];
    const pasos = Math.max(3, Math.ceil(Math.abs(giro) / rad(10)));
    const desde = Math.atan2(ini[1] - centro[1], ini[0] - centro[0]);
    medio = Array.from({ length: pasos + 1 }, (_, i) => punto(centro[0] + radio * Math.cos(desde + (giro * i) / pasos), centro[1] + radio * Math.sin(desde + (giro * i) / pasos)));
  } else {
    corteEntra = medida(a, 'Corte sobre un lado');
    corteSale = medida(b, 'Corte sobre el otro');
    const uno = punto(p[0] - entra.d[0] * corteEntra, p[1] - entra.d[1] * corteEntra);
    const dos = punto(p[0] + sale.d[0] * corteSale, p[1] + sale.d[1] * corteSale);
    medio = trabajo === 'muesca' ? [uno, punto(uno[0] + sale.d[0] * corteSale, uno[1] + sale.d[1] * corteSale), dos] : [uno, dos];
  }
  if (corteEntra > entra.largo - 0.05 || corteSale > sale.largo - 0.05) falla('El corte es más grande que el lado');
  for (const h of hijasDe(pieza, cara.id, bordeQueEntra)) if (h.union.desde + h.union.largo > entra.largo - corteEntra + 0.01) falla('En ese lado hay un pliegue que llega a la punta: hacé el corte antes de plegar');
  for (const h of hijasDe(pieza, cara.id, borde)) {
    if (h.union.desde < corteSale - 0.01) falla('En ese lado hay un pliegue que llega a la punta: hacé el corte antes de plegar');
    h.union.desde = r3(h.union.desde - corteSale);
  }
  const letra = trabajo === 'redondeo' ? 'c' : 'b';
  cara.puntos.splice(sale.i, 1, ...medio);
  cara.bordes.splice(sale.i, 1, ...medio.slice(1).map(() => nuevoId(modelo, letra)), borde);
  acomodarBisagra(cara);
  revisarCara(cara);
  return modelo;
}

/** Muesca en el medio de un lado: recta o en V. */
export function agregarMuesca(original, { pieza: piezaId, cara: caraId, borde, desde, ancho, hondo, forma = 'recta' }) {
  const modelo = copiar(original);
  const pieza = buscarPieza(modelo, piezaId);
  const cara = buscarCara(pieza, caraId);
  if (esCurvo(borde)) falla('En un lado curvo no se puede hacer una muesca');
  if (borde === cara.bisagra) falla('Ese lado es un pliegue');
  if (hijasDe(pieza, cara.id, borde).length) falla('Ese lado ya está plegado: hacé la muesca antes de plegar');
  const l = ladoDe(cara, borde);
  const x = medida(desde, 'Empieza a', { incluyeMinimo: true });
  const w = medida(ancho, 'Ancho de la muesca');
  const h = medida(hondo, 'Hondo de la muesca');
  if (x < 0.05 || x + w > l.largo - 0.05) falla(`La muesca tiene que quedar adentro del lado, que mide ${cm(l.largo)}. En la punta usá "Esquina"`);
  const en = (u, v) => punto(l.p[0] + l.d[0] * u - l.d[1] * v, l.p[1] + l.d[1] * u + l.d[0] * v);
  const medio = forma === 'v' ? [en(x, 0), en(x + w / 2, h), en(x + w, 0)] : [en(x, 0), en(x, h), en(x + w, h), en(x + w, 0)];
  cara.puntos.splice(l.i + 1, 0, ...medio);
  cara.bordes.splice(l.i + 1, 0, ...medio.map(() => nuevoId(modelo, 'b')));
  revisarCara(cara);
  return modelo;
}

/** El contorno no se cruza y ningún agujero quedó afuera. */
function revisarCara(cara) {
  const n = cara.puntos.length;
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) if (!(i === 0 && j === n - 1) && seCruzan(cara.puntos[i], cara.puntos[i + 1], cara.puntos[j], cara.puntos[(j + 1) % n])) falla('El corte se cruza con otro lado de la cara');
  cara.huecos.forEach((h) => revisarHueco(cara, h));
}

// ---------- agujeros ----------

const girar = ([x, y], g) => (g ? punto(x * Math.cos(rad(g)) - y * Math.sin(rad(g)), x * Math.sin(rad(g)) + y * Math.cos(rad(g))) : [x, y]);

/** Contorno de un agujero, en el plano de la cara. */
export function contornoDeHueco(h) {
  let puntos;
  if (h.forma === 'redondo') puntos = Array.from({ length: 32 }, (_, i) => [(h.d / 2) * Math.cos((Math.PI * i) / 16), (h.d / 2) * Math.sin((Math.PI * i) / 16)]);
  else if (h.forma === 'libre') puntos = h.puntos;
  else if (h.forma === 'ranura') {
    // Rectángulo con las dos puntas redondas; a = largo total, b = ancho.
    const r = h.b / 2;
    const media = (cx, desde) => Array.from({ length: 13 }, (_, i) => [cx + r * Math.cos(desde + (Math.PI * i) / 12), r * Math.sin(desde + (Math.PI * i) / 12)]);
    puntos = [...media(h.a / 2 - r, -Math.PI / 2), ...media(r - h.a / 2, Math.PI / 2)];
  } else puntos = [[-h.a / 2, -h.b / 2], [h.a / 2, -h.b / 2], [h.a / 2, h.b / 2], [-h.a / 2, h.b / 2]];
  return puntos.map((p) => girar(p, h.giro || 0)).map(([x, y]) => [h.x + x, h.y + y]);
}

function revisarHueco(cara, hueco) {
  const mio = contornoDeHueco(hueco);
  const contorno = cara.puntos.map(aObjeto);
  const cortaA = (puntos) => mio.some((p, i) => puntos.some((q, j) => seCruzan(p, mio[(i + 1) % mio.length], q, puntos[(j + 1) % puntos.length])));
  if (mio.some((p) => !puntoEnPoligono(aObjeto(p), contorno, 0.001)) || cortaA(cara.puntos)) falla('El agujero se sale de la cara');
  for (const otro of cara.huecos) {
    if (otro.id === hueco.id) continue;
    const suyo = contornoDeHueco(otro);
    if (cortaA(suyo) || puntoEnPoligono(aObjeto(mio[0]), suyo.map(aObjeto), 0) || puntoEnPoligono(aObjeto(suyo[0]), mio.map(aObjeto), 0)) falla('Se encima con otro agujero');
  }
}

function huecoDesde(valores, x, y) {
  const { forma } = valores;
  const h = { forma, x: r3(x), y: r3(y) };
  if (forma === 'redondo') h.d = medida(valores.d, 'Diámetro');
  else if (forma === 'libre') { revisarContorno(valores.puntos); h.puntos = valores.puntos.map(([a, b]) => punto(a, b)); } else {
    h.a = medida(valores.a, 'Ancho del agujero');
    h.b = medida(valores.b, 'Alto del agujero');
    if (forma === 'ranura' && h.a <= h.b) falla('En una ranura el largo tiene que ser más que el ancho');
    h.giro = valores.giro === '' || valores.giro === undefined ? 0 : medida(valores.giro, 'Giro', { minimo: -360, maximo: 360, incluyeMinimo: true });
  }
  return h;
}

/**
 * Agujero, o varios iguales en filas y columnas (rejilla).
 * @param {{pieza, cara, forma, x, y, d?, a?, b?, giro?, puntos?, columnas?, pasoX?, filas?, pasoY?}} op  x, y = centro del primero
 */
export function agregarHueco(original, op) {
  const modelo = copiar(original);
  const cara = buscarCara(buscarPieza(modelo, op.pieza), op.cara);
  const x = medida(op.x, 'Posición a lo ancho', { minimo: -2000, incluyeMinimo: true });
  const y = medida(op.y, 'Posición a lo alto', { minimo: -2000, incluyeMinimo: true });
  const veces = (v, nombre) => { const n = v === undefined || v === '' ? 1 : medida(v, nombre, { maximo: 60 }); return Number.isInteger(n) ? n : falla(`${nombre}: tiene que ser un número entero`); };
  const columnas = veces(op.columnas, 'Columnas');
  const filas = veces(op.filas, 'Filas');
  const pasoX = columnas > 1 ? medida(op.pasoX, 'Separación entre columnas') : 0;
  const pasoY = filas > 1 ? medida(op.pasoY, 'Separación entre filas') : 0;
  if (cara.huecos.length + columnas * filas > 400) falla('Son más de 400 agujeros en una cara');
  for (let f = 0; f < filas; f++) {
    for (let c = 0; c < columnas; c++) {
      const hueco = { id: nuevoId(modelo, 'h'), ...huecoDesde(op, x + c * pasoX, y + f * pasoY) };
      revisarHueco(cara, hueco);
      cara.huecos.push(hueco);
    }
  }
  return modelo;
}

export function cambiarHueco(original, { pieza, cara: caraId, hueco: id, ...valores }) {
  const modelo = copiar(original);
  const cara = buscarCara(buscarPieza(modelo, pieza), caraId);
  const i = cara.huecos.findIndex((h) => h.id === id);
  if (i < 0) falla('Ese agujero ya no está');
  const v = { ...cara.huecos[i], ...valores };
  const nuevo = { id, ...huecoDesde(v, medida(v.x, 'Posición a lo ancho', { minimo: -2000, incluyeMinimo: true }), medida(v.y, 'Posición a lo alto', { minimo: -2000, incluyeMinimo: true })) };
  revisarHueco(cara, nuevo);
  cara.huecos[i] = nuevo;
  return modelo;
}

// ---------- cambiar medidas, borrar, mover partes ----------

/** Cambia lo que mide un lado: lo que está más allá se corre. Las caras plegadas en todo el largo acompañan. */
export function cambiarLargoDeLado(original, { pieza: piezaId, cara: caraId, borde, largo }) {
  const modelo = copiar(original);
  const pieza = buscarPieza(modelo, piezaId);
  const nuevo = medida(largo, 'Medida del lado', { maximo: 1000 });
  estirar(pieza, buscarCara(pieza, caraId), borde, nuevo);
  return modelo;
}

function estirar(pieza, cara, borde, nuevo) {
  if (esCurvo(borde)) falla('Un lado curvo no se estira');
  let l = ladoDe(cara, borde);
  const delta = nuevo - l.largo;
  if (Math.abs(delta) < 0.0005) return;
  // Se corre la punta final del lado; si ahí está el pliegue que une la cara, se corre la otra.
  if (cara.bisagra && borde !== cara.bisagra && Math.abs(l.q[1]) < 0.01) l = { p: l.q, q: l.p, largo: l.largo, d: [-l.d[0], -l.d[1]] };
  const antes = new Map(cara.bordes.map((b) => [b, ladoDe(cara, b).largo]));
  const avance = (p) => (p[0] - l.p[0]) * l.d[0] + (p[1] - l.p[1]) * l.d[1];
  const corre = (p) => avance(p) > l.largo - 0.01;
  cara.puntos = cara.puntos.map((p) => (corre(p) ? punto(p[0] + l.d[0] * delta, p[1] + l.d[1] * delta) : p));
  cara.huecos = cara.huecos.map((h) => (corre([h.x, h.y]) ? { ...h, x: r3(h.x + l.d[0] * delta), y: r3(h.y + l.d[1] * delta) } : h));
  if (areaDe(cara.puntos) <= 0.01) falla('Con esa medida la cara desaparece');
  if (cara.bisagra) {
    const b = ladoDe(cara, cara.bisagra);
    if (Math.abs(b.p[1]) > 0.01 || Math.abs(b.q[1]) > 0.01 || Math.abs(b.p[0]) > 0.01 || Math.abs(b.largo - cara.union.largo) > 0.02) falla('Esa medida mueve el pliegue: cambiá la de la cara de donde nace');
  }
  revisarCara(cara);
  for (const b of cara.bordes) {
    const despues = ladoDe(cara, b).largo;
    const era = antes.get(b);
    for (const h of hijasDe(pieza, cara.id, b)) {
      const entero = h.union.desde < 0.01 && Math.abs(h.union.largo - era) < 0.02;
      if (entero && Math.abs(despues - era) > 0.0005) {
        const eraLaBisagra = ladoDe(h, h.bisagra).largo;
        h.union.largo = r3(despues);
        if (eraLaBisagra + despues - era <= 0.05) falla('Con esa medida una cara plegada desaparece');
        estirar(pieza, h, h.bisagra, eraLaBisagra + despues - era);
      } else if (h.union.desde + h.union.largo > despues + 0.02) falla('El lado queda más corto que su pliegue');
    }
  }
}

function borrarRama(pieza, caraId) {
  for (const h of hijasDe(pieza, caraId)) borrarRama(pieza, h.id);
  pieza.caras = pieza.caras.filter((c) => c.id !== caraId);
}

/** Borra un agujero, una cara plegada (con todo lo que nace de ella) o una parte entera. */
export function borrar(original, { pieza: piezaId, cara: caraId = null, hueco = null }) {
  const modelo = copiar(original);
  const pieza = buscarPieza(modelo, piezaId);
  if (hueco) { const c = buscarCara(pieza, caraId); c.huecos = c.huecos.filter((h) => h.id !== hueco); return modelo; }
  if (caraId && buscarCara(pieza, caraId).union) { borrarRama(pieza, caraId); return modelo; }
  modelo.piezas = modelo.piezas.filter((p) => p.id !== piezaId);
  return modelo;
}

/** Cambia nombre, posición, giro o medidas (caño) de una parte. */
export function cambiarParte(original, { pieza: id, nombre, pos, giro, d1, d2, alto }) {
  const modelo = copiar(original);
  const p = buscarPieza(modelo, id);
  if (nombre !== undefined) p.nombre = String(nombre).slice(0, 40);
  if (pos) p.pos = pos.map((v) => r3(medida(v, 'Posición', { minimo: -2000, incluyeMinimo: true })));
  if (giro) p.giro = giro.map((v) => r3(medida(v, 'Giro', { minimo: -3600, maximo: 3600, incluyeMinimo: true }) % 360));
  if (p.tipo === 'tubo') {
    if (d1 !== undefined) p.d1 = medida(d1, 'Diámetro de abajo', { maximo: 1000 });
    if (d2 !== undefined) p.d2 = medida(d2, 'Diámetro de arriba', { maximo: 1000 });
    if (alto !== undefined) p.alto = medida(alto, 'Largo', { maximo: 1000 });
  }
  return modelo;
}

export function duplicarParte(original, piezaId) {
  const modelo = copiar(original);
  if (modelo.piezas.length >= 30) falla('Ya hay 30 partes: es el máximo');
  const p = copiar(buscarPieza(modelo, piezaId));
  const caja = cajaDelModelo({ piezas: [p] });
  p.id = nuevoId(modelo, 'p');
  p.pos[0] = r3(p.pos[0] + caja.max[0] - caja.min[0] + 5);
  modelo.piezas.push(p);
  return modelo;
}

// ---------- del plano al espacio ----------

const suma = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

function rotar(v, [gx, gy, gz]) {
  let [x, y, z] = v;
  [y, z] = [y * Math.cos(rad(gx)) - z * Math.sin(rad(gx)), y * Math.sin(rad(gx)) + z * Math.cos(rad(gx))];
  [x, z] = [x * Math.cos(rad(gy)) + z * Math.sin(rad(gy)), -x * Math.sin(rad(gy)) + z * Math.cos(rad(gy))];
  [x, y] = [x * Math.cos(rad(gz)) - y * Math.sin(rad(gz)), x * Math.sin(rad(gz)) + y * Math.cos(rad(gz))];
  return [x, y, z];
}

/** Marco (origen y ejes) de una parte en el espacio. Z es para arriba. */
export const marcoDeParte = (p) => ({ o: p.pos, x: rotar([1, 0, 0], p.giro), y: rotar([0, 1, 0], p.giro), z: rotar([0, 0, 1], p.giro) });

/** Cuánto gira la chapa en el pliegue (grados, con signo): 180 − el ángulo entre las caras. */
export const giroDelPliegue = (angulo) => (angulo < 0 ? -1 : 1) * (180 - Math.abs(angulo));

/**
 * Marco de cada cara: Map(caraId → {o, x, y, z}). plegado = 0 (chapa abierta) a 1 (pieza terminada).
 */
export function marcosDeCaras(pieza, plegado = 1, base = marcoDeParte(pieza)) {
  const marcos = new Map();
  const recorrer = (cara, marco) => {
    marcos.set(cara.id, marco);
    for (const h of hijasDe(pieza, cara.id)) {
      const l = ladoDe(cara, h.union.borde);
      const u = h.union.desde + h.union.largo;
      const eje = (a, b) => suma(suma([0, 0, 0], marco.x, a), marco.y, b);
      const o = suma(suma(marco.o, marco.x, l.p[0] + l.d[0] * u), marco.y, l.p[1] + l.d[1] * u);
      const x = eje(-l.d[0], -l.d[1]);
      const afuera = eje(l.d[1], -l.d[0]);
      const g = rad(giroDelPliegue(h.union.angulo) * plegado);
      const y = suma(suma([0, 0, 0], afuera, Math.cos(g)), marco.z, Math.sin(g));
      recorrer(h, { o, x, y, z: cruz(x, y) });
    }
  };
  const raiz = pieza.caras.find((c) => !c.union);
  if (raiz) recorrer(raiz, base);
  return marcos;
}

export const alEspacio = (marco, [x, y]) => suma(suma(marco.o, marco.x, x), marco.y, y);

/** Puntos en el espacio de los aros de un caño: { abajo, arriba }. */
export function arosDeTubo(p, n = 32) {
  const m = marcoDeParte(p);
  const aro = (d, h) => Array.from({ length: n }, (_, i) => suma(alEspacio(m, [(d / 2) * Math.cos((2 * Math.PI * i) / n), (d / 2) * Math.sin((2 * Math.PI * i) / n)]), m.z, h));
  return { abajo: aro(p.d1, 0), arriba: aro(p.d2, p.alto) };
}

/** Caja que encierra todo: { min, max } o null. */
export function cajaDelModelo(modelo, plegado = 1) {
  const puntos = modelo.piezas.flatMap((p) => {
    if (p.tipo === 'tubo') { const a = arosDeTubo(p, 16); return [...a.abajo, ...a.arriba]; }
    const marcos = marcosDeCaras(p, plegado);
    return p.caras.flatMap((c) => c.puntos.map((q) => alEspacio(marcos.get(c.id), q)));
  });
  if (!puntos.length) return null;
  const de = (f) => [0, 1, 2].map((i) => r3(f(...puntos.map((q) => q[i]))));
  return { min: de(Math.min), max: de(Math.max) };
}

// ---------- desplegado ----------

/** El abanico de un cono abierto: radio grande, radio chico y cuánto abre (grados). null si es un caño. */
export function abanicoDe({ d1, d2, alto }) {
  if (Math.abs(d1 - d2) < 0.001) return null;
  const [grande, chico] = [Math.max(d1, d2) / 2, Math.min(d1, d2) / 2];
  const lado = Math.hypot(alto, grande - chico);
  const R = (lado * grande) / (grande - chico);
  return { R, r: R - lado, abre: (360 * grande) / R };
}

/** Contorno abierto de un caño o de un cono. */
function desplegarTubo(tubo) {
  const abanico = abanicoDe(tubo);
  if (!abanico) return rectangulo(Math.PI * tubo.d1, tubo.alto);
  const { R, r } = abanico;
  const abre = rad(abanico.abre);
  const arco = (r, al, n = 40) => Array.from({ length: n + 1 }, (_, i) => { const t = (al ? 1 : -1) * (abre / 2 - (abre * i) / n) + Math.PI / 2; return [r * Math.cos(t), r * Math.sin(t)]; });
  return [...arco(R, false), ...arco(r, true)];
}

/** Una parte abierta en el plano. caras: con su marco 2D { o, x, y } dentro del desplegado. */
export function desplegar(pieza) {
  if (pieza.tipo === 'tubo') { const contorno = desplegarTubo(pieza); return { caras: [], contorno, caja: cajaDePuntos(contorno), m2: Math.abs(areaDe(contorno)) / 10000, encima: false, medida: medidaDeChapa([contorno], []) }; }
  const marcos = marcosDeCaras(pieza, 0, { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] });
  const caras = pieza.caras.map((cara) => { const marco = marcos.get(cara.id); return { cara, marco, puntos: cara.puntos.map((p) => alEspacio(marco, p).slice(0, 2)) }; });
  const m2 = caras.reduce((s, { cara }) => s + areaDe(cara.puntos) - cara.huecos.reduce((t, h) => t + Math.abs(areaDe(contornoDeHueco(h))), 0), 0) / 10000;
  const pliegues = caras.filter((c) => c.cara.union).map((c) => c.marco.x);
  return { caras, contorno: null, caja: cajaDePuntos(caras.flatMap((c) => c.puntos)), m2, encima: hayEncimadas(caras), medida: medidaDeChapa(caras.map((c) => c.puntos), pliegues) };
}

/** ¿Al abrir la pieza una cara queda encima de otra? Entonces no sale de una sola chapa. */
function hayEncimadas(caras) {
  // Se achica un pelo cada cara hacia su centro: los lados que se tocan no cuentan como encimados.
  const chicas = caras.map(({ puntos }) => { const c = [0, 1].map((k) => puntos.reduce((s, p) => s + p[k], 0) / puntos.length); return puntos.map((p) => [c[0] + (p[0] - c[0]) * 0.995, c[1] + (p[1] - c[1]) * 0.995]); });
  const cruzan = (a, b) => a.some((p, i) => b.some((q, j) => seCruzan(p, a[(i + 1) % a.length], q, b[(j + 1) % b.length])));
  const adentro = (a, b) => puntoEnPoligono(aObjeto(a[0]), b.map(aObjeto), 0);
  return chicas.some((a, i) => chicas.some((b, j) => j > i && (cruzan(a, b) || adentro(a, b) || adentro(b, a))));
}

/**
 * Rectángulo de chapa de donde sale. Si todos los pliegues son paralelos, el desarrollo es la medida
 * cruzada a los pliegues (como en cualquier plegado); si no, el lado más corto.
 */
function medidaDeChapa(contornos, pliegues) {
  const puntos = contornos.flat();
  const paralelos = pliegues.length > 0 && pliegues.every((p) => Math.abs(p[0] * pliegues[0][1] - p[1] * pliegues[0][0]) < 0.001);
  const medir = (g) => { const c = cajaDePuntos(puntos.map((p) => girar(p, -g))); return [c.x2 - c.x1, c.y2 - c.y1]; };
  if (paralelos) {
    const [largo, desarrollo] = medir((Math.atan2(pliegues[0][1], pliegues[0][0]) * 180) / Math.PI);
    return { desarrolloCm: redondear(desarrollo, 1), largoCm: redondear(largo, 1) };
  }
  let mejor = medir(0); // como está dibujada; solo se gira si así entra en un rectángulo más chico
  for (const c of contornos) {
    c.forEach((p, i) => {
      const q = c[(i + 1) % c.length];
      const [a, b] = medir((Math.atan2(q[1] - p[1], q[0] - p[0]) * 180) / Math.PI);
      if (a * b < mejor[0] * mejor[1] - 0.01) mejor = [a, b];
    });
  }
  return { desarrolloCm: redondear(Math.min(...mejor), 1), largoCm: redondear(Math.max(...mejor), 1) };
}

/** Lo que hay que saber de cada parte para cortarla. */
export function resumenDelTaller(modelo) {
  return modelo.piezas.map((p) => {
    const d = desplegar(p);
    return { id: p.id, nombre: p.nombre, ...d.medida, m2: redondear(d.m2, 3), encima: d.encima, pliegues: p.caras ? p.caras.length - 1 : 0, agujeros: p.caras ? p.caras.reduce((s, c) => s + c.huecos.length, 0) : 0 };
  });
}

/** Avisos y errores para la nota. */
export function validarTaller(modelo, config) {
  if (!modelo?.piezas?.length) return [];
  const problemas = [];
  if (!modeloSano(modelo)) return [{ nivel: 'error', campo: 'taller', mensaje: 'El diseño 3D está dañado: abrilo y rehacelo' }];
  for (const r of resumenDelTaller(modelo)) {
    if (r.encima) problemas.push({ nivel: 'aviso', campo: 'taller', mensaje: `${r.nombre}: abierta, una cara queda encima de otra. No sale de una sola chapa` });
    const [corto, largo] = [Math.min(r.desarrolloCm, r.largoCm), Math.max(r.desarrolloCm, r.largoCm)];
    if (config && (corto > config.anchoChapaCm || largo > config.largoMaximoChapaCm)) problemas.push({ nivel: 'aviso', campo: 'taller', mensaje: `${r.nombre}: abierta mide ${cm(r.desarrolloCm)} × ${cm(r.largoCm)} y no entra en una chapa de ${config.anchoChapaCm} × ${config.largoMaximoChapaCm}` });
  }
  return problemas;
}

/** ¿Lo guardado se puede dibujar? (números de verdad y uniones que existen) */
export function modeloSano(modelo) {
  const num = (l) => Array.isArray(l) && l.every(Number.isFinite);
  try {
    return Array.isArray(modelo.piezas) && modelo.piezas.every((p) => num(p.pos) && num(p.giro) && (p.tipo === 'tubo' ? num([p.d1, p.d2, p.alto])
      : p.caras.filter((c) => !c.union).length === 1 && p.caras.every((c) => c.puntos.length >= 3 && c.puntos.length === c.bordes.length && c.puntos.every(num) && c.huecos.every((h) => contornoDeHueco(h).every(num))
        && (!c.union || (num([c.union.desde, c.union.largo, c.union.angulo]) && buscarCara(p, c.union.cara).bordes.includes(c.union.borde))))
        && marcosDeCaras(p).size === p.caras.length));
  } catch { return false; }
}

// ---------- imán ----------

/** Lado más cercano a un punto de la cara: { borde, distancia, avance }. */
export function ladoMasCercano(cara, [x, y], { sinCurvos = false } = {}) {
  let mejor = null;
  cara.bordes.forEach((borde) => {
    if (sinCurvos && esCurvo(borde)) return;
    const l = ladoDe(cara, borde);
    const distancia = distanciaASegmento({ x, y }, aObjeto(l.p), aObjeto(l.q));
    if (!mejor || distancia < mejor.distancia) mejor = { borde, distancia, avance: Math.min(l.largo, Math.max(0, (x - l.p[0]) * l.d[0] + (y - l.p[1]) * l.d[1])) };
  });
  return mejor;
}

/** Punta más cercana: devuelve el lado que empieza ahí. */
export function puntaMasCercana(cara, [x, y]) {
  const i = cara.puntos.reduce((m, p, k) => (Math.hypot(p[0] - x, p[1] - y) < Math.hypot(cara.puntos[m][0] - x, cara.puntos[m][1] - y) ? k : m), 0);
  return cara.bordes[i];
}

/** Acomoda un punto: a una punta, a la mitad o al borde de un lado, o al medio centímetro. */
export function imanar(cara, [x, y], alcance = 1) {
  const cerca = (p) => Math.hypot(p[0] - x, p[1] - y) < alcance;
  const punta = cara.puntos.find(cerca);
  if (punta) return [...punta];
  for (const b of cara.bordes) if (!esCurvo(b)) { const l = ladoDe(cara, b); const m = punto((l.p[0] + l.q[0]) / 2, (l.p[1] + l.q[1]) / 2); if (cerca(m)) return m; }
  const { borde, distancia, avance } = ladoMasCercano(cara, [x, y]);
  const medio = (v) => Math.round(v * 2) / 2;
  if (distancia < alcance) { const l = ladoDe(cara, borde); const u = Math.min(l.largo, medio(avance)); return punto(l.p[0] + l.d[0] * u, l.p[1] + l.d[1] * u); }
  return [medio(x), medio(y)];
}
