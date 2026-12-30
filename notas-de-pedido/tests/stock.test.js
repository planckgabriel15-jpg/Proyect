// Stock de cortes láser, chapas y recortes: plan de corte, descuento por nota, demanda y pedido al láser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { datosCompletos, renglonCanaletaNotaReal, crearMotorEnMemoria, leerDatos } from './ayudante.js';
import { planificarCorte } from '../src/logica/corteDeChapa.js';
import { zDe, consumoPorSemana, describirDemanda, politicaDeReposicion, cantidadAPedir } from '../src/logica/demanda.js';
import * as S from '../src/logica/stock.js';
import { leerPlanilla, armarImportacion, aplicarImportacion } from '../src/logica/importarStock.js';
import { crearRenglonDesdePlantilla, buscarPlantilla } from '../src/logica/renglones.js';
import * as alm from '../src/datos/almacenamiento.js';

const datos = datosCompletos();
const opciones = { anchoChapaCm: 122, largoChapaCm: 244, margenCm: 1, recortes: datos.stock.recortes };
const CHAPA = 'galvanizado|C25|negro';
const pieza = (anchoCm, largoCm, cantidad = 1, ref = 'a') => ({ ref, anchoCm, largoCm, cantidad });
const nota = (id, renglones, mas = {}) => ({ id, numero: 100, estado: 'emitida', sucursalId: datos.sucursales[0].id, empresaId: datos.sucursales[0].empresaId, retiroId: datos.sucursales[0].id, fechaEmision: '2026-12-29T12:00:00.000Z', renglones, ...mas });
const canaleta = (mas = {}) => ({ ...renglonCanaletaNotaReal(), ...mas });
const vacio = () => S.estadoVacio('2026-12-01T00:00:00.000Z');
const contar = (e, item, n) => S.registrarMovimiento(e, { item, tipo: 'conteo', cantidad: n });
const articulo = (plantillaId, variante, cantidad) => {
  const r = crearRenglonDesdePlantilla(buscarPlantilla(datos.catalogo, plantillaId), datos.config);
  return { ...r, cantidad, parametros: { ...r.parametros, variante } };
};

test('plan de corte: dos tiras D60 salen de una chapa y no sobra nada aprovechable', () => {
  const p = planificarCorte([pieza(60, 244, 2)], [], opciones);
  assert.equal(p.chapas, 1);
  assert.equal(p.recortesNuevos.length, 0);
  assert.ok(Math.abs(p.desperdicioM2 - (1.22 * 2.44 - 2 * 0.6 * 2.44)) < 0.001);
});

test('plan de corte: guarda la tira del costado y la punta, y la superficie cierra', () => {
  const p = planificarCorte([pieza(40, 150)], [], opciones);
  assert.equal(p.chapas, 1);
  assert.deepEqual(p.recortesNuevos.map((r) => [r.anchoCm, r.largoCm]).sort((a, b) => a[0] - b[0]), [[40, 94], [81, 244]]);
  const m2 = p.recortesNuevos.reduce((s, r) => s + r.anchoCm * r.largoCm, 0) / 10000 + p.utilM2 + p.desperdicioM2;
  assert.ok(Math.abs(m2 - 1.22 * 2.44) < 0.001);
});

test('plan de corte: usa primero el recorte que deja menos sobrante, y lo puede girar', () => {
  const recortes = [{ id: 'grande', anchoCm: 81, largoCm: 244 }, { id: 'justo', anchoCm: 42, largoCm: 100 }];
  const p = planificarCorte([pieza(40, 98)], recortes, opciones);
  assert.equal(p.chapas, 0);
  assert.deepEqual(p.recortesUsados, ['justo']);
  assert.deepEqual(planificarCorte([pieza(98, 40)], recortes, opciones).recortesUsados, ['justo']);
  assert.equal(planificarCorte([pieza(98, 40)], recortes, { ...opciones, recortes: { ...opciones.recortes, permitirGirar: false } }).chapas, 1);
});

test('plan de corte: desarrollo de más de 122 cm se arma con dos tiras; un pedido enorme se estima', () => {
  assert.equal(planificarCorte([pieza(150, 244)], [], opciones).chapas, 2);
  const enorme = planificarCorte([pieza(60, 244, 5000)], [], opciones);
  assert.equal(enorme.estimado, true);
  assert.equal(enorme.chapas, 2500);
});

