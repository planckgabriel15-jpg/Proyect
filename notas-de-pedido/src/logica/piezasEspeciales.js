// =============================================================
// piezasEspeciales.js
// Desarrollo de las piezas que NO se arman por tramos (boquetas, caños,
// codos, sombreros, embudos, reducciones, tapas, canaleta media caña).
// Todas las fórmulas son SUPUESTO (sección 7.2): el vendedor puede corregir
// el desarrollo a mano y queda registrado que fue manual.
// =============================================================

import { leerNumero, redondear, formatearCorto } from './numeros.js';

/**
 * Tipos de cálculo que puede tener una plantilla especial (campo "calculoDesarrollo"):
 *   perimetroRedondo      → π·Ø + solape de engrafe
 *   perimetroRectangular  → 2·(a + b) + solape de engrafe
 *   perimetroSegunForma   → según el parámetro "forma": redonda (π·Ø), cuadrada (4·a) o rectangular (2·(a+b)), + solape
 *   mediaCana             → π·Ø/2 + dobladillo + pestaña trasera
 *   unidad                → se cotiza por unidad (sin desarrollo)
 *   manual                → el desarrollo lo escribe el vendedor (trabajo especial con croquis)
 */
export const TIPOS_DE_CALCULO = ['perimetroRedondo', 'perimetroRectangular', 'perimetroSegunForma', 'mediaCana', 'unidad', 'manual'];

/**
 * @param {string} tipoCalculo
 * @param {object} parametros  valores cargados por el vendedor (ej. {diametroCm: 10})
 * @param {object} config      datos/config.json
 * @returns {{desarrolloCm: number|null, porUnidad: boolean, formula: string}}
 */
export function calcularDesarrolloEspecial(tipoCalculo, parametros, config) {
  const solapeCm = config.solapeEngrafeCm;
  const p = (nombre) => leerNumero(parametros?.[nombre]);

  switch (tipoCalculo) {
    case 'perimetroRedondo': {
      const diametroCm = p('diametroCm');
      if (!(diametroCm > 0)) return sinDato('π·Ø + solape');
      return { desarrolloCm: redondear(Math.PI * diametroCm + solapeCm, 1), porUnidad: false, formula: `π × ${diametroCm} + ${solapeCm} (solape)` };
    }
    case 'perimetroRectangular': {
      const a = p('ladoACm');
      const b = p('ladoBCm');
      if (!(a > 0) || !(b > 0)) return sinDato('2·(a+b) + solape');
      return { desarrolloCm: redondear(2 * (a + b) + solapeCm, 1), porUnidad: false, formula: `2 × (${a} + ${b}) + ${solapeCm} (solape)` };
    }
    case 'perimetroSegunForma': {
      const forma = parametros?.forma;
      if (forma === 'redonda' || forma === 'circular') return calcularDesarrolloEspecial('perimetroRedondo', parametros, config);
      if (forma === 'cuadrada') {
        const a = p('ladoACm');
        if (!(a > 0)) return sinDato('4·a + solape');
        return { desarrolloCm: redondear(4 * a + solapeCm, 1), porUnidad: false, formula: `4 × ${a} + ${solapeCm} (solape)` };
      }
      return calcularDesarrolloEspecial('perimetroRectangular', parametros, config);
    }
    case 'mediaCana': {
      const diametroCm = p('diametroCm');
      const dobladilloCm = p('dobladilloCm') || 0;
      const pestanaCm = p('pestanaCm') || 0;
      if (!(diametroCm > 0)) return sinDato('π·Ø/2 + dobladillo + pestaña');
      return {
        desarrolloCm: redondear((Math.PI * diametroCm) / 2 + dobladilloCm + pestanaCm, 1),
        porUnidad: false,
        formula: `π × ${diametroCm} / 2 + ${dobladilloCm} + ${pestanaCm}`,
      };
    }
    case 'unidad':
      return { desarrolloCm: null, porUnidad: true, formula: 'se cotiza por unidad' };
    case 'manual': {
      // Trabajo especial: el desarrollo lo calcula el vendedor (como hoy en el talonario: "D47").
      const desarrolloCm = p('desarrolloCm');
      if (!(desarrolloCm > 0)) return sinDato('desarrollo escrito por el vendedor');
      return { desarrolloCm: redondear(desarrolloCm, 1), porUnidad: false, formula: 'escrito por el vendedor' };
    }
    default:
      throw new Error(`Tipo de cálculo desconocido: ${tipoCalculo}`);
  }
}

