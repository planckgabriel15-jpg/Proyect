import { test } from 'node:test';
import assert from 'node:assert/strict';

import { calcularDesarrollo } from '../src/logica/desarrollo.js';
import { calcularDesarrolloEspecial, validarParametros, parametrosVisibles } from '../src/logica/piezasEspeciales.js';
import { crearRenglonDesdePlantilla, duplicarRenglon, filtrarPlantillas, agruparPlantillas, buscarPlantilla } from '../src/logica/renglones.js';
import { calcularRenglon } from '../src/logica/calculoRenglon.js';
import { validarTramos } from '../src/logica/validaciones.js';
import { calcularGeometria } from '../src/logica/geometria.js';
import { completarTexto, textoDeTramos } from '../src/logica/descripcion.js';
import { armarCodigoGenerico, medidaParaCodigo } from '../src/logica/codigoGenerico.js';
import { crearBoqueta, describirAccesorios, detalleDeAccesorios, validarAccesorios } from '../src/logica/accesoriosCanaleta.js';
import { datosCompletos } from './ayudante.js';

const datos = datosCompletos();
const { config, catalogo, materiales } = datos;
const nuevo = (id) => crearRenglonDesdePlantilla(buscarPlantilla(catalogo, id), config);

test('catálogo: ids únicos, grupos existentes y solo productos de la empresa', () => {
  const ids = catalogo.plantillas.map((p) => p.id);
  assert.equal(new Set(ids).size, ids.length, 'hay ids repetidos');
  const grupos = new Set(catalogo.grupos.map((g) => g.id));
  for (const plantilla of catalogo.plantillas) {
    assert.ok(grupos.has(plantilla.grupo), `${plantilla.id}: grupo desconocido`);
    // Antes solo 'plegada' y 'especial'. Se sumaron los dos tipos pedidos para G-TEC (ver docs/CAMBIOS.md).
    assert.ok(['plegada', 'especial', 'metalmecanica', 'servicio'].includes(plantilla.tipoPieza));
  }
  for (const id of ['canaleta_nota_real', 'babeta_l_15', 'cumbrera_lisa_20', 'media_cumbrera', 'limahoya', 'tronera',
    'boqueta_suelta', 'tapa_suelta', 'curva_articulada', 'ramal', 'codo_rectangular', 'cano', 'sombrero_h', 'chapa_lisa', 'pieza_libre',
    'cenefa_punta_lis', 'cenefa_flor_lis', 'cenefa_pina', 'rejilla_ventilacion', 'conducto_pasapared', 'puerta_marco', 'cerradura_puerta_marco',
    'puerta_marco_gabinete', 'sombrerete_aprobado', 'cano_enlozado', 'balde', 'palangana', 'regadera', 'soporte_canaleta',
    'soporte_cano_rectangular', 'embudo_colector_moldura', 'colector_recto', 'compriband']) {
    assert.ok(buscarPlantilla(catalogo, id), `falta ${id}`);
  }
  // Productos que la empresa no publica, fuera del catálogo.
  for (const id of ['cupertina', 'alfeizar', 'perfil_z', 'sombrero_venturi', 'reduccion', 'canaleta_pecho_paloma']) {
    assert.equal(buscarPlantilla(catalogo, id), null, `${id} no debería estar`);
  }
});

test('catálogo: desarrollos de las plantillas plegadas', () => {
  const esperados = {
    canaleta_nota_real: 60, canaleta_americana: 33, babeta_l_15: 30, babeta_l_20: 40,
    babeta_sobre_chapa_sinusoidal: 25, babeta_sobre_chapa_trapezoidal: 25,
    cumbrera_lisa_15: 30, cumbrera_lisa_20: 40, media_cumbrera: 30, limahoya: 52, cenefa_lisa: 24, chapa_lisa: 10,
  };
  for (const [id, desarrollo] of Object.entries(esperados)) {
    assert.equal(calcularDesarrollo(buscarPlantilla(catalogo, id).perfil.tramos), desarrollo, id);
  }
});

test('catálogo: piezas plegadas con tramos válidos', () => {
  for (const plantilla of catalogo.plantillas.filter((p) => p.tipoPieza === 'plegada' && p.id !== 'pieza_libre')) {
    assert.deepEqual(validarTramos(plantilla.perfil.tramos, config).filter((p) => p.nivel === 'error'), [], plantilla.id);
    assert.equal(calcularGeometria(plantilla.perfil, config).segmentos.length, plantilla.perfil.tramos.length);
  }
});

