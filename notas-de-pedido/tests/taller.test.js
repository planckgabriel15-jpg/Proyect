// Taller de chapa: pliegues, cortes, agujeros y desplegado.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../src/logica/taller.js';
import { tablaDeCorte, svgDelTaller, svgDesplegado, svgIsometrico, acomodarDesplegado, aLaCara } from '../src/vistas2d/tallerSvg.js';

const nuevo = (tipo, v) => T.agregarParte(T.modeloVacio(), tipo, v);
const p0 = (m) => m.piezas[0];
const base = (m) => p0(m).caras[0];
const ref = (m, k = 0) => ({ pieza: p0(m).id, cara: p0(m).caras[k].id });
const cerca = (a, b, t = 0.01) => assert.ok(Math.abs(a - b) <= t, `${a} ≈ ${b}`);
const tam = (m, f = 1) => { const c = T.cajaDelModelo(m, f); return [0, 1, 2].map((i) => c.max[i] - c.min[i]); };

test('bandeja 40 × 30 × 5: plegada mide eso y abierta 50 × 40', () => {
  const m = nuevo('bandeja', { a: 40, b: '30', h: 5 });
  tam(m).forEach((v, i) => cerca(v, [40, 30, 5][i]));
  tam(m, 0).forEach((v, i) => cerca(v, [50, 40, 0][i]));
  const [r] = T.resumenDelTaller(m);
  assert.deepEqual([r.desarrolloCm, r.largoCm, r.pliegues, r.encima], [40, 50, 4, false]);
  cerca(r.m2, (40 * 30 + 2 * 40 * 5 + 2 * 30 * 5) / 10000, 0.0006);
});

test('L, U y Z: el desarrollo es la suma de los lados, cruzado a los pliegues', () => {
  const medidas = (m) => { const [r] = T.resumenDelTaller(m); return [r.desarrolloCm, r.largoCm]; };
  assert.deepEqual(medidas(nuevo('ele', { a: 10, b: 15, l: 8 })), [25, 8]);
  assert.deepEqual(medidas(nuevo('u', { a: 20, b: 5, c: 7, l: 244 })), [32, 244]);
  const z = nuevo('zeta', { a: 10, b: 3, c: 4, l: 100 });
  assert.deepEqual(medidas(z), [17, 100]);
  cerca(tam(z)[2], 7); // un ala para arriba y la otra para abajo
  const cano = nuevo('cuadrado', { a: 10, b: 5, l: 50 });
  assert.deepEqual(medidas(cano), [30, 50]);
  tam(cano).forEach((v, i) => cerca(v, [10, 50, 5][i]));
});

test('el ángulo es el que queda entre las caras: 135 queda medio abierto, 180 plano, 0 dobladillo', () => {
  const con = (angulo) => { const m = nuevo('chapa', { a: 10, b: 20 }); return T.agregarPliegue(m, { ...ref(m), borde: base(m).bordes[1], alto: 4, angulo }); };
  cerca(tam(con(135))[0], 10 + 4 * Math.SQRT1_2);
  cerca(tam(con(180))[0], 14);
  cerca(tam(con(0))[0], 10);
  cerca(tam(con(-90))[2], 4);
  assert.throws(() => con(''), /Falta el ángulo/);
  assert.throws(() => con(200), /0 a 180/);
});

test('pliegue en un tramo del lado, con puntas achicadas; no se encima ni se pasa', () => {
  let m = nuevo('chapa', { a: 30, b: 20 });
  const borde = base(m).bordes[0];
  m = T.agregarPliegue(m, { ...ref(m), borde, alto: 5, angulo: 90, desde: 0, largo: 10, sesgo: 1 });
  assert.deepEqual(p0(m).caras[1].puntos, [[0, 0], [10, 0], [9, 5], [1, 5]]);
  assert.deepEqual(T.tramoLibre(p0(m), base(m), borde), { desde: 10, largo: 20 });
  assert.throws(() => T.agregarPliegue(m, { ...ref(m), borde, alto: 5, angulo: 90, desde: 5, largo: 10 }), /encima/);
  assert.throws(() => T.agregarPliegue(m, { ...ref(m), borde, alto: 5, angulo: 90, desde: 15, largo: 20 }), /mide 30/);
  assert.throws(() => T.agregarPliegue(m, { ...ref(m), borde, alto: '', angulo: 90 }), /Falta/);
  // Sin decir dónde, usa lo que queda libre.
  m = T.agregarPliegue(m, { ...ref(m), borde, alto: 5, angulo: 90 });
  assert.deepEqual([p0(m).caras[2].union.desde, p0(m).caras[2].union.largo], [10, 20]);
});