test('al emitir se descuentan las chapas y el recorte que queda sirve para la nota siguiente', () => {
  let e = contar(vacio(), `chapa:${CHAPA}`, 10);
  e = S.registrarNota(e, nota('n1', [canaleta()]), datos);
  assert.equal(S.existencias(e).get(`chapa:${CHAPA}`), 9);
  const [r] = S.recortesDisponibles(e);
  assert.deepEqual([r.anchoCm, r.largoCm, r.origen], [61, 244, 'n1']);
  // La segunda canaleta igual sale entera del recorte: no se abre otra chapa.
  e = S.registrarNota(e, nota('n2', [canaleta()]), datos);
  assert.equal(S.existencias(e).get(`chapa:${CHAPA}`), 9);
  assert.equal(e.recortes.find((x) => x.id === r.id).usadoEn, 'n2');
  // Registrar dos veces la misma nota no descuenta dos veces.
  assert.equal(S.registrarNota(e, nota('n2', [canaleta()]), datos), e);
});

test('un recorte de otro color no se usa', () => {
  let e = S.agregarRecorte(vacio(), { clave: 'galvanizado|C25|gris', anchoCm: 100, largoCm: 244 }, datos);
  e = S.registrarNota(e, nota('n1', [canaleta()]), datos);
  assert.equal(e.consumos.n1.chapas[0].cantidad, 1);
  assert.equal(S.recortesDisponibles(e, 'galvanizado|C25|gris').length, 1);
});

test('rehacer el plan: el recorte que no estaba se descarta y la nota sale de una chapa', () => {
  let e = contar(vacio(), `chapa:${CHAPA}`, 5);
  e = S.agregarRecorte(e, { clave: CHAPA, anchoCm: '61', largoCm: '244' }, datos);
  const n = nota('n1', [canaleta()]);
  e = S.registrarNota(e, n, datos);
  assert.equal(S.existencias(e).get(`chapa:${CHAPA}`), 5);
  e = S.rehacerPlan(e, n, datos, { descartar: ['R-0001'] });
  assert.equal(S.existencias(e).get(`chapa:${CHAPA}`), 4);
  assert.equal(e.recortes.find((r) => r.id === 'R-0001').estado, 'descartado');
  // Rehacerlo otra vez no pierde ni inventa chapas.
  assert.equal(S.existencias(S.rehacerPlan(e, n, datos)).get(`chapa:${CHAPA}`), 4);
  // Si su recorte ya lo usó otra nota, no se puede.
  e = S.registrarNota(e, nota('n2', [canaleta()]), datos);
  assert.throws(() => S.rehacerPlan(e, n, datos), /ya se usaron/);
});

test('un recorte dice en qué notas sirve: borradores y emitidas que salen de chapa entera', () => {
  const e = S.registrarNota(vacio(), nota('n1', [canaleta()]), datos);
  const recorte = { clave: CHAPA, anchoCm: 60, largoCm: 244 };
  const borrador = nota('b', [canaleta({ largoCm: 100 })], { estado: 'borrador' });
  assert.deepEqual(S.notasParaRecorte(recorte, [nota('n1', [canaleta()]), borrador], datos, e).map((x) => x.nota.id), ['n1', 'b']);
  assert.equal(S.notasParaRecorte({ ...recorte, anchoCm: 59 }, [borrador], datos, e).length, 0); // la tira de 60 no entra en 59 ni girada
});