test('catálogo: cada plantilla da un renglón sin errores y con código (de la tabla o genérico)', () => {
  // Las plantillas "a medida" (servicios y pieza metalmecánica) nacen con datos por completar: tienen su prueba aparte.
  for (const plantilla of catalogo.plantillas.filter((p) => p.id !== 'pieza_libre' && !p.aMedida)) {
    const renglon = crearRenglonDesdePlantilla(plantilla, config);
    const r = calcularRenglon(renglon, datos);
    assert.deepEqual(r.errores, [], `${plantilla.id}: ${r.errores.join(' | ')}`);
    if (plantilla.codigoPendiente) {
      // Productos relevados de las webs: NO tienen código de facturación y no se inventa (ver docs/CAMBIOS.md).
      assert.equal(r.codigo.codigo, null, `${plantilla.id}: no se inventa un código`);
      assert.ok(r.avisos.includes('Código pendiente: lo completa administración'), `${plantilla.id} sin aviso de código pendiente`);
    } else {
      assert.ok(r.codigo.codigo, `${plantilla.id} sin código`);
    }
    assert.ok(!r.descripcion.includes('?'), `${plantilla.id}: descripción incompleta "${r.descripcion}"`);
  }
});

test('buscador de plantillas', () => {
  assert.ok(filtrarPlantillas(catalogo, 'CAÑO').some((p) => p.id === 'cano'));
  assert.ok(filtrarPlantillas(catalogo, 'salamandra').some((p) => p.id === 'sombrero_canadiense'));
  // Primero los productos estándar de la plegadora, después las canaletas.
  assert.equal(agruparPlantillas(catalogo)[0].nombre, 'Productos estándar de la empresa (plegadora)');
  assert.equal(agruparPlantillas(catalogo)[1].nombre, 'Canaletas');
});

test('productos estándar de la plegadora: el desarrollo coincide con el de la pantalla de la plegadora', () => {
  // Totales de las fotos de la plegadora Delem (en mm → cm).
  const esperados = {
    std_cumbrera_d30: 30, std_media_cumbrera_d33: 33, std_limahoya_ch30: 33, std_canaleta_hiper: 32.9,
    std_esquinero_americana: 30.48, std_babeta_t101_sinus: 21.1, std_cumbrera_articulada_t101_macho: 19.45,
  };
  for (const [id, desarrollo] of Object.entries(esperados)) {
    const renglon = nuevo(id);
    const resultado = calcularRenglon(renglon, datos);
    assert.equal(resultado.desarrolloCm, desarrollo, id);
    assert.deepEqual(resultado.errores, [], id);
  }
  assert.equal(nuevo('std_cumbrera_d30').largoCm, 200);
  assert.equal(nuevo('std_babeta_t101_sinus').largoCm, 122);
  assert.ok(nuevo('std_canaleta_hiper').accesorios);
  assert.ok(filtrarPlantillas(catalogo, 'hiper').some((p) => p.id === 'std_canaleta_hiper'));
});

// ---------- código genérico ----------

test('código genérico: chapa lisa 10x10 negra → CL1010N (ejemplo de la empresa)', () => {
  const renglon = { ...nuevo('chapa_lisa'), largoCm: 10, terminacion: 'P', colorId: 'negro' };
  assert.equal(armarCodigoGenerico(renglon.codigoGenerico, renglon, materiales), 'CL1010N');
  const r = calcularRenglon(renglon, datos);
  assert.equal(r.codigo.codigo, 'CL1010N');
  assert.equal(r.codigo.generico, true);
  assert.ok(r.avisos.some((a) => a.startsWith('Código genérico')));
  assert.equal(r.puedeEmitirse, true);
});

