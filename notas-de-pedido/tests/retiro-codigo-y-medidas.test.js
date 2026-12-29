// Pedido del área comercial (29/12/2026): medidas solas en el tablero, base con pendiente,
// código que se completa solo y se puede cambiar, y local de retiro del cliente.
import test from 'node:test';
import assert from 'node:assert/strict';
import { datosCompletos, renglonCanaletaNotaReal } from './ayudante.js';
import { calcularRenglon } from '../src/logica/calculoRenglon.js';
import { crearRenglonDesdePlantilla, datosParaRepetir } from '../src/logica/renglones.js';
import { validarNota, faltantesDeNota } from '../src/logica/validaciones.js';
import { armarHoja } from '../src/logica/hojaImpresa.js';
import { fotoDelCalculo } from '../src/logica/fotoCalculo.js';
import { localDeRetiro } from '../src/logica/empresas.js';
import { limpiarCodigoManual } from '../src/logica/codigos.js';
import { llevaDibujo } from '../src/logica/dibujo.js';
import { ponerConMedidas, ponerPlegado, cambiarFigura, alternarMedidas, figuraElegida, textoDeCota, desarrolloDibujado, validarCroquis } from '../src/logica/tablero.js';
import { dibujosDeRenglon } from '../src/vistas2d/hojaSvg.js';
import { svgDelCroquis, limpiarCroquis } from '../src/vistas2d/croquisSvg.js';

const datos = datosCompletos();
const { catalogo } = datos;
const ESCALA = { ancho: 800, alto: 500, escalaCm: 5 }; // un cuadradito (25 puntos) = 5 cm
const medidas = (trazos) => trazos.filter((t) => t.tipo === 'cota').map((t) => textoDeCota(t, { ...ESCALA, trazos }));
const poner = (tipo, puntos, previos = []) => ponerConMedidas(previos, { tipo, puntos });

test('línea, rectángulo y círculo salen con su medida a escala', () => {
  assert.deepEqual(medidas(poner('linea', [[100, 100], [300, 100]]).trazos), ['40']);
  assert.deepEqual(medidas(poner('rect', [[300, 300], [100, 200]]).trazos).sort(), ['20', '40'], 'da igual de qué esquina se arrastre');
  const circulo = poner('circulo', [[300, 200], [350, 200]]).trazos;
  assert.deepEqual(medidas(circulo), ['20'], 'la medida es el diámetro, no el radio');
  assert.match(svgDelCroquis({ ...ESCALA, trazos: circulo }), /Ø 20/);
  assert.equal(limpiarCroquis({ ...ESCALA, trazos: circulo }).trazos[1].diametro, true, 'el Ø sobrevive al guardado');
  assert.deepEqual(medidas(poner('arco', [[100, 200], [200, 150], [300, 200]]).trazos), ['40', '10'], 'la curva: abertura y altura');
  assert.deepEqual(medidas(poner('lapiz', [[0, 0], [100, 100]]).trazos), [], 'el lápiz no se mide');
  assert.deepEqual(validarCroquis({ ...ESCALA, trazos: circulo }).filter((p) => p.nivel === 'error'), [], 'con las medidas puestas se puede agregar');
});

test('las medidas nunca quedan fuera de la hoja, aunque se dibuje contra el borde', () => {
  const bordes = [[[0, 0], [800, 0]], [[0, 500], [800, 500]], [[0, 0], [0, 500]], [[800, 0], [800, 500]], [[0, 0], [300, 200]], [[500, 300], [800, 500]]];
  for (const puntos of bordes) {
    for (const tipo of ['linea', 'rect']) {
      if (tipo === 'rect' && (puntos[0][0] === puntos[1][0] || puntos[0][1] === puntos[1][1])) continue;
      for (const cota of poner(tipo, puntos).trazos.filter((t) => t.tipo === 'cota')) {
        // El medio es donde va el número.
        const [x, y] = [0, 1].map((k) => (cota.puntos[0][k] + cota.puntos[1][k]) / 2);
        assert.ok(x >= 0 && x <= 800 && y >= 0 && y <= 500, `${tipo} ${JSON.stringify(puntos)} -> ${x},${y}`);
      }
    }
  }
});