test('cortes láser: se descuentan los artículos y las boquetas de la canaleta; la tapa que no es estándar se fabrica', () => {
  let e = contar(vacio(), 'corte:h_tapa_hiper|TAPA HIPER 15 DER', 12);
  const conTapas = canaleta({ cantidad: 3, accesorios: { tapaIzquierda: 'soldada', tapaDerecha: 'soldada', boquetas: [{ id: 'b', tipo: 'boqueta', forma: 'redonda', diametroCm: 10, largoBocaCm: 10, posicionCm: 30 }] } });
  e = S.registrarNota(e, nota('n1', [articulo('h_tapa_hiper', 'TAPA HIPER 15 DER', 5), conTapas]), datos);
  assert.equal(S.existencias(e).get('corte:h_tapa_hiper|TAPA HIPER 15 DER'), 7);
  const { cortes, aFabricar } = e.consumos.n1;
  assert.deepEqual([cortes.length, cortes[1].cantidad], [2, 3]);
  assert.deepEqual(aFabricar.map((c) => c.cantidad), [3, 3]);
  assert.ok(!S.listaDeCortes(e, datos, '2026-12-29').some((a) => a.clave.startsWith('tapa|')));
  assert.match(aFabricar[0].nombre, /tapa izq\. para canaleta 1·20·32·7 \(D60\)/);
  assert.match(cortes[1].nombre, /boqueta redonda/);
});

test('vincular una boqueta de la nota con una pieza del depósito pasa el consumo y descuenta de ahí', () => {
  const destino = 'h_tapa_hiper|TAPA HIPER 15 DER';
  const conTapa = canaleta({ cantidad: 2, accesorios: { tapaIzquierda: 'ninguna', tapaDerecha: 'ninguna', boquetas: [{ tipo: 'boqueta', forma: 'redonda', diametroCm: 10, largoBocaCm: 10, posicionCm: 30 }] } });
  let e = contar(vacio(), `corte:${destino}`, 10);
  e = S.registrarNota(e, nota('n1', [conTapa]), datos);
  const { clave } = e.consumos.n1.cortes[0];
  e = S.vincular(e, clave, destino);
  assert.equal(S.existencias(e).get(`corte:${destino}`), 8);
  e = S.registrarNota(e, nota('n2', [conTapa]), datos);
  assert.equal(S.existencias(e).get(`corte:${destino}`), 6);
  assert.ok(!S.listaDeCortes(e, datos, '2026-12-29').some((a) => a.clave === clave));
});

test('la tapa de una canaleta estándar sale del depósito; si se cambia una medida, se fabrica', () => {
  const accesorios = { tapaIzquierda: 'soldada', tapaDerecha: 'engrampada', boquetas: [] };
  for (const [id, izq, der] of [['canaleta_americana', 'TAPA AMERICANA 15 IZQ', 'TAPA AMERICANA 15 DER'], ['std_canaleta_hiper', 'TAPA HIPER 15 IZQ', 'TAPA HIPER 15 DER']]) {
    const r = { ...crearRenglonDesdePlantilla(buscarPlantilla(datos.catalogo, id), datos.config), cantidad: 2, accesorios };
    assert.deepEqual(S.cortesDeRenglon(r, datos).map((c) => [c.nombre, c.cantidad, Boolean(c.aFabricar)]), [[izq, 2, false], [der, 2, false]]);
    r.perfil = structuredClone(r.perfil);
    r.perfil.tramos[2].medidaCm += 1;
    assert.ok(S.cortesDeRenglon(r, datos).every((c) => c.aFabricar));
  }
  const articulos = S.piezasDelCatalogo(datos).map((a) => a.clave);
  for (const t of datos.stock.tapasEstandar) for (const clave of [t.izquierda, t.derecha]) assert.ok(articulos.includes(clave), clave);
});

test('lo que nunca se contó queda "sin contar", no en cero', () => {
  const e = S.registrarNota(vacio(), nota('n1', [articulo('h_tapa_hiper', 'TAPA HIPER 15 DER', 5)]), datos);
  const a = S.listaDeCortes(e, datos, '2026-12-29').find((x) => x.clave === 'h_tapa_hiper|TAPA HIPER 15 DER');
  assert.equal(a.existencia, null);
  assert.equal(a.situacion, 'sin_contar');
  assert.equal(a.aPedir, null);
  assert.throws(() => S.registrarMovimiento(e, { item: `corte:${a.clave}`, tipo: 'entrada', cantidad: 3 }), /Primero contá/);
});

test('demo y borradores no descuentan; lo emitido antes de llevar stock solo cuenta como demanda', () => {
  let e = contar(vacio(), `chapa:${CHAPA}`, 10);
  e = S.sincronizar(e, [nota('d', [canaleta()], { demo: true }), nota('b', [canaleta()], { estado: 'borrador' }), nota('v', [canaleta()], { fechaEmision: '2026-11-02T12:00:00.000Z' })], datos);
  assert.deepEqual(Object.keys(e.consumos), ['v']);
  assert.equal(S.existencias(e).get(`chapa:${CHAPA}`), 10);
  assert.equal(e.recortes.length, 0);
  assert.equal(S.primerDia(e), '2026-11-02');
});

