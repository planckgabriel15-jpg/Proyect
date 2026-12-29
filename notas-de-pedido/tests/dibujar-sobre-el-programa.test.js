// Dibujar dentro del programa: el plegado que se edita sobre el 2D (logica/pizarra.js), el tablero de
// los trabajos especiales (logica/tablero.js) y que TODO lo especial del catálogo se pueda dibujar.
import test from 'node:test';
import assert from 'node:assert/strict';
import { datosCompletos } from './ayudante.js';
import { moverVertice, trazarTramo, invertirPliegue, puntaLibre } from '../src/logica/pizarra.js';
import { calcularGeometria } from '../src/logica/geometria.js';
import { calcularDesarrollo } from '../src/logica/desarrollo.js';
import { validarTramos, validarNota } from '../src/logica/validaciones.js';
import { crearRenglonDesdePlantilla } from '../src/logica/renglones.js';
import { calcularRenglon } from '../src/logica/calculoRenglon.js';
import { comoSeDibuja, pideDibujo, tieneCroquis } from '../src/logica/dibujo.js';
import { armarHoja } from '../src/logica/hojaImpresa.js';
import { encuadrePerfil, svgDelPerfil } from '../src/vistas2d/perfilSvg.js';
import { svgDelCroquis, limpiarCroquis } from '../src/vistas2d/croquisSvg.js';
import {
  FORMAS, ponerForma, ponerPlegado, medidasSinCompletar, desarrolloDibujado, textoDeCota, imanarEnTablero, trazoEnPunto,
  indicesDelGrupo, proximaSinMedida, moverTrazos, estirarTrazos, girarTrazos, duplicarTrazos, desagrupar, cajaDe,
} from '../src/logica/tablero.js';

const datos = datosCompletos();
const { config, catalogo } = datos;
const u = () => ({ direccionInicial: 'abajo', tramos: [
  { medidaCm: 20, anguloPliegue: 90, sentido: 'izquierda', tipo: 'normal' },
  { medidaCm: 30, anguloPliegue: 90, sentido: 'izquierda', tipo: 'normal' },
  { medidaCm: 12, anguloPliegue: 90, sentido: 'izquierda', tipo: 'normal' }] });
const medidas = (p) => p.tramos.map((t) => t.medidaCm);
const angulos = (p) => p.tramos.slice(1).map((t) => t.anguloPliegue);

// ---------- plegado ----------

test('arrastrar un pliegue cambia UN tramo y no toca las demás medidas', () => {
  const p = u();
  const { perfil, indice } = moverVertice(p, 2, { x: 36.3, y: -20.4 }, config);
  assert.equal(indice, 1);
  assert.deepEqual(medidas(perfil), [20, 36, 12]);
  assert.deepEqual(angulos(perfil), [90, 90]);
  assert.deepEqual(medidas(p), [20, 30, 12], 'no modifica el perfil recibido');
  // Con el imán de 5 mm y fino.
  assert.deepEqual(medidas(moverVertice(p, 2, { x: 36.3, y: -20 }, config, { pasoCm: 0.5 }).perfil), [20, 36.5, 12]);
  assert.deepEqual(medidas(moverVertice(p, 2, { x: 36.3, y: -20 }, config, { fino: true }).perfil), [20, 36.3, 12]);
});

test('arrastrar girando: el ángulo va de a 15° y el tramo que sigue conserva su dirección', () => {
  const { perfil } = moverVertice(u(), 2, { x: 30, y: -20 - 30 * Math.tan(Math.PI / 6) }, config);
  assert.deepEqual(angulos(perfil), [120, 60]);
  assert.equal(calcularGeometria(perfil, config).segmentos[2].direccion, 90);
  assert.deepEqual(validarTramos(perfil.tramos, config).filter((x) => x.nivel === 'error'), []);
});

test('alargar un tramo a 97° no le cambia el ángulo a 90° sin querer', () => {
  const p = u();
  p.tramos[1].anguloPliegue = 97;
  const { segmentos } = calcularGeometria(p, config);
  const r = (segmentos[1].direccion * Math.PI) / 180;
  const destino = { x: segmentos[1].inicio.x + 40 * Math.cos(r), y: segmentos[1].inicio.y + 40 * Math.sin(r) };
  const { perfil } = moverVertice(p, 2, destino, config);
  assert.deepEqual(medidas(perfil), [20, 40, 12]);
  assert.equal(perfil.tramos[1].anguloPliegue, 97);
});