test('doblar por una línea: la superficie no cambia y el agujero viaja con su mitad', () => {
  let m = nuevo('chapa', { a: 40, b: 20 });
  m = T.agregarHueco(m, { ...ref(m), forma: 'redondo', x: 35, y: 5, d: 3 });
  m = T.doblarPorLinea(m, { ...ref(m), a: [30, 0], b: [30, 20], angulo: 90 });
  assert.equal(p0(m).caras.length, 2);
  tam(m).forEach((v, i) => cerca(v, [30, 20, 10][i]));
  tam(m, 0).forEach((v, i) => cerca(v, [40, 20, 0][i]));
  assert.deepEqual([base(m).huecos.length, p0(m).caras[1].huecos.length], [0, 1]);
  // En el desplegado el agujero sigue en el mismo lugar.
  const d = T.desplegar(p0(m)).caras[1];
  const [x, y] = T.alEspacio(d.marco, [d.cara.huecos[0].x, d.cara.huecos[0].y]);
  cerca(x, 35); cerca(y, 5);
  assert.throws(() => T.doblarPorLinea(m, { ...ref(m, 1), a: [5, -1], b: [5, 30], angulo: 90 }), /cruza el pliegue/);
});

test('cortar una pestaña a lo alto acorta su pliegue y no la corre de lugar', () => {
  let m = nuevo('chapa', { a: 40, b: 20 });
  m = T.agregarPliegue(m, { ...ref(m), borde: base(m).bordes[0], alto: 5, angulo: 180 });
  for (const [x, queda] of [[10, [0, 30]], [30, [10, 40]]]) {
    const c = T.cortarPorLinea(m, { ...ref(m, 1), a: [x, -1], b: [x, 9] });
    const cara = T.desplegar(p0(c)).caras[1];
    const xs = cara.puntos.map((q) => q[0]);
    cerca(Math.min(...xs), queda[0]); cerca(Math.max(...xs), queda[1]);
    cerca(p0(c).caras[1].union.largo, 30);
    assert.ok(T.modeloSano(c));
  }
});

test('doblar una cara que ya tiene pliegues: los que quedan del otro lado siguen pegados', () => {
  let m = nuevo('chapa', { a: 40, b: 20 });
  m = T.agregarPliegue(m, { ...ref(m), borde: base(m).bordes[1], alto: 3, angulo: 90 });
  m = T.doblarPorLinea(m, { ...ref(m), a: [30, 0], b: [30, 20], angulo: 90 });
  assert.ok(T.modeloSano(m));
  tam(m, 0).forEach((v, i) => cerca(v, [43, 20, 0][i]));
  tam(m).forEach((v, i) => cerca(v, [30, 20, 10][i]));
});

test('cortar por una línea saca el pedazo chico, y no deja nada suelto', () => {
  let m = nuevo('chapa', { a: 40, b: 20 });
  const cortada = T.cortarPorLinea(m, { ...ref(m), a: [30, 0], b: [40, 10] });
  cerca(T.areaDe(base(cortada).puntos), 800 - 50);
  assert.equal(base(cortada).puntos.length, 5);
  cerca(T.areaDe(base(T.cortarPorLinea(m, { ...ref(m), a: [30, 0], b: [40, 10], sacar: 'grande' })).puntos), 50);
  assert.throws(() => T.cortarPorLinea(m, { ...ref(m), a: [0, 0], b: [10, 0] }), /pasa por un lado/);
  m = T.agregarPliegue(m, { ...ref(m), borde: base(m).bordes[1], alto: 10, angulo: 90 });
  assert.throws(() => T.cortarPorLinea(m, { ...ref(m, 1), a: [-1, 2], b: [30, 2], sacar: 'chico' }), /suelto/);
  assert.equal(p0(T.cortarPorLinea(m, { ...ref(m), a: [35, -1], b: [35, 30] })).caras.length, 1, 'se va con su pliegue');
});