test('z de la normal y consumo por semana con las semanas en cero', () => {
  assert.ok(Math.abs(zDe(0.95) - 1.644854) < 1e-5);
  assert.ok(Math.abs(zDe(0.5)) < 1e-9);
  assert.ok(Math.abs(zDe(0.01) + 2.326348) < 1e-5);
  assert.deepEqual(consumoPorSemana([{ fecha: '2026-12-29', cantidad: 4 }, { fecha: '2026-12-10', cantidad: 2 }, { fecha: '2026-12-09', cantidad: 1 }], '2026-12-01', '2026-12-29'), [0, 3, 0, 4]);
});

test('política: fórmulas de revisión periódica con un caso hecho a mano', () => {
  const serie = [8, 12, 10, 10, 8, 12, 10, 10, 8, 12, 10, 10]; // media 10, desvío 1,4771
  const { media, desvio, tipo } = describirDemanda(serie);
  assert.equal(media, 10);
  assert.ok(Math.abs(desvio - 1.4771) < 1e-3);
  assert.equal(tipo, 'regular');
  const p = politicaDeReposicion({ serie, clase: 'A', plazoDiasHabiles: 5 }, datos.stock.demanda);
  // L = 1 semana, R = 1: SS = 1,6449·√2·1,4771 = 3,44 → 4; PP = 10 + 3,44 → 14; S = 20 + 3,44 → 24
  assert.deepEqual([p.estado, p.stockSeguridad, p.puntoPedido, p.nivelObjetivo, p.envioPromedio, p.cadaSemanas], ['firme', 4, 14, 24, 10, 1]);
  assert.equal(cantidadAPedir(p, 9, 5), 10);
  assert.equal(cantidadAPedir(p, 30, 0), 0);
  assert.equal(cantidadAPedir({ ...p, lote: 25 }, 9, 5), 25);
});

test('con poca historia no se inventa: faltan semanas; con demanda de planilla es estimada; sin plazo no se calcula', () => {
  const reglas = datos.stock.demanda;
  assert.equal(politicaDeReposicion({ serie: [3, 4], clase: 'A', plazoDiasHabiles: 5 }, reglas).estado, 'faltan_semanas');
  const est = politicaDeReposicion({ serie: [], estimadaSemanal: 9, clase: 'A', plazoDiasHabiles: 5 }, reglas);
  assert.equal(est.estado, 'estimada');
  assert.equal(est.desvio, 3);
  assert.equal(politicaDeReposicion({ serie: [1, 2, 1, 2], clase: 'A', plazoDiasHabiles: null }, reglas).estado, 'falta_plazo');
  assert.equal(politicaDeReposicion({ serie: [0, 0, 0, 0, 0], clase: 'A', plazoDiasHabiles: 5 }, reglas).estado, 'sin_consumo');
});

test('pedido al láser: queda en camino 5 días hábiles y al recibirlo entra lo que llegó', () => {
  const clave = 'h_tapa_hiper|TAPA HIPER 15 DER';
  let e = contar(vacio(), `corte:${clave}`, 2);
  e = S.pedirAlLaser(e, [{ clave, nombre: 'x', cantidad: 20 }, { clave: 'otra', nombre: 'y', cantidad: 0 }], datos, '2026-12-29');
  const [p] = e.pedidos;
  assert.equal(p.llega, '2027-01-05');
  assert.equal(p.lineas.length, 1);
  assert.equal(S.enCamino(e, clave), 20);
  e = S.recibirPedido(e, p.id, { [clave]: 18 });
  assert.equal(S.existencias(e).get(`corte:${clave}`), 20);
  assert.equal(S.enCamino(e, clave), 0);
  assert.throws(() => S.recibirPedido(e, p.id, {}), /ya se recibió/);
});