test('código genérico: medidas sin coma y letra del material si no es prepintada', () => {
  assert.equal(medidaParaCodigo(7.5), '75');
  assert.equal(medidaParaCodigo(12.5), '125');
  const curva = nuevo('curva_articulada'); // Ø10, 90°, galvanizado natural
  assert.equal(calcularRenglon(curva, datos).codigo.codigo, 'CA1090Z');
  const sombrero = { ...nuevo('sombrero_h'), parametros: { forma: 'rectangular', ladoACm: 20, ladoBCm: 10 } };
  assert.equal(calcularRenglon(sombrero, datos).codigo.codigo, 'SHR2010Z');
  const boqueta = { ...nuevo('boqueta_suelta'), parametros: { forma: 'cuadrada', ladoACm: 10, largoBocaCm: 10, pestanaCm: 2 } };
  assert.equal(calcularRenglon(boqueta, datos).codigo.codigo, 'BQC10Z');
});

test('código genérico: si la tabla tiene una fila para ese elemento, manda la tabla', () => {
  const tabla = [...datos.codigos, { elemento: 'curva', material: 'CG', espesor: '05', terminacion: 'N', banda: 'UN', codigo: 'CURVA-REAL' }];
  const r = calcularRenglon(nuevo('curva_articulada'), { ...datos, codigos: tabla });
  assert.equal(r.codigo.codigo, 'CURVA-REAL');
  assert.equal(r.codigo.generico, false);
});

test('las piezas plegadas comunes siguen buscando en la tabla (no usan código genérico)', () => {
  const r = calcularRenglon({ ...nuevo('canaleta_nota_real'), terminacion: 'P', colorId: 'negro' }, datos);
  assert.equal(r.codigo.codigo, 'CG05P61');
  assert.equal(r.codigo.generico, false);
});

// ---------- tapas y boquetas puestas en la canaleta ----------

test('canaleta con tapas y boquetas: descripción, detalle y validación', () => {
  const canaleta = { ...nuevo('canaleta_nota_real'), terminacion: 'P', colorId: 'negro' };
  assert.deepEqual(canaleta.accesorios, { tapaIzquierda: 'ninguna', tapaDerecha: 'ninguna', boquetas: [] });
  canaleta.accesorios.tapaIzquierda = 'soldada';
  canaleta.accesorios.tapaDerecha = 'soldada';
  canaleta.accesorios.boquetas.push({ ...crearBoqueta(config), forma: 'rectangular', ladoACm: 10, ladoBCm: 5, posicionCm: 60 });
  // Con tapas o boquetas el frente se elige (pedido del 09/12/2026): sin elegirlo no se puede agregar.
  assert.ok(calcularRenglon(canaleta, datos).errores.some((e) => /FRENTE/.test(e)));
  canaleta.frente = 'derecha';
  const r = calcularRenglon(canaleta, datos);
  assert.equal(r.descripcion, '2,44 mts canaleta pp negro D60 CH 25 c/ 2 tapas soldadas y 1 boqueta');
  assert.equal(r.codigo.codigo, 'CG05P61');
  assert.deepEqual(r.errores, []);
  // Primera línea (pedido del usuario, 12/2026): izquierda y derecha se dicen mirando la canaleta de frente.
  assert.deepEqual(detalleDeAccesorios(canaleta.accesorios), [
    'Izquierda y derecha: mirando la canaleta de frente (ver FRENTE en el dibujo)',
    'Tapa izquierda: soldada', 'Tapa derecha: soldada',
    'Boqueta 1: boqueta rectangular 10x5, boca 10 cm, centro a 60 cm de la punta izquierda',
  ]);
  assert.equal(describirAccesorios({ tapaIzquierda: 'soldada', tapaDerecha: 'engrampada', boquetas: [] }), 'c/ tapa izq. soldada y tapa der. engrampada');
  assert.equal(describirAccesorios({ tapaIzquierda: 'soldada', tapaDerecha: 'engrampada', boquetas: [{}, {}] }), 'c/ tapa izq. soldada, tapa der. engrampada y 2 boquetas');
});

test('boqueta fuera del largo de la canaleta → error; pegada a la punta → aviso', () => {
  const acc = { tapaIzquierda: 'ninguna', tapaDerecha: 'ninguna', boquetas: [{ ...crearBoqueta(config), posicionCm: 300 }] };
  assert.ok(validarAccesorios(acc, 244, config).some((p) => p.nivel === 'error' && p.mensaje.includes('posición')));
  acc.boquetas[0].posicionCm = 2;
  assert.ok(validarAccesorios(acc, 244, config).some((p) => p.nivel === 'aviso'));
});

// ---------- piezas especiales ----------