test('esquinas y muescas cambian la superficie lo justo', () => {
  const m = nuevo('chapa', { a: 40, b: 20 });
  const b = base(m).bordes;
  const area = (x) => T.areaDe(base(x).puntos);
  cerca(area(T.trabajarEsquina(m, { ...ref(m), borde: b[2], trabajo: 'chaflan', a: 4, b: 6 })), 800 - 12);
  cerca(area(T.trabajarEsquina(m, { ...ref(m), borde: b[0], trabajo: 'muesca', a: 5, b: 5 })), 775);
  cerca(area(T.trabajarEsquina(m, { ...ref(m), borde: b[1], trabajo: 'redondeo', a: 5 })), 800 - 25 * (1 - Math.PI / 4), 0.1);
  cerca(area(T.agregarMuesca(m, { ...ref(m), borde: b[0], desde: 10, ancho: 5, hondo: 3 })), 785);
  cerca(area(T.agregarMuesca(m, { ...ref(m), borde: b[3], desde: 5, ancho: 4, hondo: 3, forma: 'v' })), 794);
  assert.throws(() => T.trabajarEsquina(m, { ...ref(m), borde: b[2], trabajo: 'chaflan', a: 25, b: 6 }), /más grande que el lado/);
  assert.throws(() => T.agregarMuesca(m, { ...ref(m), borde: b[0], desde: 38, ancho: 5, hondo: 3 }), /adentro del lado/);
});

test('agujeros: rejilla, giro y límites', () => {
  const m = nuevo('chapa', { a: 40, b: 20 });
  const con = (op) => T.agregarHueco(m, { ...ref(m), ...op });
  assert.equal(base(con({ forma: 'ranura', a: 5, b: 1, x: 5, y: 5, columnas: 4, pasoX: 8, filas: 3, pasoY: 4 })).huecos.length, 12);
  assert.throws(() => con({ forma: 'redondo', d: 6, x: 2, y: 10 }), /se sale/);
  assert.throws(() => con({ forma: 'rect', a: 5, b: 5, x: 10, y: 10, columnas: 2, pasoX: 3 }), /encima/);
  assert.throws(() => con({ forma: 'redondo', d: '', x: 20, y: 10 }), /Falta Diámetro/);
  const mov = con({ forma: 'redondo', d: 4, x: 20, y: 10 });
  const h = base(mov).huecos[0].id;
  assert.equal(base(T.cambiarHueco(mov, { ...ref(mov), hueco: h, x: 10, d: '5' })).huecos[0].d, 5);
  assert.throws(() => T.cambiarHueco(mov, { ...ref(mov), hueco: h, x: 39 }), /se sale/);
  cerca(T.resumenDelTaller(con({ forma: 'libre', x: 10, y: 10, puntos: [[0, 0], [4, 0], [0, 3]] }))[0].m2, (800 - 6) / 10000, 0.001);
});

test('cambiar la medida de un lado: los pliegues enteros acompañan', () => {
  const m = nuevo('bandeja', { a: 40, b: 30, h: 5 });
  const largo = T.cambiarLargoDeLado(m, { ...ref(m), borde: base(m).bordes[0], largo: 60 });
  tam(largo).forEach((v, i) => cerca(v, [60, 30, 5][i]));
  assert.ok(T.modeloSano(largo));
  const alta = p0(m).caras[2];
  const mas = T.cambiarLargoDeLado(m, { pieza: p0(m).id, cara: alta.id, borde: alta.bordes[1], largo: 12 });
  cerca(tam(mas)[2], 12);
  // El otro costado de la misma cara también sirve; el de arriba no, porque depende de la base.
  cerca(tam(T.cambiarLargoDeLado(m, { pieza: p0(m).id, cara: alta.id, borde: alta.bordes[3], largo: 12 }))[2], 12);
  assert.throws(() => T.cambiarLargoDeLado(m, { pieza: p0(m).id, cara: alta.id, borde: alta.bordes[2], largo: 12 }), /cara de donde nace/);
  assert.throws(() => T.cambiarLargoDeLado(m, { ...ref(m), borde: base(m).bordes[0], largo: 0 }), /más de 0/);
});