test('importar una planilla: reconoce columnas, empareja con el catálogo y carga conteo y demanda', () => {
  const csv = 'SKU;Descripción;Familia;Clase ABC;Stock (u);Demanda mensual;Módulo\r\n;Tapa Hiper 15 DER;Tapas;A;1.200;52;8-H\r\nZ9;Embudo recto 100;Embudos;B;7;;1-A\r\nZ8;Otra;;;abc;;\r\n';
  const planilla = leerPlanilla(csv);
  assert.deepEqual(planilla.mapa, { nombre: 1, codigo: 0, familia: 2, clase: 3, stock: 4, demanda: 5, ubicacion: 6 });
  assert.equal(planilla.periodo, 'mes');
  const { piezas, errores } = armarImportacion(planilla, S.piezasDelCatalogo(datos), datos.stock.familias);
  assert.equal(errores.length, 1);
  assert.equal(piezas[0].clave, 'h_tapa_hiper|TAPA HIPER 15 DER');
  assert.equal(piezas[0].nueva, false);
  assert.ok(Math.abs(piezas[0].demandaSemanal - 12) < 1e-9);
  assert.equal(piezas[1].familia, 'embudos');
  const lista = S.listaDeCortes(aplicarImportacion(vacio(), piezas), datos, '2026-12-29');
  assert.equal(lista.find((a) => a.clave === piezas[0].clave).existencia, 1200);
  assert.equal(lista.find((a) => a.nombre === 'Embudo recto 100').ubicacion, '1-A');
});

test('importar: "1.200" es mil doscientos, salvo que la columna traiga decimales con punto', () => {
  const stockDe = (csv) => armarImportacion(leerPlanilla(csv), [], datos.stock.familias).piezas.map((p) => p.stock);
  assert.deepEqual(stockDe('Pieza;Stock\nA;1.200\nB;35'), [1200, 35]);
  assert.deepEqual(stockDe('Pieza,Stock\nA,1.250\nB,0.5'), [1.25, 0.5]);
  assert.throws(() => leerPlanilla('Pieza;Stock'), /vacía/);
});

test('almacenamiento: la nota emitida se descuenta sola y borrar todo borra el stock', async () => {
  alm.configurarAlmacenamiento({ motor: crearMotorEnMemoria(), leerArchivo: async (n) => leerDatos(n) });
  await alm.cambiarStock(datos, (e) => S.registrarMovimiento(e, { item: `chapa:${CHAPA}`, tipo: 'conteo', cantidad: 3 }));
  const borrador = await alm.crearNotaVacia({ sucursalId: datos.sucursales[0].id, vendedorId: 'v' });
  await alm.emitirNota({ ...borrador, renglones: [canaleta()] }, datos.sucursales);
  assert.equal(S.existencias(await alm.leerStock(datos)).get(`chapa:${CHAPA}`), 2);
  assert.ok((await alm.exportarTodo()).stock);
  await alm.borrarNotasYContadores();
  assert.equal((await alm.leerStock(datos)).movimientos.length, 0);
});

test('las familias del depósito apuntan a productos que existen en el catálogo', () => {
  for (const f of datos.stock.familias) for (const id of f.plantillas) assert.ok(buscarPlantilla(datos.catalogo, id), id);
  assert.ok(S.piezasDelCatalogo(datos).length > 30);
});

test('la planilla que baja el programa se completa y se vuelve a importar: lo vacío no se toca', () => {
  const csv = 'Código;Pieza;Familia;Clase ABC;Ubicación;Stock (piezas);Demanda por semana;En camino;Seguridad;Pedir cuando queden;Nivel objetivo;Cada cuántas semanas\nTMP-1;TAPA AMERICANA 15 DER;Tapas, tapas con boqueta y tapitas;A;8-H;25;;;;;;\nTMP-2;TAPA AMERICANA 15 IZQ;Tapas, tapas con boqueta y tapitas;A;;;;;;;;';
  const planilla = leerPlanilla(csv);
  assert.deepEqual([planilla.mapa.stock, planilla.mapa.demanda, planilla.periodo], [5, 6, 'semana']);
  const { piezas, errores } = armarImportacion(planilla, S.piezasDelCatalogo(datos), datos.stock.familias);
  assert.deepEqual([errores.length, piezas[0].nueva, piezas[0].stock, piezas[1].stock], [0, false, 25, null]);
});
