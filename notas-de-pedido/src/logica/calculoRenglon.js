// =============================================================
// calculoRenglon.js
// Junta todos los cálculos de un renglón en una sola función:
// desarrollo → banda → código → descripción → errores y avisos.
// Es lo que usa el "panel de resultados" que se actualiza en vivo.
// =============================================================

import { validarTaller } from './taller.js';
import { leerNumero, formatearCorto } from './numeros.js';
import { calcularDesarrollo } from './desarrollo.js';
import { calcularBanda, AVISO_REQUIERE_SOLDAR } from './banda.js';
import { buscarCodigo, codigoProvisorio, limpiarCodigoManual } from './codigos.js';
import { calcularDesarrolloEspecial, validarParametros, conPendienteResuelta, validarPendienteDeBase } from './piezasEspeciales.js';
import { validarTramos, validarLargo, validarMaterialYCantidad } from './validaciones.js';
import { armarDescripcion } from './descripcion.js';
import { buscarPlantilla } from './renglones.js';
import { armarCodigoGenerico } from './codigoGenerico.js';
import { validarAccesorios, normalizarBoqueta, nombreDeBoqueta, perfilDeTapa, TIPOS_BOQUETA, tipoDeTapa } from './accesoriosCanaleta.js';
import { validarCroquis } from './tablero.js';
import { validarCortes } from './cortes.js';
import { tramosDeChapa, validarEmpalme, textoEmpalme } from './empalme.js';
import { tienePendiente, calcularPendiente, validarPendiente } from './pendiente.js';

export const AVISO_CODIGO_GENERICO = 'Código genérico: no está en la tabla de facturación, confirmarlo con administración';
export const AVISO_CODIGO_PENDIENTE = 'Código pendiente: lo completa administración';

/**
 * Código cargado a mano en el catálogo: "codigo" en la plantilla o en el modelo elegido
 * (opción del parámetro "variante"). Así administración completa los códigos sin programar.
 */
export function codigoCargadoEnCatalogo(plantilla, parametros) {
  if (!plantilla) return null;
  const variantes = (plantilla.parametros || []).find((d) => d.id === 'variante' && d.tipo === 'opciones');
  const elegida = variantes?.opciones.find((o) => String(o.valor) === String(parametros?.variante));
  return elegida?.codigo || plantilla.codigo || null;
}

/**
 * @param {object} renglon
 * @param {{config: object, materiales: object, codigos: Array, catalogo?: object}} datos
 * @returns {{
 *   desarrolloCm: number|null, desarrolloEsManual: boolean, formulaDesarrollo: string, porUnidad: boolean,
 *   banda: object, codigo: {encontrado: boolean, codigo: string|null, aviso: string|null},
 *   descripcion: string, errores: string[], avisos: string[], puedeEmitirse: boolean,
 *   problemasTramos: Array, pendiente: object|null  (ver pendiente.js → calcularPendiente)
 * }}
 */
