// Cambios pedidos el 09/12/2026 a partir de notas de pedido reales de las sucursales:
// lo estándar sin dibujo, una sola cara pintada, croquis a mano para trabajos especiales,
// hoja con el formato del talonario, productos que aparecían en las notas y logos originales.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import { crearRenglonDesdePlantilla, buscarPlantilla, datosParaRepetir } from '../src/logica/renglones.js';
import { calcularRenglon } from '../src/logica/calculoRenglon.js';
import { esTrabajoEspecifico, llevaDibujo, tieneCroquis, perfilSinCambios } from '../src/logica/dibujo.js';
import { mostrar3d } from '../src/logica/fotoCalculo.js';
import { armarHoja } from '../src/logica/hojaImpresa.js';
import { cantidadDeLaNota } from '../src/logica/chapas.js';
import { limpiarCroquis, svgDelCroquis, simplificarTrazo, puntosDelCroquis } from '../src/vistas2d/croquisSvg.js';
import { svgDelPerfil } from '../src/vistas2d/perfilSvg.js';
import { datosCompletos, renglonCanaletaNotaReal, leerDatos } from './ayudante.js';

const datos = datosCompletos();
const { catalogo, config } = datos;
const nuevo = (id) => crearRenglonDesdePlantilla(buscarPlantilla(catalogo, id), config);
const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');

// ---------- lo estándar no lleva dibujo ----------

test('dibujo: lo estándar no lleva ni 2D ni 3D; los trabajos específicos sí', () => {
  const sinDibujo = ['std_media_cumbrera_d33', 'std_cumbrera_d30', 'canaleta_americana', 'babeta_l_15', 'boqueta_suelta', 'cano', 'compriband', 'h_montante'];
  for (const id of sinDibujo) {
    const r = nuevo(id);
    assert.equal(llevaDibujo(r, catalogo), false, `${id} es estándar`);
    assert.equal(mostrar3d(r, { mostrar3d: 'auto' }, datos), false, `${id} sin 3D`);
    assert.equal(mostrar3d(r, { mostrar3d: 'si' }, datos), false, `${id}: ni pidiendo 3D en toda la nota`);
  }
  // Específicos: medida cambiada, pieza libre, tapas o boquetas, láser, cortes, pendiente, desarrollo a mano.
  const cambiada = nuevo('babeta_l_15'); cambiada.perfil.tramos[0].medidaCm = 12;
  const conTapa = nuevo('canaleta_americana'); conTapa.accesorios.tapaIzquierda = 'soldada';
  const conBoqueta = nuevo('canaleta_nota_real'); conBoqueta.accesorios.boquetas.push({ ...config.accesoriosCanaleta.boquetaPorDefecto });
  const conCorte = nuevo('chapa_lisa'); conCorte.cortes = [{ tramo: 0, forma: 'redonda', diametroCm: 5, posicionCm: 20 }];
  const conPendiente = nuevo('canaleta_nota_real'); conPendiente.conPendiente = true;
  const libre = nuevo('pieza_libre'); libre.perfil.tramos = [{ medidaCm: 10, anguloPliegue: 90, sentido: 'izquierda', tipo: 'normal' }];
  const boquetaAMano = { ...nuevo('boqueta_suelta'), desarrolloManualCm: 40 };
  for (const [nombre, r] of Object.entries({ cambiada, conTapa, conBoqueta, conCorte, conPendiente, libre, boquetaAMano, laser: nuevo('cumbrera_sinusoidal_20'), tapaSuelta: nuevo('tapa_suelta') })) {
    assert.equal(esTrabajoEspecifico(r, catalogo), true, nombre);
    assert.equal(llevaDibujo(r, catalogo), true, nombre);
  }
  assert.equal(mostrar3d(cambiada, { mostrar3d: 'auto' }, datos), true, 'un trabajo específico puede llevar 3D');
  // El vendedor puede forzarlo en el renglón.
  assert.equal(llevaDibujo({ ...nuevo('babeta_l_15'), conDibujo: true }, catalogo), true);
  assert.equal(llevaDibujo({ ...cambiada, conDibujo: false }, catalogo), false);
  // Comparar con el catálogo: el mismo perfil es estándar aunque sea otro objeto.
  assert.equal(perfilSinCambios(nuevo('limahoya'), buscarPlantilla(catalogo, 'limahoya')), true);
});