test('caños y conos: el desarrollo es el perímetro; el cono abre en abanico', () => {
  const c = T.resumenDelTaller(nuevo('cano', { d: 10, l: 100 }))[0];
  assert.deepEqual([c.desarrolloCm, c.largoCm], [31.4, 100]);
  const cono = nuevo('cono', { d: 20, e: 10, l: 12 });
  const lado = Math.hypot(12, 5);
  cerca(T.desplegar(p0(cono)).m2 * 10000, Math.PI * (10 + 5) * lado, 3);
  tam(cono).forEach((v, i) => cerca(v, [20, 20, 12][i], 0.1));
  // d 20 → 10 en 12 de alto: la generatriz mide 13 y el abanico es de radio 26 a 13.
  const f = T.abanicoDe(p0(cono));
  cerca(f.R, 26); cerca(f.r, 13); cerca(f.abre, 360 * 10 / 26);
  const c30 = nuevo('cono', { d: 30, e: 15, l: 20 });
  assert.deepEqual([T.resumenDelTaller(c30)[0].largoCm, T.resumenDelTaller(c30)[0].desarrolloCm], [76.3, 33.1], 'igual que en el plano');
  assert.equal(T.abanicoDe({ d1: 10, d2: 10, alto: 5 }), null);
});

test('partes: mover, girar, duplicar y borrar; borrar una cara se lleva lo que nace de ella', () => {
  let m = nuevo('cuadrado', { a: 10, b: 5, l: 50 });
  assert.equal(p0(T.borrar(m, ref(m, 1))).caras.length, 1);
  m = T.duplicarParte(m, p0(m).id);
  assert.equal(m.piezas.length, 2);
  m = T.cambiarParte(m, { pieza: m.piezas[1].id, giro: [90, 0, 0], pos: [0, 0, '10'] });
  assert.deepEqual(m.piezas[1].pos, [0, 0, 10]);
  assert.equal(T.borrar(m, { pieza: m.piezas[1].id }).piezas.length, 1);
  assert.deepEqual(T.borrar(m, ref(m)).piezas.length, 1, 'borrar la base borra la parte');
});

test('lo que se encima al abrir y lo que no entra en la chapa se avisa; lo dañado es error', () => {
  const config = { anchoChapaCm: 122, largoMaximoChapaCm: 244 };
  let m = nuevo('chapa', { a: 10, b: 10 });
  m = T.agregarPliegue(m, { ...ref(m), borde: base(m).bordes[0], alto: 10, angulo: 90 });
  m = T.agregarPliegue(m, { ...ref(m), borde: base(m).bordes[1], alto: 10, angulo: 90 });
  const dos = p0(m).caras[1];
  m = T.agregarPliegue(m, { pieza: p0(m).id, cara: dos.id, borde: dos.bordes[3], alto: 10, angulo: 90 });
  const tres = p0(m).caras[2];
  assert.equal(T.resumenDelTaller(m)[0].encima, false);
  m = T.agregarPliegue(m, { pieza: p0(m).id, cara: tres.id, borde: tres.bordes[1], alto: 10, angulo: 90 });
  assert.equal(T.resumenDelTaller(m)[0].encima, true);
  assert.match(T.validarTaller(m, config)[0].mensaje, /una sola chapa/);
  assert.match(T.validarTaller(nuevo('chapa', { a: 130, b: 200 }), config)[0].mensaje, /no entra/);
  const roto = structuredClone(m); roto.piezas[0].caras[1].union.cara = 'x';
  assert.equal(T.validarTaller(roto, config)[0].nivel, 'error');
  assert.equal(svgDelTaller(roto), '');
});

test('contorno dibujado: se rechaza si se cruza; en sentido horario se da vuelta', () => {
  assert.throws(() => nuevo('libre', { puntos: [[0, 0], [10, 10], [10, 0], [0, 10]] }), /se cruza|no encierra/);
  assert.ok(T.areaDe(base(nuevo('libre', { puntos: [[0, 0], [0, 10], [10, 10], [10, 0]] })).puntos) > 0);
});

