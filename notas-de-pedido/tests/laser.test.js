// Plegados con corte láser (área comercial, 09/12/2026): orden de producción para láser, 5 días de
// demora y después al local de retiro (si quedó terminado) o a producción (si falta un trabajo).
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { crearRenglonDesdePlantilla, buscarPlantilla } from '../src/logica/renglones.js';
import { pasaPorLaser, trabajosDespuesDelLaser, destinoDespuesDelLaser, fechaListoDelLaser, fechaMinimaPorLaser, ordenDeLaser } from '../src/logica/laser.js';
import { fechaEntregaDe, armarTrabajos, asignarAutomaticamente } from '../src/logica/produccion.js';
import { avisosDeNota } from '../src/logica/validaciones.js';
import { armarHoja } from '../src/logica/hojaImpresa.js';
import { prepararModelo } from '../src/logica/tiempos.js';
import { proponerLotesProtegidos } from '../src/logica/agrupamiento.js';
import { datosCompletos, leerDatos, renglonCanaletaNotaReal } from './ayudante.js';

const prod = leerDatos('produccion.json');
const datos = { ...datosCompletos(), produccion: prod };
const { catalogo, config } = datos;
const modelo = prepararModelo(leerDatos('tiempos-mtm.json'), config);
const nuevo = (id, extra = {}) => ({ ...crearRenglonDesdePlantilla(buscarPlantilla(catalogo, id), config), ...extra });
// Lunes 23/11/2026: 5 días hábiles después = lunes 30/11.
const notaDe = (renglones, extra = {}) => ({ id: 'n1', estado: 'emitida', numero: 9667, sucursalId: 'donato_alvarez', empresaId: 'abasto', cliente: 'Coronado', factura: 'B-27451', fechaEmision: '2026-11-23T10:00:00', renglones, ...extra });

test('láser: qué renglones pasan por láser', () => {
  assert.equal(pasaPorLaser(nuevo('babeta_sobre_chapa_sinusoidal')), true);
  assert.equal(pasaPorLaser(nuevo('cumbrera_trapezoidal_20')), true);
  assert.equal(pasaPorLaser(nuevo('babeta_l_15')), false);
  assert.equal(pasaPorLaser(renglonCanaletaNotaReal()), false);
  assert.equal(pasaPorLaser(nuevo('compriband')), false);
  // Un plegado común al que se le pone corte láser en un tramo.
  const babeta = nuevo('babeta_l_15');
  babeta.perfil.tramos[1].corteLaser = { tipo: 'sinusoidal', alturaOndaCm: 3.6, separacionVallesCm: 7.6 };
  assert.equal(pasaPorLaser(babeta), true);
});