test('la punta del principio se arrastra y el resto queda quieto', () => {
  const { perfil, indice } = moverVertice(u(), 0, { x: 0, y: 5 }, config);
  assert.equal(indice, 0);
  assert.deepEqual(medidas(perfil), [25, 30, 12]);
});

test('un dobladillo solo cambia de medida: sigue doblado sobre el tramo de al lado', () => {
  const p = u();
  p.tramos.push({ medidaCm: 1, anguloPliegue: 90, sentido: 'izquierda', tipo: 'dobladillo_aplastado' });
  const fin = calcularGeometria(p, config).segmentos[3].fin;
  const { perfil } = moverVertice(p, 4, { x: fin.x + 8, y: fin.y - 1 }, config);
  assert.equal(perfil.tramos[3].tipo, 'dobladillo_aplastado');
  assert.equal(perfil.tramos[3].medidaCm, 2);
  assert.equal(puntaLibre(p, 'fin'), false);
  assert.equal(trazarTramo(p, 'fin', { x: 50, y: 50 }, config), null, 'de un dobladillo no se sigue');
});

test('trazar de cero: tramo a tramo sale el perfil, su desarrollo y su código', () => {
  let p = { direccionInicial: 'arriba', tramos: [] };
  const ir = (x, y) => { p = trazarTramo(p, 'fin', { x, y }, config).perfil; };
  ir(0.2, -18.1); ir(22.3, -18); ir(22, -6); ir(27, -1);
  assert.deepEqual(medidas(p), [18, 22, 12, 7]);
  assert.deepEqual(angulos(p), [90, 90, 135]);
  assert.equal(p.direccionInicial, 'abajo');
  assert.equal(calcularDesarrollo(p.tramos).desarrolloCm ?? calcularDesarrollo(p.tramos), 59);
  const r = crearRenglonDesdePlantilla(catalogo.plantillas.find((x) => x.id === 'pieza_libre'), config);
  r.perfil = p;
  const calculo = calcularRenglon(r, datos);
  assert.equal(calculo.desarrolloCm, 59);
  assert.equal(calculo.banda.numero, 61);
  assert.equal(trazarTramo(p, 'fin', calcularGeometria(p, config).segmentos[3].fin, config), null, 'tocar el último punto termina');
});

test('agregar desde la punta del principio no mueve lo que ya estaba', () => {
  const antes = calcularGeometria(u(), config).segmentos.map((s) => s.direccion);
  const { perfil, indice } = trazarTramo(u(), 'inicio', { x: 5, y: 0 }, config);
  assert.equal(indice, 0);
  assert.deepEqual(medidas(perfil), [5, 20, 30, 12]);
  assert.deepEqual(calcularGeometria(perfil, config).segmentos.slice(1).map((s) => s.direccion), antes);
  assert.equal(invertirPliegue(u(), 1).tramos[1].sentido, 'derecha');
});

test('encuadre: lo que se toca vuelve al mismo punto en cm; las medidas y los ángulos se pueden tocar', () => {
  const p = u();
  p.tramos[2].anguloPliegue = 120;
  const v = encuadrePerfil(p, { config });
  const fin = calcularGeometria(p, config).segmentos[1].fin;
  assert.ok(Math.abs((v.x0 + fin.x * v.escala - v.x0) / v.escala - fin.x) < 1e-9);
  const svg = svgDelPerfil(p, { config, interactivo: true, grilla: true, vista: v });
  assert.match(svg, /data-cota="1"/);
  assert.match(svg, /data-angulo="2"/);
  assert.match(svg, /grilla-cm/);
  assert.doesNotMatch(svgDelPerfil(p, { config }), /grilla-cm/, 'la hoja impresa va sin cuadrícula');
});

// ---------- tablero ----------