test('imán: puntas, mitades, bordes y medio centímetro', () => {
  const c = base(nuevo('chapa', { a: 40, b: 20 }));
  assert.deepEqual(T.imanar(c, [39.6, 0.3]), [40, 0]);
  assert.deepEqual(T.imanar(c, [20.4, 0.3]), [20, 0]);
  assert.deepEqual(T.imanar(c, [7.1, 0.4]), [7, 0]);
  assert.deepEqual(T.imanar(c, [7.1, 8.8]), [7, 9]);
});

test('dibujos: sin NaN, con las medidas, y tocar el desplegado lleva a la cara correcta', () => {
  let m = nuevo('bandeja', { a: 40, b: 30, h: 5 });
  m = T.agregarHueco(m, { ...ref(m), forma: 'redondo', d: 7.5, x: 20, y: 15 });
  m = T.agregarParte(m, 'cono', { d: 20, e: 10, l: 12 });
  m.piezas[1].nombre = '<b>x';
  for (const svg of [svgDesplegado(m), svgIsometrico(m), svgDelTaller(m, { chico: true })]) assert.doesNotMatch(svg, /NaN|undefined|<b>/);
  assert.match(svgDelTaller(m), /Ø 7,5, centro 25 × 20/, 'desde la punta de la chapa abierta, con las paredes de 5');
  const { partes } = acomodarDesplegado(m);
  const item = partes[0].caras[2];
  const p = T.alEspacio(item.marco, [3, 2]);
  const vuelta = aLaCara(item, partes[0], [p[0] + partes[0].dx, p[1] + partes[0].dy]);
  cerca(vuelta[0], 3); cerca(vuelta[1], 2);
});

test('tabla de corte: todos los agujeros, las puntas inclinadas y los radios', () => {
  let m = nuevo('chapa', { a: 60, b: 40 });
  m = T.agregarHueco(m, { ...ref(m), forma: 'redondo', d: 4, x: 10, y: 10, columnas: 3, pasoX: 15 });
  assert.deepEqual(tablaDeCorte(m)[0].filas, [['1 a 3', 'Ø 4, centro 10 × 10; 25 × 10; 40 × 10']]);
  const h = base(m).huecos[1].id;
  m = T.cambiarHueco(m, { ...ref(m), hueco: h, y: 12 });
  assert.match(tablaDeCorte(m)[0].filas[0][1], /25 × 12/);
  const rejilla = T.agregarHueco(nuevo('chapa', { a: 60, b: 40 }), { pieza: 'p1', cara: 'k2', forma: 'ranura', a: 5, b: 1, x: 5, y: 5, columnas: 5, pasoX: 10, filas: 6, pasoY: 5 });
  assert.equal(tablaDeCorte(rejilla)[0].filas[0][1], '5 × 1 ranura, centro desde 5 × 5, 5 a lo ancho cada 10, 6 a lo alto cada 5');
  m = T.trabajarEsquina(m, { ...ref(m), borde: base(m).bordes[1], trabajo: 'chaflan', a: 10, b: 5 });
  assert.equal(tablaDeCorte(m)[0].filas.at(-1)[1], '0 × 0; 50 × 0; 60 × 5; 60 × 40; 0 × 40');
  m = T.trabajarEsquina(m, { ...ref(m), borde: base(m).bordes[0], trabajo: 'redondeo', a: 6 });
  assert.match(svgDesplegado(m), />R 6</);
  assert.match(svgDesplegado(nuevo('disco', { d: 33 })), />Ø 33</);
  // En una pared girada el agujero se ubica en la chapa abierta, no en la cara.
  const caja = nuevo('bandeja', { a: 40, b: 30, h: 10 });
  const pared = p0(caja).caras[2]; // la de la derecha
  const conRect = T.agregarHueco(caja, { pieza: p0(caja).id, cara: pared.id, forma: 'rect', a: 8, b: 2, x: 15, y: 5 });
  assert.equal(tablaDeCorte(conRect)[0].filas[0][1], '8 × 2 girado 90°, centro 55 × 25');
});