export function calcularRenglon(renglonCargado, datos) {
  // La base con pendiente se calcula siempre con el porcentaje, venga como venga el dato del cliente.
  const conBase = renglonCargado.generador3d === 'baseConPendiente';
  const renglon = conBase ? { ...renglonCargado, parametros: conPendienteResuelta(renglonCargado.parametros) } : renglonCargado;
  const { config, materiales, codigos, catalogo } = datos;
  const errores = [];
  const avisos = [];
  // Los mismos problemas con el campo donde están (para mostrarlos al lado del dato y no en una lista aparte).
  const problemas = [];
  const agregar = (lista) => {
    for (const p of lista) {
      (p.nivel === 'error' ? errores : avisos).push(p.mensaje);
      problemas.push({ nivel: p.nivel, mensaje: p.mensaje, campo: p.campo ?? (Number.isInteger(p.indice) ? `tramo${p.indice}` : null) });
    }
  };

  // ---- 1) Desarrollo ----
  let desarrolloCm = null;
  let porUnidad = false;
  let formulaDesarrollo = 'suma de las medidas de los tramos';
  let desarrolloEsManual = false;
  let problemasTramos = [];

  let pendiente = null;
  if (renglon.tipoPieza === 'plegada') {
    problemasTramos = validarTramos(renglon.perfil?.tramos, config);
    desarrolloCm = calcularDesarrollo(renglon.perfil?.tramos);
    if (tienePendiente(renglon)) {
      // Con pendiente: se cotiza por el MAYOR de los dos desarrollos (SUPUESTO, ver PENDIENTES.md).
      problemasTramos = problemasTramos.concat(validarPendiente(renglon, config));
      pendiente = calcularPendiente(renglon, config);
      desarrolloCm = pendiente.desarrolloCm;
      formulaDesarrollo = 'el mayor de los dos perfiles (inicio y final)';
    }
    agregar(problemasTramos);
  } else {
    const calculo = calcularDesarrolloEspecial(renglon.calculoDesarrollo, renglon.parametros, config);
    desarrolloCm = calculo.desarrolloCm;
    porUnidad = calculo.porUnidad;
    formulaDesarrollo = calculo.formula;

    const plantilla = catalogo ? buscarPlantilla(catalogo, renglon.plantillaId) : null;
    if (plantilla) {
      agregar(validarParametros(plantilla, renglon.parametros));
      if (conBase) agregar(validarPendienteDeBase(renglon.parametros));
    }

    // Tapa suelta: necesita el perfil de la canaleta para poder fabricarse.
    if (renglon.usaPerfil) {
      if (!renglon.perfil?.tramos?.length) {
        errores.push('La tapa necesita el perfil de la canaleta: copialo de una canaleta o cargalo en la tabla');
      } else {
        problemasTramos = validarTramos(renglon.perfil.tramos, config);
        agregar(problemasTramos);
      }
    }

    // El vendedor puede corregir el desarrollo a mano (queda registrado).
    const manual = leerNumero(renglon.desarrolloManualCm);
    if (!porUnidad && manual > 0) {
      desarrolloCm = manual;
      desarrolloEsManual = true;
      avisos.push(`Desarrollo corregido a mano: ${formatearCorto(manual)} cm (fórmula: ${formulaDesarrollo})`);
    }
  }

  // ---- 2) Largo ----
  const problemasLargo = renglon.usaLargo !== false ? validarLargo(renglon.largoCm, config) : [];
  agregar(problemasLargo);
  // Empalme: en qué tramos de chapa se arma la pieza (si es más larga que la chapa, o si se pidió).
  // Con un largo imposible (99999 m) no se calcula: serían miles de tramos.
  const largoValido = !problemasLargo.some((p) => p.nivel === 'error');
  const tramosChapa = renglon.usaLargo !== false && renglon.tipoPieza === 'plegada' && largoValido ? tramosDeChapa(renglon, config) : [];
  const empalme = tramosChapa.length > 1 ? { tramosCm: tramosChapa, texto: textoEmpalme(tramosChapa) } : null;
  if (empalme) agregar(validarEmpalme(renglon, config));

  // ---- 2b) Tapas y boquetas puestas en la canaleta ----
  if (renglon.accesorios) {
    agregar(validarAccesorios(renglon.accesorios, renglon.largoCm, config, renglon));
  }

  // ---- 2c) Cortes en las caras ----
  if (renglon.cortes?.length) {
    agregar(validarCortes(renglon, config));
  }

  // ---- 2d) Dibujo del trabajo: todas sus medidas completas ----
  agregar(validarCroquis(renglon.croquis));
  agregar(validarTaller(renglon.taller, config));

  // ---- 3) Material, calibre, color, cantidad ----
  agregar(validarMaterialYCantidad(renglon, materiales, config));

  // ---- 4) Banda ----
  const banda = porUnidad
    ? { numero: null, nombre: 'por unidad', requiereSoldar: false, aviso: null }
    : calcularBanda(desarrolloCm, config);
  if (banda.requiereSoldar) {
    avisos.push(AVISO_REQUIERE_SOLDAR);
  }

  // ---- 5) Código (se BUSCA en la tabla, no se arma) ----
  const material = materiales.materiales.find((m) => m.id === renglon.materialId);
  const calibre = materiales.calibres.find((c) => c.id === renglon.calibreId);
  // El vendedor lo puede cambiar antes de emitir (pedido del área comercial, 29/12/2026): lo escrito manda.
  const codigoManual = limpiarCodigoManual(renglon.codigoManual);
  let codigo = { encontrado: false, codigo: null, aviso: null, generico: false };
  const plantillaDelRenglon = catalogo ? buscarPlantilla(catalogo, renglon.plantillaId) : null;
  const codigoDelCatalogo = codigoCargadoEnCatalogo(plantillaDelRenglon, renglon.parametros);
  if (codigoDelCatalogo) {
    // Artículos de catálogo: el código se carga una vez en datos/catalogo.json (en la plantilla o en cada modelo).
    codigo = { encontrado: true, codigo: codigoDelCatalogo, aviso: null, generico: false };
  } else if (renglon.sinMaterial && renglon.codigoPendiente && !renglon.codigoGenerico) {
    // Producto sin código de facturación todavía: no se inventa ni se toma el de otro producto.
    if (!codigoManual) avisos.push(AVISO_CODIGO_PENDIENTE);
  } else if (material && calibre) {
    const criterio = {
      elemento: renglon.elemento,
      material: material.codigo,
      espesor: calibre.codigoEspesor,
      terminacion: renglon.terminacion,
      banda: banda.numero ?? 'UN',
    };
    if (renglon.codigoGenerico) {
      // Productos sin código en facturación: si la tabla tiene una fila para ESE elemento, manda la tabla;
      // si no, se arma el código genérico (siglas + medidas + letra de color/material).
      codigo = { ...buscarCodigo(codigos, { ...criterio, soloElementoExacto: true }), generico: false };
      if (!codigo.encontrado) {
        const generico = armarCodigoGenerico(renglon.codigoGenerico, renglon, materiales);
        if (generico) {
          codigo = { encontrado: true, codigo: generico, aviso: AVISO_CODIGO_GENERICO, generico: true };
          if (!codigoManual) avisos.push(AVISO_CODIGO_GENERICO);
        }
      }
    } else {
      codigo = { ...buscarCodigo(codigos, criterio), generico: false };
    }
    // Por ahora, lo que no está en la tabla se completa solo con un código provisorio.
    const bandaDelCodigo = banda.numero ?? (porUnidad ? 'UN' : (desarrolloCm > 0 ? `D${desarrolloCm}` : null));
    if (!codigo.encontrado && config.codigosProvisorios && !renglon.codigoPendiente && bandaDelCodigo !== null) {
      codigo = { encontrado: true, codigo: codigoProvisorio(renglon.elemento, material.codigo, calibre.codigoEspesor, renglon.terminacion, bandaDelCodigo), aviso: AVISO_CODIGO_GENERICO, generico: true };
      if (!codigoManual) avisos.push(AVISO_CODIGO_GENERICO);
    }
    if (!codigo.encontrado && !codigoManual) {
      if (renglon.codigoPendiente) {
        avisos.push(AVISO_CODIGO_PENDIENTE);
      } else if (!config.codigosProvisorios || !errores.length) {
        // (Con códigos provisorios solo puede faltar porque falta una medida, y eso ya está avisado.)
        errores.push(codigo.aviso || 'Código no encontrado: avisar a administración');
      }
    }
  }

  const codigoAutomatico = codigo.encontrado ? codigo.codigo : null;
  if (codigoManual && codigoManual !== codigoAutomatico) codigo = { encontrado: true, codigo: codigoManual, aviso: null, generico: false, manual: true };

  // ---- 5b) Códigos extra: tapas y boquetas puestas en la canaleta ----
  // Pedido de la empresa: se factura la canaleta con su código y, además, cada tapa
  // (con el código de la tapa suelta) y cada boqueta (con el de la boqueta suelta),
  // aunque ya vayan soldadas o engrampadas.
  const codigosAdicionales = (renglon.accesorios ? codigosDeAccesorios(renglon, datos) : []).map((extra) => {
    const escrito = limpiarCodigoManual(renglon.codigosExtraManual?.[extra.codigo]);
    return { ...extra, automatico: extra.codigo, codigo: escrito || extra.codigo };
  });

  // ---- 6) Descripción ----
  const descripcion = armarDescripcion(renglon, materiales, { desarrolloCm, porUnidad, pendiente, empalme });

  for (const [nivel, lista] of [['error', errores], ['aviso', avisos]]) {
    for (const mensaje of lista) {
      if (!problemas.some((p) => p.mensaje === mensaje)) problemas.push({ nivel, mensaje, campo: /[Cc]ódigo/.test(mensaje) ? 'codigo' : null });
    }
  }

  return {
    desarrolloCm,
    desarrolloEsManual,
    formulaDesarrollo,
    porUnidad,
    banda,
    codigo,
    codigoAutomatico,
    codigosAdicionales,
    descripcion,
    errores,
    avisos,
    problemas,
    puedeEmitirse: errores.length === 0,
    problemasTramos,
    pendiente,
    empalme,
  };
}