test('al corregir la figura la medida la sigue; lo escrito a mano se conserva', () => {
  const { trazos, indices } = poner('linea', [[100, 100], [300, 100]]);
  assert.equal(figuraElegida(trazos, indices), 0);
  const larga = cambiarFigura(trazos, indices, 0, [[100, 100], [400, 100]]);
  assert.deepEqual(medidas(larga), ['60']);
  const escrita = trazos.map((t) => (t.tipo === 'cota' ? { ...t, auto: false, texto: '41,5' } : t));
  assert.deepEqual(medidas(cambiarFigura(escrita, indices, 0, [[100, 100], [400, 100]])), ['41,5']);
  const sin = alternarMedidas(trazos, indices);
  assert.equal(sin.trazos.length, 1);
  assert.deepEqual(medidas(alternarMedidas(sin.trazos, sin.indices).trazos), ['40'], 'se pueden volver a poner');
});

test('las medidas de otras figuras no tocan el desarrollo del plegado', () => {
  const plegado = ponerPlegado([], [[100, 100], [100, 200], [300, 200]]).trazos;
  const solo = desarrolloDibujado({ ...ESCALA, trazos: plegado });
  const conLinea = poner('linea', [[500, 100], [700, 100]], plegado).trazos.map((t, i, a) => (i === a.length - 1 ? { ...t, auto: false, texto: '99' } : t));
  assert.ok(solo > 0);
  assert.equal(desarrolloDibujado({ ...ESCALA, trazos: conLinea }), solo);
});

test('base con pendiente: nace sin medidas, calcula y lleva dibujo; la estándar no', () => {
  const plantilla = catalogo.plantillas.find((p) => p.id === 'base_con_pendiente');
  const base = crearRenglonDesdePlantilla(plantilla, datos.config);
  assert.equal(calcularRenglon(base, datos).puedeEmitirse, false, 'ninguna medida viene inventada');
  Object.assign(base.parametros, { diametroCm: 40, pendienteModo: 'porcentaje', pendientePorc: 30, altoCortoCm: 15, baseLargoCm: 80, baseAnchoCm: 70 });
  const r = calcularRenglon(base, datos);
  assert.deepEqual(r.errores, []);
  assert.match(r.descripcion, /pendiente 30% Ø40/i);
  assert.equal(llevaDibujo(base, catalogo), true);
  assert.match(dibujosDeRenglon(base, 'especial', datos).principal, /viewBox="0 0 640 420"[\s\S]*pendiente 30 %/, 'en la hoja el esquema sale entero');
  const estandar = catalogo.plantillas.find((p) => p.id === 'h_bases_extractores_eolicos');
  assert.equal(llevaDibujo(crearRenglonDesdePlantilla(estandar, datos.config), catalogo), false);
});

test('código: se completa solo, se puede cambiar y vaciándolo vuelve el automático', () => {
  const renglon = renglonCanaletaNotaReal();
  const automatico = calcularRenglon(renglon, datos);
  assert.equal(automatico.codigo.codigo, 'CG05P61');
  const mano = calcularRenglon({ ...renglon, codigoManual: '  abc 12 ' }, datos);
  assert.equal(mano.codigo.codigo, 'ABC 12');
  assert.equal(mano.codigo.manual, true);
  assert.equal(mano.codigoAutomatico, 'CG05P61');
  assert.equal(mano.puedeEmitirse, true);
  assert.equal(calcularRenglon({ ...renglon, codigoManual: '   ' }, datos).codigo.codigo, 'CG05P61');
  assert.equal(limpiarCodigoManual(undefined), '');
  // Queda en la foto y sale impreso.
  const foto = fotoDelCalculo({ ...renglon, codigoManual: 'ABC-12' }, calcularRenglon({ ...renglon, codigoManual: 'ABC-12' }, datos), datos.config);
  assert.equal(foto.codigo, 'ABC-12');
  assert.equal(foto.codigoManual, true);
  assert.equal(foto.codigoAutomatico, 'CG05P61');
});

test('código: lo que no está en la tabla lleva uno provisorio, siempre el mismo', () => {
  const sinFila = { ...datos, codigos: datos.codigos.filter((f) => f.codigo !== 'CG05P61') };
  const r = calcularRenglon(renglonCanaletaNotaReal(), sinFila);
  assert.match(r.codigo.codigo, /^TMP-\d{5}$/);
  assert.equal(r.codigo.generico, true);
  assert.equal(r.puedeEmitirse, true);
  assert.equal(calcularRenglon(renglonCanaletaNotaReal(), sinFila).codigo.codigo, r.codigo.codigo);
});

test('código: los de tapas y boquetas también se pueden cambiar', () => {
  const renglon = renglonCanaletaNotaReal();
  renglon.frente = renglon.frente || 'derecha';
  renglon.accesorios = { ...renglon.accesorios, tapaIzquierda: 'engrampada', boquetas: renglon.accesorios?.boquetas || [] };
  const extra = calcularRenglon(renglon, datos).codigosAdicionales[0];
  assert.ok(extra);
  renglon.codigosExtraManual = { [extra.automatico]: 'tapa-1' };
  assert.equal(calcularRenglon(renglon, datos).codigosAdicionales[0].codigo, 'TAPA-1');
});