test('láser: después va al local si sale terminado, o a producción si le falta un trabajo', () => {
  const babeta = nuevo('babeta_sobre_chapa_sinusoidal', { id: 'r1', largoCm: 200 });
  const nota = notaDe([babeta]);
  assert.deepEqual(trabajosDespuesDelLaser(babeta), []);
  let destino = destinoDespuesDelLaser(babeta, nota, datos);
  assert.equal(destino.tipo, 'local');
  assert.equal(destino.nombre, 'Local de retiro: Donato Álvarez');
  // 13,42 m (como la nota D.A. 9667): hay que unir tramos → a producción.
  const larga = { ...babeta, largoCm: 1342 };
  assert.deepEqual(trabajosDespuesDelLaser(larga), ['uniones del empalme']);
  destino = destinoDespuesDelLaser(larga, nota, datos);
  assert.equal(destino.tipo, 'produccion');
  assert.match(destino.nombre, /^Producción \(/);
  assert.equal(destino.motivo, 'le falta: uniones del empalme');
  // Con cortes también vuelve a producción.
  assert.deepEqual(trabajosDespuesDelLaser({ ...babeta, cortes: [{ tramo: 0, forma: 'redonda', diametroCm: 5, posicionCm: 20 }] }), ['cortes']);
  // El vendedor puede elegir.
  assert.equal(destinoDespuesDelLaser({ ...larga, despuesDelLaser: 'local' }, nota, datos).tipo, 'local');
  assert.equal(destinoDespuesDelLaser({ ...babeta, despuesDelLaser: 'produccion' }, nota, datos).tipo, 'produccion');
});

test('láser: 5 días hábiles de demora; la entrega automática no puede ser antes', () => {
  const babeta = nuevo('babeta_sobre_chapa_sinusoidal', { id: 'r1', largoCm: 200 });
  const nota = notaDe([babeta]);
  assert.equal(config.laser.demoraDiasHabiles, 5);
  assert.equal(fechaListoDelLaser(nota, datos), '2026-11-30');
  assert.equal(fechaMinimaPorLaser(nota, datos), '2026-11-30', 'va al local: el día que está listo');
  // Si vuelve a producción, además los días de producción (2, supuesto).
  const vuelve = notaDe([{ ...babeta, despuesDelLaser: 'produccion' }]);
  assert.equal(fechaMinimaPorLaser(vuelve, datos), '2026-12-02');
  assert.equal(fechaMinimaPorLaser(notaDe([renglonCanaletaNotaReal()]), datos), null);
  // Entrega automática: la del láser si es más tarde que el plazo por defecto.
  assert.equal(fechaEntregaDe(vuelve, prod, datos), '2026-12-02');
  assert.equal(fechaEntregaDe(notaDe([renglonCanaletaNotaReal()]), prod, datos), '2026-11-30', 'plazo por defecto de 5 días');
  assert.equal(fechaEntregaDe({ ...vuelve, fechaEntrega: '2026-12-20' }, prod, datos), '2026-12-20', 'la pedida manda');
  // Una entrega pedida antes de lo posible: aviso al emitir.
  const apurada = { ...vuelve, fechaEntrega: '2026-11-25' };
  const avisos = avisosDeNota(apurada, [], '2026-11-23', datos);
  assert.ok(avisos.some((a) => a.startsWith('Lleva corte láser: no se puede entregar antes del 02/12/2026')), avisos.join(' | '));
});

test('láser: producción arma la orden en el láser y, si vuelve, el trabajo del taller espera que llegue', () => {
  const alLocal = nuevo('babeta_sobre_chapa_sinusoidal', { id: 'r1', largoCm: 200, cantidad: 4 });
  const aProduccion = nuevo('cumbrera_sinusoidal_20', { id: 'r2', largoCm: 1342, cantidad: 1 });
  const comun = { ...renglonCanaletaNotaReal(), id: 'r3' };
  const nota = notaDe([alLocal, aProduccion, comun]);
  const trabajos = armarTrabajos([nota], {}, { datos, modelo, prod });
  const resumen = trabajos.map((t) => [t.renglonId, t.etapa || 'taller', t.planta, t.maquina, t.disponibleDesde || null]);
  assert.deepEqual(resumen, [
    ['r1', 'laser', 'planta_gtec', 'gtec_laser', null],
    ['r2#laser', 'laser', 'planta_gtec', 'gtec_laser', null],
    ['r2', 'taller', 'taller_abasto', 'plegadora', '2026-11-30'],
    ['r3', 'taller', 'taller_abasto', 'plegadora', null],
  ]);
  assert.match(trabajos[0].descripcion, /^LÁSER · .* → después: Local de retiro: Donato Álvarez$/);
  assert.equal(trabajos[1].fechaLimiteLaser, '2026-11-30');
  // Tiempo de la etapa de láser que vuelve: 15 min + 5 por pieza (supuesto).
  assert.equal(trabajos[1].minutos, 20);
  // La asignación automática no programa el trabajo del taller antes de que vuelva del láser.
  const delTaller = trabajos.filter((t) => t.planta === 'taller_abasto');
  const { lotes } = proponerLotesProtegidos(delTaller, prod.agrupamiento, {});
  const asignaciones = asignarAutomaticamente(lotes, [], prod, prod.operarios.filter((o) => o.planta === 'taller_abasto'), '2026-11-23');
  const r2 = asignaciones.find((a) => a.renglonId === 'r2');
  const r3 = asignaciones.find((a) => a.renglonId === 'r3');
  assert.ok(r2.fecha >= '2026-11-30', `r2 se programó el ${r2.fecha}`);
  assert.equal(r3.fecha, '2026-11-23', 'lo que no pasa por láser, desde hoy');
});

test('láser: orden de producción y hoja impresa', () => {
  const babeta = nuevo('babeta_sobre_chapa_sinusoidal', { id: 'r1', largoCm: 1342, cantidad: 1 });
  const nota = notaDe([babeta, { ...renglonCanaletaNotaReal(), id: 'r2' }]);
  const orden = ordenDeLaser(nota, datos);
  assert.equal(orden.fechaListo, '2026-11-30');
  assert.equal(orden.renglones.length, 1, 'solo lo que lleva láser');
  const tramoConLaser = babeta.perfil.tramos.findIndex((t) => t.corteLaser) + 1;
  assert.deepEqual(orden.renglones[0].cortes, [{ tramo: tramoConLaser, tipo: 'sinusoidal', alturaOndaCm: 3.6, separacionVallesCm: 7.6 }]);
  assert.equal(orden.renglones[0].destino.tipo, 'produccion');
  assert.equal(ordenDeLaser(notaDe([renglonCanaletaNotaReal()]), datos), null);
  const hoja = armarHoja(nota, datos);
  assert.ok(hoja.ordenLaser);
  assert.equal(hoja.entrega, 'desde 02/12/2026 (láser)');
  assert.ok(hoja.renglones[0].notas.some((n) => n.rotulo === 'Láser' && n.valor.startsWith('orden de producción para láser, listo el 30/11; después va a Producción')));
  assert.equal(armarHoja(notaDe([renglonCanaletaNotaReal()]), datos).entrega, null, 'sin láser y sin fecha pedida, no se imprime');
});