test('hoja: un pedido de productos estándar sale sin dibujos, como "med cumb D33 x 2 mt" en el talonario', () => {
  const cumbrera = { ...nuevo('std_media_cumbrera_d33'), id: 'a', largoCm: 200, cantidad: 30 };
  const canaleta = { ...nuevo('canaleta_americana'), id: 'b', largoCm: 200, cantidad: 30 };
  const grampa = { ...nuevo('grampa_plana'), id: 'c', cantidad: 30 };
  const hoja = armarHoja({ id: 'n', estado: 'emitida', numero: 11506, sucursalId: 'juan_b_justo', vendedorId: 'v04', cliente: 'Local', factura: '-', fechaEmision: '2026-11-24T10:00:00', renglones: [cumbrera, canaleta, grampa] }, datos);
  assert.deepEqual(hoja.renglones.map((r) => r.dibujo), [null, null, null]);
  assert.deepEqual(hoja.renglones.map((r) => r.con3d), [false, false, false]);
  assert.deepEqual(hoja.renglones.map((r) => r.ficha.length), [0, 0, 0], 'sin ficha: el material está en la descripción');
  assert.equal(hoja.renglones[2].codigo, 'GP510');
  assert.equal(hoja.renglones[2].descripcion, 'grampa plana 5x10');
});

// ---------- formato del talonario ----------

test('hoja: sigla de la sucursal, número con ceros, fecha en casillas y columnas como el talonario', () => {
  const nota = { id: 'n', estado: 'emitida', numero: 11506, sucursalId: 'juan_b_justo', vendedorId: 'v04', cliente: 'Local', factura: '27636', fechaEmision: '2026-11-24T10:00:00', prioridad: 'urgente', renglones: [renglonCanaletaNotaReal()] };
  const hoja = armarHoja(nota, datos);
  assert.equal(hoja.sigla, 'JBJ');
  assert.equal(hoja.numeroConCeros, '0011506');
  assert.deepEqual(hoja.fechaPartes, ['24', '11', '26']);
  assert.equal(hoja.urgente, true);
  assert.equal(armarHoja({ ...nota, sucursalId: 'donato_alvarez', numero: 9667 }, datos).sigla, 'D.A.');
  assert.equal(armarHoja({ ...nota, sucursalId: 'monsenor_pablo_cabrera' }, datos).sigla, 'MONSE');
  assert.equal(armarHoja({ ...nota, estado: 'borrador', numero: null }, datos).numeroConCeros, 'BORRADOR');
  // Las columnas: la cantidad de piezas a la izquierda y la cantidad que se factura a la derecha.
  const r = hoja.renglones[0];
  assert.deepEqual([r.piezas, r.cantidad], ['1', '1']);
  // La pantalla de impresión arma "Cantidad | Descripción | Código | Cantidad".
  const fuente = readFileSync(join(raiz, 'src/pantallas/impresion.js'), 'utf8');
  assert.match(fuente, /'Cantidad'\)[\s\S]*'Descripción'\)[\s\S]*'Código'\)[\s\S]*'Cantidad'\)/);
  // Cada sucursal tiene su sigla.
  for (const s of datos.sucursales) assert.ok(s.abreviatura, `${s.id} sin sigla`);
});

// ---------- una sola cara pintada ----------

test('pintura: una sola cara; la cara pintada queda marcada a lo largo de toda la pieza en el 2D', () => {
  assert.deepEqual(config.ladosPintura.map((o) => o.valor), ['afuera', 'adentro']);
  const canaleta = { ...renglonCanaletaNotaReal(), terminacion: 'P', colorId: 'negro', ladoPintura: 'afuera' };
  const afuera = svgDelPerfil(canaleta.perfil, { config, ladoPintura: 'afuera' });
  const adentro = svgDelPerfil(canaleta.perfil, { config, ladoPintura: 'adentro' });
  const marcas = (svg) => (svg.match(/class="perfil-cara-pintada"/g) || []).length;
  assert.equal(marcas(afuera), canaleta.perfil.tramos.length, 'una marca por cada tramo');
  assert.notEqual(afuera, adentro, 'pintar la otra cara cambia el dibujo');
  // Y la marca de "adentro" queda del otro lado que la de "afuera" (no la misma cara con otro nombre).
  const primera = (svg) => svg.match(/class="perfil-cara-pintada" x1="([\d.-]+)" y1="([\d.-]+)"/).slice(1).map(Number);
  assert.notDeepEqual(primera(afuera), primera(adentro));
  // De los dos lados: no se puede.
  assert.ok(calcularRenglon({ ...canaleta, ladoPintura: 'ambos' }, datos).errores.includes('No se prepinta de los dos lados: elegí qué cara va pintada'));
  // Sin dibujo (estándar) la cara pintada va escrita en la hoja.
  const hoja = armarHoja({ id: 'n', estado: 'borrador', sucursalId: 'colon', renglones: [canaleta] }, datos);
  assert.deepEqual(hoja.renglones[0].notas, [{ rotulo: 'Pintura', valor: '1 cara, AFUERA' }]);
});

// ---------- trabajo especial, croquis, mano de obra ----------