test('local de retiro: obligatorio, manda en la hoja y no se copia al repetir', () => {
  const renglon = renglonCanaletaNotaReal();
  const nota = { id: 'n', estado: 'borrador', numero: null, sucursalId: 'colon', retiroId: null, cliente: 'X', factura: '1', renglones: [renglon] };
  const r = [calcularRenglon(renglon, datos)];
  assert.equal(validarNota(nota, r).puedeEmitir, false);
  assert.deepEqual(faltantesDeNota(nota, r).map((f) => [f.donde, f.campo]), [['encabezado', 'retiroId']]);
  assert.equal(localDeRetiro(nota, datos), null);
  const emitida = { ...nota, retiroId: 'juan_b_justo', estado: 'emitida', numero: 8 };
  assert.equal(validarNota(emitida, r).puedeEmitir, true);
  const hoja = armarHoja(emitida, datos);
  assert.equal(hoja.sigla, 'JBJ', 'en grande va donde se retira');
  assert.notEqual(hoja.pie.tomada, hoja.retiro, 'y al pie donde se tomó');
  assert.equal('retiroId' in datosParaRepetir(emitida), false);
  // Las notas de antes no tienen el dato: se retiraban donde se tomaron.
  assert.equal(localDeRetiro({ estado: 'emitida', sucursalId: 'colon' }, datos).id, 'colon');
});

test('base: la pendiente sale de los dos muros, del porcentaje o de lo que sube por metro', () => {
  const plantilla = catalogo.plantillas.find((p) => p.id === 'base_con_pendiente');
  const con = (datosPendiente) => {
    const base = crearRenglonDesdePlantilla(plantilla, datos.config);
    Object.assign(base.parametros, { diametroCm: 40, altoCortoCm: 15, baseLargoCm: 80, baseAnchoCm: 70 }, datosPendiente);
    return { base, r: calcularRenglon(base, datos), svg: dibujosDeRenglon(base, 'especial', datos).principal };
  };
  assert.equal(crearRenglonDesdePlantilla(plantilla, datos.config).parametros.pendienteModo, 'muros', 'lo más común viene primero');
  // Muros de 3,20 y 2,60 m separados 4 m: sube 60 en 400 = 15 %. Lado largo: 15 + 40 x 0,15 = 21.
  const muros = con({ muroAltoCm: 320, muroBajoCm: 260, distanciaMurosCm: 400 });
  assert.deepEqual(muros.r.errores, []);
  assert.match(muros.r.descripcion, /pendiente 15% \(muros 320\/260 a 400\)/);
  assert.match(muros.svg, /pendiente 15 % \(muros 320 y 260, a 400\)/);
  assert.match(muros.svg, /largo 21</);
  // Las otras dos maneras dan la misma pieza y el mismo código.
  const porc = con({ pendienteModo: 'porcentaje', pendientePorc: 15, muroAltoCm: 999 });
  const metro = con({ pendienteModo: 'porMetro', subePorMetroCm: 15 });
  for (const x of [porc, metro]) {
    assert.deepEqual(x.r.errores, []);
    assert.match(x.svg, /largo 21</);
    assert.equal(x.r.codigo.codigo, muros.r.codigo.codigo);
    assert.doesNotMatch(x.r.descripcion, /muros/, 'lo cargado en otra manera no se mezcla');
  }
  // Sin la distancia no se puede sacar, y no se inventa.
  const sin = con({ muroAltoCm: 320, muroBajoCm: 260 });
  assert.deepEqual(sin.r.problemas.filter((p) => p.nivel === 'error').map((p) => p.campo), ['distanciaMurosCm']);
  assert.match(sin.svg, /pendiente \? %/);
  assert.equal(con({ muroAltoCm: 260, muroBajoCm: 320, distanciaMurosCm: 400 }).r.puedeEmitirse, false, 'muros al revés');
  assert.match(con({ muroAltoCm: 3.2, muroBajoCm: 2.6, distanciaMurosCm: 4 }).r.avisos.join(), /metros/);
  // Una base cargada antes de poder elegir sigue valiendo en porcentaje.
  const vieja = con({ pendientePorc: 30 });
  delete vieja.base.parametros.pendienteModo;
  assert.deepEqual(calcularRenglon(vieja.base, datos).errores, []);
});