function sinDato(formula) {
  return { desarrolloCm: null, porUnidad: false, formula };
}

/**
 * Revisa los parámetros de una pieza especial contra su plantilla.
 * Cada parámetro numérico tiene que ser un número mayor o igual al mínimo (y, si la plantilla
 * tiene "maximo", no pasarlo); los de texto no pueden quedar vacíos salvo que sean opcionales;
 * los de varias opciones ("multiple") necesitan al menos una.
 * @returns {Array<{nivel:'error'|'aviso', campo:string, mensaje:string}>}  campo = id del parámetro
 */
export function validarParametros(plantilla, parametros) {
  const problemas = [];
  for (const definicion of parametrosVisibles(plantilla, parametros)) {
    const valor = parametros?.[definicion.id];
    // Medida opcional (las agregadas después, con proporción por defecto): vacía no es error.
    if (definicion.opcional && (valor === undefined || valor === null || valor === '')) continue;
    if (definicion.tipo === 'numero' || definicion.tipo === 'diametro') {
      const numero = leerNumero(valor);
      const minimo = definicion.minimo ?? 0;
      if (!Number.isFinite(numero)) {
        problemas.push({ nivel: 'error', campo: definicion.id, mensaje: `Falta "${definicion.etiqueta}"` });
      } else if (numero < minimo || (minimo === 0 && numero <= 0)) {
        problemas.push({ nivel: 'error', campo: definicion.id, mensaje: `"${definicion.etiqueta}" tiene que ser mayor a ${minimo}` });
      } else if (Number.isFinite(definicion.maximo) && numero > definicion.maximo) {
        // Límite publicado por quien lo fabrica: más que eso no se puede hacer.
        problemas.push({ nivel: 'error', campo: definicion.id, mensaje: `"${definicion.etiqueta}" no puede pasar de ${formatearCorto(definicion.maximo)}${definicion.unidad ? ` ${definicion.unidad}` : ''}` });
      } else if (Number.isFinite(definicion.avisoDesde) && numero > definicion.avisoDesde) {
        problemas.push({ nivel: 'aviso', campo: definicion.id, mensaje: definicion.avisoTexto || `"${definicion.etiqueta}" mayor a ${formatearCorto(definicion.avisoDesde)}: confirmar antes de prometerlo` });
      }
    } else if (definicion.tipo === 'opciones') {
      const valores = (definicion.opciones || []).map((o) => String(o.valor));
      if (!valores.includes(String(valor))) {
        problemas.push({ nivel: 'error', campo: definicion.id, mensaje: `Elegí "${definicion.etiqueta}"` });
      }
    } else if (definicion.tipo === 'texto') {
      if (!String(valor ?? '').trim()) {
        problemas.push({ nivel: 'error', campo: definicion.id, mensaje: `Falta "${definicion.etiqueta}"` });
      }
    } else if (definicion.tipo === 'multiple') {
      const elegidos = Array.isArray(valor) ? valor : [];
      if (!elegidos.length) {
        problemas.push({ nivel: 'error', campo: definicion.id, mensaje: `Elegí al menos una opción en "${definicion.etiqueta}"` });
      }
      // Cada proceso puede tener su límite de espesor (lo publicado por la planta).
      const espesor = leerNumero(parametros?.espesorMm);
      for (const opcion of (definicion.opciones || []).filter((o) => elegidos.includes(o.valor))) {
        if (Number.isFinite(opcion.espesorMaxMm) && espesor > opcion.espesorMaxMm) {
          problemas.push({ nivel: 'error', campo: 'espesorMm', mensaje: `${opcion.etiqueta}: hasta ${formatearCorto(opcion.espesorMaxMm)} mm de espesor (cargaste ${formatearCorto(espesor)})` });
        } else if (Number.isFinite(opcion.espesorAvisoMm) && espesor > opcion.espesorAvisoMm) {
          problemas.push({ nivel: 'aviso', campo: 'espesorMm', mensaje: `${opcion.etiqueta}: más de ${formatearCorto(opcion.espesorAvisoMm)} mm hay que confirmarlo con la planta` });
        }
      }
    }
  }
  return problemas;
}