test('boqueta suelta: parámetros y desarrollo según la forma', () => {
  const plantilla = buscarPlantilla(catalogo, 'boqueta_suelta');
  assert.deepEqual(parametrosVisibles(plantilla, { forma: 'redonda' }).map((d) => d.id), ['forma', 'diametroCm', 'largoBocaCm', 'pestanaCm']);
  assert.deepEqual(parametrosVisibles(plantilla, { forma: 'rectangular' }).map((d) => d.id), ['forma', 'ladoACm', 'ladoBCm', 'largoBocaCm', 'pestanaCm']);
  assert.equal(calcularDesarrolloEspecial('perimetroSegunForma', { forma: 'redonda', diametroCm: 10 }, config).desarrolloCm, 32.4);
  assert.equal(calcularDesarrolloEspecial('perimetroSegunForma', { forma: 'cuadrada', ladoACm: 10 }, config).desarrolloCm, 41);
  assert.equal(calcularDesarrolloEspecial('perimetroSegunForma', { forma: 'rectangular', ladoACm: 10, ladoBCm: 5 }, config).desarrolloCm, 31);
  const r = calcularRenglon(nuevo('boqueta_suelta'), datos);
  assert.equal(r.descripcion, 'boqueta suelta redonda Ø10 galv D32,4 CH 25');
});

test('sombreros: circulares o rectangulares', () => {
  const circular = calcularRenglon(nuevo('sombrero_canadiense'), datos);
  assert.equal(circular.descripcion, 'sombrero canadiense circular Ø15 galv CH 25');
  const rect = calcularRenglon({ ...nuevo('sombrero_spiro'), parametros: { forma: 'rectangular', ladoACm: 20, ladoBCm: 10 } }, datos);
  assert.equal(rect.descripcion, 'sombrero tipo Spiro rectangular 20x10 galv CH 25');
});

test('fórmulas de piezas especiales (SUPUESTO)', () => {
  assert.equal(calcularDesarrolloEspecial('perimetroRedondo', { diametroCm: 10 }, config).desarrolloCm, 32.4);
  assert.equal(calcularDesarrolloEspecial('perimetroRectangular', { ladoACm: 10, ladoBCm: 5 }, config).desarrolloCm, 31);
  assert.equal(calcularDesarrolloEspecial('unidad', {}, config).porUnidad, true);
});

test('desarrollo corregido a mano queda registrado', () => {
  const r = calcularRenglon({ ...nuevo('cano'), desarrolloManualCm: '33,5' }, datos);
  assert.equal(r.desarrolloCm, 33.5);
  assert.equal(r.desarrolloEsManual, true);
});

test('parámetros inválidos → error', () => {
  const plantilla = buscarPlantilla(catalogo, 'curva_articulada');
  assert.equal(validarParametros(plantilla, { diametroCm: 0, anguloGrados: 60, gajos: 1 }).length, 3);
});

test('tapa suelta: trae el perfil de la canaleta, se cotiza por unidad', () => {
  const tapa = nuevo('tapa_suelta');
  assert.equal(tapa.perfil.tramos.length, 4);
  const r = calcularRenglon(tapa, datos);
  assert.equal(r.porUnidad, true);
  assert.equal(r.descripcion, 'tapa suelta izquierda canaleta galv CH 25');
  assert.equal(r.codigo.codigo, 'TS60Z');
  const sinPerfil = calcularRenglon({ ...tapa, perfil: { direccionInicial: 'arriba', tramos: [] } }, datos);
  assert.ok(sinPerfil.errores.some((e) => e.startsWith('La tapa necesita')));
});

test('duplicar renglón', () => {
  const original = nuevo('babeta_l_15');
  const copia = duplicarRenglon(original);
  assert.notEqual(copia.id, original.id);
  copia.perfil.tramos[0].medidaCm = 99;
  assert.equal(original.perfil.tramos[0].medidaCm, 15);
});

test('textos: completar parámetros y tramos', () => {
  assert.equal(completarTexto('caño Ø{diametroCm}', {}), 'caño Ø?');
  assert.equal(completarTexto('x {medidas}', { forma: 'cuadrada', ladoACm: 7.5 }), 'x 7,5x7,5');
  assert.equal(textoDeTramos(buscarPlantilla(catalogo, 'canaleta_nota_real').perfil.tramos), '1 (dobl. aplast.) + 20 + 32 + 7 = 60');
  assert.equal(textoDeTramos(buscarPlantilla(catalogo, 'babeta_sobre_chapa_sinusoidal').perfil.tramos), '1 (dobl.) + 12 + 12 (láser sinusoidal) = 25');
});