test('trabajo especial: desarrollo escrito por el vendedor, código por banda, croquis y cantidad de chapas', () => {
  const r = nuevo('trabajo_especial');
  assert.ok(calcularRenglon(r, datos).errores.includes('Falta "Desarrollo"'));
  Object.assign(r.parametros, { descripcion: 'plegado especial', desarrolloCm: 47 });
  Object.assign(r, { largoCm: 70, terminacion: 'P', colorId: 'negro', ladoPintura: 'afuera', cantidad: 1 });
  const calculo = calcularRenglon(r, datos);
  assert.deepEqual(calculo.errores, []);
  assert.equal(calculo.descripcion, '0,70 mts plegado especial pp negro D47 CH 25');
  assert.equal(calculo.codigo.codigo, 'CG05P60', 'D47 → banda 60 con la tabla de ejemplo');
  assert.equal(cantidadDeLaNota(r, calculo, config).texto, '0,29');
  // Siempre es un trabajo específico; con croquis se imprime el croquis.
  assert.equal(esTrabajoEspecifico(r, catalogo), true);
  r.croquis = { ancho: 800, alto: 500, trazos: [{ tipo: 'rect', puntos: [[100, 100], [400, 300]] }, { tipo: 'cota', puntos: [[100, 330], [400, 330]], texto: '40' }] };
  const hoja = armarHoja({ id: 'n', estado: 'borrador', sucursalId: 'colon', renglones: [r] }, datos);
  assert.ok(hoja.renglones[0].croquis, 'el croquis va en la hoja');
  // Repetir la nota copia el croquis.
  assert.equal(datosParaRepetir({ cliente: 'X', renglones: [r] }).renglones[0].croquis.trazos.length, 2);
});

test('croquis: limpia datos rotos, escapa el texto y no se infla', () => {
  const sucio = { ancho: 800, alto: 500, trazos: [
    { tipo: 'lapiz', puntos: [[1, 1], [2, 2], [50, 50]] },
    { tipo: 'linea', puntos: [[1, 1]] },                          // le falta un punto
    { tipo: 'texto', puntos: [[10, 10]], texto: '   ' },          // vacío
    { tipo: 'pincel', puntos: [[1, 1], [2, 2]] },                 // herramienta desconocida
    { tipo: 'circulo', puntos: [[100, 100], ['x', 5]] },          // número roto
    { tipo: 'texto', puntos: [[20, 20]], texto: '<img src=x onerror=alert(1)>' },
  ] };
  const limpio = limpiarCroquis(sucio);
  assert.deepEqual(limpio.trazos.map((t) => t.tipo), ['lapiz', 'texto']);
  const svg = svgDelCroquis(sucio);
  assert.ok(!svg.includes('<img'), 'el texto se escapa');
  assert.ok(svg.includes('&lt;img'));
  assert.equal(svgDelCroquis(null), '');
  assert.equal(tieneCroquis({ croquis: { trazos: [] } }), false);
  // Un trazo a mano con cientos de puntos casi iguales se achica.
  const tembloroso = Array.from({ length: 500 }, (_, i) => [i * 0.1, i * 0.1]);
  const simple = simplificarTrazo(tembloroso);
  assert.ok(simple.length < 30, `${simple.length} puntos`);
  assert.deepEqual(simple.at(-1), tembloroso.at(-1), 'conserva el final');
  assert.equal(puntosDelCroquis(limpio), 4);
});

test('mano de obra (MO), gabinete de gas y grampa plana: tal cual las notas reales', () => {
  const mo = nuevo('mano_de_obra');
  mo.parametros.alcance = 'remachar y sellar';
  mo.cantidad = 0.5;
  const r = calcularRenglon(mo, datos);
  assert.deepEqual(r.errores, []);
  assert.equal(r.codigo.codigo, 'MO');
  assert.equal(r.descripcion, 'mano de obra: remachar y sellar');
  const gabinete = { ...nuevo('gabinete_gas'), terminacion: 'P', colorId: 'gris', ladoPintura: 'afuera' };
  const g = calcularRenglon(gabinete, datos);
  assert.deepEqual(g.errores, []);
  assert.equal(g.descripcion, 'gabinete de gas 150x60x60 espalda abierta pp gris CH 25');
  assert.ok(g.avisos.includes('Código pendiente: lo completa administración'), 'el código de la nota real no se lee: no se inventa');
  assert.equal(calcularRenglon(nuevo('grampa_plana'), datos).codigo.codigo, 'GP510');
});

test('catálogo: todo el grupo a mano y logos originales de HIPER y G-TEC', () => {
  for (const e of leerDatos('empresas.json').empresas) {
    assert.ok(e.logo, `${e.id} sin logo`);
    assert.ok(existsSync(join(raiz, e.logo)), `${e.id}: no está el archivo ${e.logo}`);
  }
  const fuente = readFileSync(join(raiz, 'src/pantallas/asistente.js'), 'utf8');
  assert.match(fuente, /verTodoElGrupo \?\? true/, 'por defecto se ve todo el catálogo del grupo');
});