/**
 * Parámetros que corresponden a la forma elegida (por ejemplo, una boqueta
 * redonda pide diámetro y una rectangular pide lado a y lado b).
 */
export function parametrosVisibles(plantilla, parametros) {
  const elegido = (id) => parametros?.[id] ?? (plantilla.parametros || []).find((d) => d.id === id)?.siFalta;
  return (plantilla.parametros || []).filter((d) => (!d.soloSiForma || d.soloSiForma.includes(parametros?.forma))
    && (!d.soloSi || d.soloSi.valores.includes(elegido(d.soloSi.parametro))));
}

// ---------- pendiente del techo (base especial con pendiente) ----------
// El cliente la trae de tres maneras (área comercial, 29/12/2026): la altura del muro más alto y la del
// más bajo, el porcentaje, o cuánto sube por metro horizontal. La pieza usa siempre el porcentaje.

/** Datos que usa cada manera de dar la pendiente. */
const DATOS_DE_PENDIENTE = { muros: ['muroAltoCm', 'muroBajoCm', 'distanciaMurosCm'], porcentaje: [], porMetro: ['subePorMetroCm'] };

/**
 * Parámetros de la base con `pendientePorc` calculado según cómo la trajo el cliente (null si falta algo)
 * y sin los datos de las otras maneras. No modifica lo cargado.
 *   muros: (alto − bajo) ÷ distancia horizontal × 100    por metro: cm que sube en 100 cm = porcentaje
 */
export function conPendienteResuelta(parametros = {}) {
  const pendienteModo = parametros.pendienteModo ?? 'porcentaje'; // las cargadas antes de poder elegir
  const p = { ...parametros, pendienteModo };
  for (const [modo, ids] of Object.entries(DATOS_DE_PENDIENTE)) if (modo !== pendienteModo) ids.forEach((id) => delete p[id]);
  if (pendienteModo === 'muros') {
    const [alto, bajo, distancia] = DATOS_DE_PENDIENTE.muros.map((id) => leerNumero(p[id]));
    p.pendientePorc = bajo > 0 && distancia > 0 && alto > bajo ? redondear(((alto - bajo) / distancia) * 100, 1) : null;
  } else if (pendienteModo === 'porMetro') {
    const sube = leerNumero(p.subePorMetroCm);
    p.pendientePorc = sube > 0 ? redondear(sube, 1) : null;
  }
  return p;
}

/** Lo que se revisa además de que estén los datos. */
export function validarPendienteDeBase(parametros) {
  if (parametros.pendienteModo !== 'muros') return [];
  const [alto, bajo] = [leerNumero(parametros.muroAltoCm), leerNumero(parametros.muroBajoCm)];
  if (!(alto > 0 && bajo > 0)) return [];
  if (alto <= bajo) return [{ nivel: 'error', campo: 'muroAltoCm', mensaje: 'El muro más alto tiene que medir más que el más bajo (si son iguales no hay pendiente: va la base estándar)' }];
  if (alto < 20) return [{ nivel: 'aviso', campo: 'muroAltoCm', mensaje: `¿${formatearCorto(alto)} son metros? Las alturas van en cm (3,20 m = 320)` }];
  return [];
}
