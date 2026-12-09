// Pedido del área comercial (09/12/2026):
// 1) "indicar el frente de la canaleta para que se pueda decir cuál es izquierda y cuál es derecha
//    por si se lleva solo una tapa";
// 2) "los 3D de plegados muy largos … se hace un corte y se muestran las partes importantes, que sería
//    la ubicación de las tapas".
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { crearRenglonDesdePlantilla, buscarPlantilla } from '../src/logica/renglones.js';
import { llevaFrente, frenteDe, frenteElegido, necesitaFrente, renglonParaEl3d, frenteImporta, otroLado } from '../src/logica/frente.js';
import { calcularRenglon } from '../src/logica/calculoRenglon.js';
import { planearVistaCortada, puntosImportantes, ladoDelPerfil } from '../src/logica/vistaCortada.js';
import { calcularGeometria } from '../src/logica/geometria.js';
import { espejarPerfil } from '../src/logica/perfil.js';
import { svgDelPerfil } from '../src/vistas2d/perfilSvg.js';
import { svgPlantaCanaleta } from '../src/vistas2d/plantaCanaletaSvg.js';
import { dibujosDeRenglon, textosDeSvg } from '../src/vistas2d/hojaSvg.js';
import { detalleDeAccesorios } from '../src/logica/accesoriosCanaleta.js';
import { datosCompletos } from './ayudante.js';

const datos = datosCompletos();
const { catalogo, config } = datos;
const nuevo = (id, extra = {}) => ({ ...crearRenglonDesdePlantilla(buscarPlantilla(catalogo, id), config), ...extra });

test('frente: no viene elegido; con tapas o boquetas hay que elegirlo (si no, la pieza no se agrega)', () => {
  const canaleta = nuevo('canaleta_nota_real');
  assert.equal(llevaFrente(canaleta), true);
  assert.equal(canaleta.frente, null);
  assert.equal(frenteElegido(canaleta), null);
  // Sin tapas ni boquetas no hace falta.
  assert.equal(necesitaFrente(canaleta), false);
  assert.deepEqual(calcularRenglon(canaleta, datos).errores, []);
  // Con una tapa: error hasta que se elige.
  canaleta.accesorios.tapaDerecha = 'soldada';
  assert.equal(necesitaFrente(canaleta), true);
  const sinFrente = calcularRenglon(canaleta, datos).errores;
  assert.equal(sinFrente.length, 1);
  assert.match(sinFrente[0], /Elegí de qué lado del dibujo está el FRENTE/);
  canaleta.frente = 'izquierda';
  assert.deepEqual(calcularRenglon(canaleta, datos).errores, []);
  // Con una boqueta sola también.
  const otra = nuevo('canaleta_americana');
  otra.accesorios.boquetas = [{ tipo: 'boqueta', forma: 'redonda', diametroCm: 10, ubicacion: 'fondo', posicionCm: 50, largoBocaCm: 10 }];
  assert.ok(calcularRenglon(otra, datos).errores.some((e) => /FRENTE/.test(e)));
  // Las demás piezas no tienen frente.
  assert.equal(llevaFrente(nuevo('babeta_l_15')), false);
  assert.equal(necesitaFrente(nuevo('babeta_l_15')), false);
  assert.equal(otroLado('izquierda'), 'derecha');
  // Sin elegir, el 3D se arma como antes (frente a la izquierda del dibujo).
  assert.equal(frenteDe(canaleta), 'izquierda');
});

test('frente: importa cuando las puntas no son iguales (una sola tapa, tapas distintas o boquetas)', () => {
  const canaleta = nuevo('canaleta_nota_real');
  assert.equal(frenteImporta(canaleta), false);
  canaleta.accesorios.tapaIzquierda = 'soldada';
  assert.equal(frenteImporta(canaleta), true);
  canaleta.accesorios.tapaDerecha = 'soldada';
  assert.equal(frenteImporta(canaleta), false);
  canaleta.accesorios.tapaDerecha = 'engrampada';
  assert.equal(frenteImporta(canaleta), true);
});

test('frente: para el 3D, con el frente a la derecha del dibujo el perfil se espeja (misma pieza)', () => {
  const izquierda = nuevo('canaleta_americana', { frente: 'izquierda' });
  assert.equal(renglonParaEl3d(izquierda), izquierda);
  assert.equal(renglonParaEl3d(nuevo('canaleta_americana')).frente, null); // sin elegir: igual que a la izquierda
  const derecha = nuevo('canaleta_nota_real', { largoCm: 300, frente: 'derecha' });
  derecha.accesorios.tapaIzquierda = 'soldada';
  derecha.accesorios.boquetas = [{ tipo: 'boqueta', forma: 'redonda', diametroCm: 10, ubicacion: 'tapaIzquierda', alturaCm: 6, desplazamientoCm: 3 }];
  const para3d = renglonParaEl3d(derecha);
  assert.notEqual(para3d, derecha);
  assert.deepEqual(para3d.perfil, espejarPerfil(derecha.perfil));
  assert.equal(para3d.frente, 'izquierda');
  assert.equal(para3d.accesorios.boquetas[0].desplazamientoCm, -3);
  // No toca el renglón original ni lo que se fabrica (tapas, largo, cantidad).
  assert.equal(derecha.frente, 'derecha');
  assert.equal(derecha.accesorios.boquetas[0].desplazamientoCm, 3);
  assert.equal(para3d.accesorios.tapaIzquierda, 'soldada');
  assert.equal(para3d.largoCm, 300);
  // En el 3D el frente queda siempre hacia -X: el lado bajo (7 cm) de la canaleta de la nota real.
  const puntos = calcularGeometria(para3d.perfil, config).puntos;
  const xs = puntos.map((p) => p.x);
  const xMin = Math.min(...xs);
  const ladoBajo = puntos.filter((p) => Math.abs(p.x - xMin) < 0.5).map((p) => p.y);
  assert.ok(Math.max(...ladoBajo) < -10, 'el lado bajo (frente) queda del lado de -X');
});