/** Definición del código genérico de un producto suelto (tapa suelta, boqueta suelta). */
function definicionDe(catalogo, plantillaId, porDefecto) {
  const plantilla = catalogo ? buscarPlantilla(catalogo, plantillaId) : null;
  return plantilla?.codigoGenerico || porDefecto;
}

/**
 * Códigos extra de una canaleta con tapas y boquetas.
 * @returns {Array<{codigo: string, descripcion: string, cantidad: number}>}
 */
export function codigosDeAccesorios(renglon, datos) {
  const { materiales, catalogo } = datos;
  const acc = renglon.accesorios;
  const cantidadCanaletas = Math.max(1, Math.round(leerNumero(renglon.cantidad) || 1));
  const lista = [];
  const sumar = (codigo, descripcion, cantidad) => {
    if (!codigo) return;
    const existente = lista.find((x) => x.codigo === codigo);
    if (existente) existente.cantidad += cantidad;
    else lista.push({ codigo, descripcion, cantidad });
  };

  const defTapa = definicionDe(catalogo, 'tapa_suelta', { siglas: 'TS', medidas: ['desarrolloPerfil'] });
  // Cada tapa lleva su perfil: el de la canaleta en esa punta (con pendiente la derecha es otro)
  // o el suyo si es a medida. Si las dos dan el mismo código, van juntas en una línea.
  const tapas = ['izquierda', 'derecha']
    .map((lado) => ({ lado, abreviado: lado === 'izquierda' ? 'izq.' : 'der.', tipo: tipoDeTapa(acc, lado) }))
    .filter((t) => t.tipo !== 'ninguna')
    .map((t) => ({ ...t, codigo: armarCodigoGenerico(defTapa, { ...renglon, perfil: perfilDeTapa(renglon, t.lado, datos.config), parametros: {} }, materiales) }));
  for (const codigo of [...new Set(tapas.map((t) => t.codigo))]) {
    const iguales = tapas.filter((t) => t.codigo === codigo);
    const detalle = iguales.map((t) => `${t.abreviado} ${t.tipo}`).join(', ');
    sumar(codigo, iguales.length > 1 ? `2 tapas (${detalle})` : `tapa ${detalle}`, iguales.length * cantidadCanaletas);
  }

  // Cada boqueta factura con el código del mismo producto suelto (boqueta, tronera, colector…).
  const defBoqueta = definicionDe(catalogo, 'boqueta_suelta', {
    siglasPorForma: { redonda: 'BQ', cuadrada: 'BQC', rectangular: 'BQR' },
    medidasPorForma: { redonda: ['diametroCm'], cuadrada: ['ladoACm'], rectangular: ['ladoACm', 'ladoBCm'] },
  });
  for (const original of acc.boquetas || []) {
    const boqueta = normalizarBoqueta(original, datos.config);
    const tipo = TIPOS_BOQUETA.find((t) => t.valor === boqueta.tipo) || TIPOS_BOQUETA[0];
    const definicion = tipo.valor === 'boqueta' ? defBoqueta : definicionDe(catalogo, tipo.plantillaId, null);
    // Los artículos de reventa (colectores) no llevan letra de color ni material en el código.
    const sinMaterial = Boolean(catalogo && buscarPlantilla(catalogo, tipo.plantillaId)?.sinMaterial);
    const codigo = definicion ? armarCodigoGenerico(definicion, { ...renglon, sinMaterial, parametros: { ...boqueta } }, materiales) : null;
    sumar(codigo, nombreDeBoqueta(boqueta), cantidadCanaletas);
  }
  return lista;
}