test('prepintado sin color ni lado de pintura → errores', () => {
  const r = calcularRenglon({ ...nuevo('babeta_l_15'), terminacion: 'P', colorId: null, ladoPintura: null }, datos);
  assert.ok(r.errores.includes('Elegí el color de la chapa prepintada'));
  assert.ok(r.errores.includes('Indicá qué cara va pintada'));
});

test('canaleta con tapas y boquetas: además del código de la canaleta, lleva el de cada tapa y boqueta', () => {
  const canaleta = { ...nuevo('canaleta_nota_real'), terminacion: 'P', colorId: 'negro', cantidad: 2 };
  canaleta.accesorios.tapaIzquierda = 'soldada';
  canaleta.accesorios.tapaDerecha = 'engrampada';
  canaleta.accesorios.boquetas.push({ ...crearBoqueta(config), forma: 'rectangular', ladoACm: 10, ladoBCm: 5, posicionCm: 60 });
  const r = calcularRenglon(canaleta, datos);
  assert.equal(r.codigo.codigo, 'CG05P61');
  // Las dos tapas tienen el mismo código (tapa suelta de esa canaleta) → se suman.
  assert.deepEqual(r.codigosAdicionales.map((c) => [c.codigo, c.cantidad]), [['TS60N', 4], ['BQR105N', 2]]);
  const sinAccesorios = calcularRenglon(nuevo('canaleta_nota_real'), datos);
  assert.deepEqual(sinAccesorios.codigosAdicionales, []);
});

test('caño de bajada: redondo, cuadrado o rectangular', () => {
  const redondo = calcularRenglon(nuevo('cano'), datos);
  assert.equal(redondo.descripcion, '1,00 mts caño Ø10 galv D32,4 CH 25');
  assert.equal(redondo.codigo.codigo, 'CN10100Z');
  const cuadrado = calcularRenglon({ ...nuevo('cano'), parametros: { forma: 'cuadrada', ladoACm: 8 } }, datos);
  assert.equal(cuadrado.desarrolloCm, 33);
  assert.equal(cuadrado.codigo.codigo, 'CNC8100Z');
});

test('artículos de catálogo: sin material ni calibre, con código genérico', () => {
  const rejilla = { ...nuevo('rejilla_ventilacion'), parametros: { medida: '15x30' } };
  const r = calcularRenglon(rejilla, datos);
  assert.equal(r.descripcion, 'rejilla de ventilación aprobada 15x30');
  assert.equal(r.codigo.codigo, 'RV1530');
  assert.deepEqual(r.errores, []);
  assert.equal(calcularRenglon(nuevo('balde'), datos).codigo.codigo, 'BA');
  assert.equal(calcularRenglon({ ...nuevo('soporte_canaleta'), parametros: { forma: 'moldura' } }, datos).codigo.codigo, 'SPM');
});

test('prepintada de los dos lados: ya no se puede (una sola cara)', () => {
  // Antes se aceptaba y la descripción decía "2 caras". Desde el 09/12/2026 el área comercial pidió que no:
  // no se prepinta de los dos lados (ver docs/CAMBIOS.md, F4). Una nota vieja ya emitida conserva su foto.
  const r = calcularRenglon({ ...nuevo('babeta_l_15'), terminacion: 'P', colorId: 'negro', ladoPintura: 'ambos' }, datos);
  assert.deepEqual(r.errores, ['No se prepinta de los dos lados: elegí qué cara va pintada']);
  assert.ok(!config.ladosPintura.some((o) => o.valor === 'ambos'), 'la opción ya no se ofrece');
});

test('vendedores numerados (sin nombres)', async () => {
  const { leerDatos } = await import('./ayudante.js');
  const vendedores = leerDatos('vendedores.json').vendedores;
  // Eran 30 (Abasto). Con el grupo de empresas se suman 3 de HIPER y 3 de G-TEC (ver docs/CAMBIOS.md).
  assert.equal(vendedores.length, 36);
  assert.equal(vendedores[0].nombre, 'Vendedor 1');
  assert.equal(vendedores[29].nombre, 'Vendedor 30');
});