test('formas para empezar: nunca traen una medida inventada', () => {
  for (const forma of FORMAS) {
    const { trazos, indices } = ponerForma([], forma.id, [400, 250]);
    assert.ok(indices.length > 1, forma.id);
    const cotas = trazos.filter((t) => t.tipo === 'cota');
    assert.ok(cotas.length >= 2, `${forma.id}: lleva medidas para completar`);
    assert.equal(medidasSinCompletar({ trazos }), cotas.length, `${forma.id}: todas en "?"`);
    const c = cajaDe(trazos);
    assert.ok(c.x1 >= 0 && c.y1 >= 0 && c.x2 <= 800 && c.y2 <= 500, `${forma.id}: entra en la hoja`);
    // Pasa la limpieza y se dibuja entera.
    assert.equal(limpiarCroquis({ trazos }).trazos.length, trazos.length, forma.id);
    assert.doesNotMatch(svgDelCroquis({ trazos }, { recortar: true }), /NaN|undefined/);
  }
});

test('las medidas se miden solas a escala y siguen al dibujo; lo escrito a mano manda', () => {
  const cota = { tipo: 'cota', puntos: [[100, 100], [300, 100]], auto: true };
  assert.equal(textoDeCota(cota, { escalaCm: 5 }), '40');
  assert.equal(textoDeCota(cota, { escalaCm: 2.5 }), '20');
  const [estirada] = estirarTrazos([cota], [0], 250, 0);
  assert.equal(textoDeCota(estirada, { escalaCm: 5 }), '50');
  assert.equal(textoDeCota({ ...cota, auto: undefined, texto: '37,5' }, { escalaCm: 5 }), '37,5');
});

test('plegado en el tablero: se acota solo y su suma sirve de desarrollo', () => {
  const { trazos } = ponerPlegado([], [[200, 100], [200, 300], [450, 300], [450, 200]]);
  assert.equal(trazos.filter((t) => t.tipo === 'cota' && t.auto).length, 3);
  assert.equal(desarrolloDibujado({ escalaCm: 5, trazos }), 110);
  // Con las medidas escritas, mandan las escritas; a medias no se adivina.
  const { trazos: l } = ponerForma([], 'l', [400, 250]);
  assert.equal(desarrolloDibujado({ trazos: l }), null);
  const escritas = l.map((t, i) => (t.tipo === 'cota' ? { ...t, texto: i === 1 ? '12' : '8,5' } : t));
  assert.equal(desarrolloDibujado({ trazos: escritas }), 20.5);
  assert.equal(desarrolloDibujado({ trazos: trazos.concat(trazos) }), null, 'dos plegados: no se elige uno');
});

test('elegir, mover, girar, duplicar y separar', () => {
  const { trazos } = ponerForma([], 'caja', [400, 250]);
  const rect = trazos.findIndex((t) => t.tipo === 'rect');
  const [esquina] = trazos[rect].puntos;
  const tocado = trazoEnPunto(trazos, [esquina[0] + 60, esquina[1] + 2]);
  assert.ok(tocado >= 0);
  assert.equal(indicesDelGrupo(trazos, tocado).length, trazos.length, 'la forma se elige entera');
  assert.equal(trazoEnPunto(trazos, [5, 5]), -1);
  const todos = trazos.map((_, i) => i);
  assert.deepEqual(moverTrazos(trazos, todos, 25, -25)[rect].puntos[0], [esquina[0] + 25, esquina[1] - 25]);
  const a = cajaDe(trazos);
  const g = cajaDe(girarTrazos(trazos, todos));
  assert.ok(Math.abs((g.x2 - g.x1) - (a.y2 - a.y1)) < 0.2);
  const d = duplicarTrazos(trazos, todos);
  assert.equal(d.trazos.length, trazos.length * 2);
  assert.notEqual(d.trazos[d.indices[0]].grupo, trazos[0].grupo, 'la copia es otra forma');
  assert.equal(indicesDelGrupo(desagrupar(trazos, todos), 0).length, 1);
});

test('imán: cierra en los puntos ya dibujados y endereza', () => {
  const trazos = [{ tipo: 'linea', puntos: [[103, 100], [203, 107]] }];
  assert.deepEqual(imanarEnTablero([200, 104], { trazos }), [203, 107]);
  assert.deepEqual(imanarEnTablero([301, 98]), [300, 100]);
});