test('frente: el dibujo 2D, la vista desde arriba y el detalle lo dicen', () => {
  const canaleta = nuevo('canaleta_nota_real', { largoCm: 300, frente: 'derecha' });
  canaleta.accesorios.tapaIzquierda = 'soldada';
  const svg = svgDelPerfil(canaleta.perfil, { config, frente: 'derecha' });
  assert.match(svg, /data-frente="derecha"/);
  assert.ok(textosDeSvg(svg).includes('FRENTE'));
  assert.doesNotMatch(svgDelPerfil(canaleta.perfil, { config }), /FRENTE/);
  const planta = svgPlantaCanaleta(canaleta);
  assert.ok(textosDeSvg(planta).includes('FRENTE'));
  assert.ok(textosDeSvg(planta).includes('Izquierda y derecha: mirando la canaleta de frente'));
  assert.equal(detalleDeAccesorios(canaleta.accesorios)[0], 'Izquierda y derecha: mirando la canaleta de frente (ver FRENTE en el dibujo)');
  // La hoja impresa: el perfil con FRENTE del lado que eligió el vendedor.
  const { principal, extras } = dibujosDeRenglon(canaleta, 'perfil', datos);
  assert.match(principal, /data-frente="derecha"/);
  assert.ok(textosDeSvg(extras).includes('FRENTE'));
  // Sin elegir, el perfil no marca FRENTE (todavía no está definido).
  assert.doesNotMatch(dibujosDeRenglon({ ...canaleta, frente: null }, 'perfil', datos).principal, /FRENTE/);
  // Una babeta no lleva frente.
  assert.doesNotMatch(dibujosDeRenglon(nuevo('babeta_l_15'), 'perfil', datos).principal, /FRENTE/);
});

test('vista cortada: una canaleta corta se ve entera', () => {
  const canaleta = nuevo('canaleta_nota_real', { largoCm: 100 });
  assert.equal(planearVistaCortada(canaleta, config), null);
  assert.equal(planearVistaCortada(nuevo('babeta_l_15', { largoCm: 50 }), config), null);
});

test('vista cortada: canaleta de 6 m con tapas: se ven las dos puntas y el medio se corta', () => {
  const canaleta = nuevo('canaleta_nota_real', { largoCm: 600, empalme: { tramosCm: [300, 300] } });
  canaleta.empalme = null;
  canaleta.accesorios.tapaIzquierda = 'soldada';
  canaleta.accesorios.tapaDerecha = 'engrampada';
  const plan = planearVistaCortada(canaleta, config);
  assert.ok(plan, 'se corta');
  const lado = ladoDelPerfil(canaleta, config);
  assert.ok(lado > 30 && lado < 35);
  // Las puntas (con sus tapas) se ven; lo que se muestra es mucho menos que 6 m.
  assert.equal(plan.ventanas[0].desde, 0);
  assert.equal(plan.ventanas[plan.ventanas.length - 1].hasta, 600);
  // (6 m lleva empalme: las uniones también se ven, así que se ve un poco más de la mitad)
  assert.ok(plan.largoMostradoCm < 0.7 * 600, `largo mostrado ${plan.largoMostradoCm}`);
  assert.ok(plan.huecos.every((h) => h.ocultoCm > 0 && h.mostradoHasta > h.mostradoDesde));
  // El mapa conserva el orden (no da vuelta nada) y no corre la punta izquierda.
  assert.equal(plan.aMostrado(0), 0);
  let anterior = -Infinity;
  for (let z = 0; z <= 600; z += 7) {
    const m = plan.aMostrado(z);
    assert.ok(m >= anterior - 1e-9, `orden en ${z}`);
    anterior = m;
  }
  assert.equal(plan.aMostrado(600), plan.largoMostradoCm);
});

test('vista cortada: cada boqueta, corte y unión del empalme queda a la vista', () => {
  const canaleta = nuevo('canaleta_nota_real', { largoCm: 800 });
  canaleta.accesorios.tapaIzquierda = 'soldada';
  canaleta.accesorios.boquetas = [{ tipo: 'boqueta', forma: 'redonda', diametroCm: 10, ubicacion: 'fondo', posicionCm: 310, largoBocaCm: 10 }];
  canaleta.cortes = [{ tramo: 3, forma: 'redonda', diametroCm: 5, posicionCm: 560, centroCm: null }];
  const plan = planearVistaCortada(canaleta, config);
  const importantes = puntosImportantes(canaleta, config);
  assert.ok(importantes.some((p) => p.que === 'boqueta' && p.z === 310));
  assert.ok(importantes.some((p) => p.que === 'corte' && p.z === 560));
  assert.ok(importantes.some((p) => p.que === 'unión'), 'una canaleta de 8 m lleva empalme');
  for (const p of importantes) {
    assert.ok(plan.ventanas.some((v) => p.z - p.medio >= v.desde - 1e-6 && p.z + p.medio <= v.hasta + 1e-6), `${p.que} en ${p.z} a la vista`);
  }
  // Lo que no tiene nada entre la punta izquierda y la primera unión se corta.
  assert.ok(plan.huecos.length >= 1);
});