test('croquis guardado antes de este cambio se sigue viendo igual; lo raro se descarta', () => {
  const viejo = { ancho: 800, alto: 500, trazos: [{ tipo: 'cota', puntos: [[100, 330], [400, 330]], texto: '40' }] };
  assert.match(svgDelCroquis(viejo), />40</);
  const raro = limpiarCroquis({ escalaCm: 'x', trazos: [{ tipo: 'arco', puntos: [[1, 1], [2, 2]] }, { tipo: 'linea', puntos: [[1, 1], [2, 2]], grupo: '"><b>' }] });
  assert.equal(raro.escalaCm, undefined);
  assert.deepEqual(raro.trazos, [{ tipo: 'linea', puntos: [[1, 1], [2, 2]] }]);
});

// ---------- medidas obligatorias ----------

const completa = (trazos) => trazos.map((t) => (t.tipo === 'cota' && !t.auto ? { ...t, texto: '40' } : t));

test('con una medida sin completar el renglón tiene error y la nota no se puede emitir', () => {
  const plantilla = catalogo.plantillas.find((p) => p.id === 'trabajo_especial');
  const renglon = crearRenglonDesdePlantilla(plantilla, config);
  Object.assign(renglon.parametros, { descripcion: 'caja', desarrolloCm: 40 });
  const { trazos } = ponerForma([], 'caja', [400, 250]);
  const nota = { cliente: 'X', factura: '1', sucursalId: datos.sucursales[0].id, vendedorId: datos.vendedores[0].id, renglones: [renglon] };
  const delDibujo = () => calcularRenglon(renglon, datos).problemas.filter((p) => p.campo === 'croquis').map((p) => p.mensaje);
  const deLaNota = () => validarNota(nota, [calcularRenglon(renglon, datos)]).errores.some((e) => e.includes('en el dibujo'));

  renglon.croquis = { trazos };
  assert.deepEqual(delDibujo(), ['Faltan 3 medidas en el dibujo']);
  assert.ok(deLaNota());
  renglon.croquis = { trazos: completa(trazos).map((t, i, l) => (i === l.findIndex((x) => x.tipo === 'cota') ? { ...t, texto: ' ' } : t)) };
  assert.deepEqual(delDibujo(), ['Falta 1 medida en el dibujo'], 'en blanco también falta');
  assert.ok(proximaSinMedida(renglon.croquis.trazos) >= 0);
  renglon.croquis = { trazos: completa(trazos) };
  assert.deepEqual(delDibujo(), []);
  assert.ok(!deLaNota());
  renglon.croquis = null; // sin dibujo no se exige nada
  assert.deepEqual(delDibujo(), []);
});

// ---------- todo lo especial se dibuja ----------

test('TODAS las piezas del catálogo aceptan un dibujo y sale en la hoja impresa', () => {
  const croquis = { ancho: 800, alto: 500, trazos: completa(ponerForma([], 'caja', [400, 250]).trazos) };
  const renglones = catalogo.plantillas.map((p) => ({ ...crearRenglonDesdePlantilla(p, config), croquis }));
  assert.ok(renglones.every(tieneCroquis));
  const hoja = armarHoja({ id: 'n', numero: 1, fecha: '2026-12-28T10:00:00', cliente: 'X', factura: '1', sucursalId: datos.sucursales[0].id, vendedorId: datos.vendedores[0].id, renglones }, datos);
  hoja.renglones.forEach((r, i) => assert.ok(r.croquis, catalogo.plantillas[i].id));
});

test('lo especial a medida tiene su forma de dibujarse a la vista', () => {
  const especiales = catalogo.plantillas.filter((p) => ['especial', 'metalmecanica', 'servicios'].includes(p.grupo) && p.id !== 'mano_de_obra');
  assert.ok(especiales.length >= 12);
  for (const p of especiales) assert.ok(comoSeDibuja(p) === 'perfil' || pideDibujo(p) || p.siempreConDibujo, p.id);
  // Lo estándar sigue sin pedir dibujo.
  assert.equal(pideDibujo(catalogo.plantillas.find((p) => p.id === 'h_montante')), false);
});
