// =============================================================
// importarStock.js
// Trae al stock una planilla (CSV) con los cortes láser: la del relevamiento del depósito o la que
// sale de la pantalla Stock. No exige un formato: reconoce las columnas por el título y, si no
// acierta, se eligen a mano. Nada se importa sin mostrarlo antes.
// =============================================================

import { leerNumero } from './numeros.js';
import { dividir } from './exportar.js';
import { registrarMovimiento } from './stock.js';

/** Campos que se pueden traer y cómo suele llamarse su columna. */
export const CAMPOS = [
  { id: 'nombre', texto: 'Pieza', patron: /descrip|pieza|articulo|producto|nombre|detalle|item/ },
  { id: 'codigo', texto: 'Código', patron: /^(cod|sku|id\b)/ },
  { id: 'familia', texto: 'Familia', patron: /famil|rubro|grupo|tipo/ },
  { id: 'clase', texto: 'Clase ABC', patron: /clase|abc/ },
  { id: 'stock', texto: 'Stock (piezas)', patron: /stock|exist|cantidad|unidades|cant\b/ },
  { id: 'demanda', texto: 'Demanda', patron: /demanda|consumo|rotacion|venta|salida/ },
  { id: 'ubicacion', texto: 'Ubicación', patron: /ubic|modulo|estante|lugar/ },
];
/** La demanda de la planilla, en semanas. */
export const PERIODOS = { dia: 1 / 5, semana: 1, mes: 52 / 12, anio: 52 };

export const normalizar = (texto) => String(texto ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[_\s]+/g, ' ').trim();

/** @returns {{encabezados: string[], filas: string[][], mapa: object, periodo: string|null}} mapa = {campo: número de columna} */
export function leerPlanilla(texto) {
  const lineas = String(texto).replace(/^\ufeff/, '').split(/\r?\n/).filter((l) => l.trim());
  if (lineas.length < 2) throw new Error('La planilla está vacía o tiene solo el título');
  const separador = [';', '\t', ','].sort((a, b) => lineas[0].split(b).length - lineas[0].split(a).length)[0];
  const encabezados = dividir(lineas[0], separador).map((t) => t.trim());
  const filas = lineas.slice(1).map((l) => dividir(l, separador).map((t) => t.trim()));
  const mapa = {};
  for (const campo of CAMPOS) {
    const i = encabezados.findIndex((t, n) => campo.patron.test(normalizar(t)) && !Object.values(mapa).includes(n));
    if (i >= 0) mapa[campo.id] = i;
  }
  const titulo = normalizar(encabezados[mapa.demanda] ?? '');
  const periodo = /dia/.test(titulo) ? 'dia' : /sem/.test(titulo) ? 'semana' : /mes|mensual/.test(titulo) ? 'mes' : /an(i|u)?o|anual/.test(titulo) ? 'anio' : null;
  return { encabezados, filas, mapa, periodo };
}

/**
 * Filas de la planilla → piezas para importar, emparejadas con las que ya hay (por código o por nombre).
 * @param {Array<{clave, nombre, codigo}>} existentes
 * @returns {{piezas: Array<{clave, nueva, nombre, codigo, familia, clase, ubicacion, stock, demandaSemanal}>, errores: string[]}}
 */
export function armarImportacion({ filas, mapa, periodo }, existentes, familias) {
  const piezas = [];
  const errores = [];
  const de = (fila, campo) => (mapa[campo] === undefined || mapa[campo] === null ? '' : (fila[mapa[campo]] ?? ''));
  if (mapa.nombre === undefined) return { piezas, errores: ['Falta decir qué columna tiene el nombre de la pieza'] };
  if (mapa.demanda !== undefined && !PERIODOS[periodo]) return { piezas, errores: ['Falta decir si la demanda es por día, por semana, por mes o por año'] };
  // "1.200" puede ser mil doscientos o 1,2: es miles si TODOS los números con punto de la columna tienen esa forma.
  const conMiles = (campo) => {
    const conPunto = filas.map((f) => de(f, campo)).filter((v) => v.includes('.'));
    return conPunto.length > 0 && conPunto.every((v) => /^[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/.test(v));
  };
  const miles = { stock: conMiles('stock'), demanda: conMiles('demanda') };
  filas.forEach((fila, i) => {
    const nombre = de(fila, 'nombre');
    if (!nombre || /^total/i.test(nombre)) return;
    const numero = (campo) => {
      const crudo = de(fila, campo);
      if (crudo === '') return null;
      const n = leerNumero(miles[campo] ? crudo.replaceAll('.', '') : crudo);
      if (Number.isFinite(n) && n >= 0) return n;
      errores.push(`Fila ${i + 2} (${nombre}): "${crudo}" no es un número`);
      return null;
    };
    const codigo = de(fila, 'codigo') || null;
    const igual = existentes.find((e) => (codigo && e.codigo && normalizar(e.codigo) === normalizar(codigo)) || normalizar(e.nombre) === normalizar(nombre));
    const clave = igual?.clave || `dep|${normalizar(codigo || nombre)}`;
    if (piezas.some((p) => p.clave === clave)) { errores.push(`Fila ${i + 2}: ${nombre} está repetida, se toma la primera`); return; }
    const textoFamilia = normalizar(de(fila, 'familia'));
    const familia = textoFamilia ? familias.find((f) => normalizar(f.nombre).includes(textoFamilia) || textoFamilia.includes(normalizar(f.id).replace(/s$/, ''))) : null;
    const clase = de(fila, 'clase').toUpperCase().trim().slice(-1);
    const demanda = numero('demanda');
    piezas.push({
      clave, nueva: !igual, nombre, codigo, ubicacion: de(fila, 'ubicacion'), stock: numero('stock'),
      familia: familia?.id || igual?.familia || null, clase: ['A', 'B', 'C'].includes(clase) ? clase : (familia?.clase || igual?.clase || 'C'),
      demandaSemanal: demanda === null ? null : demanda / PERIODOS[periodo],
    });
  });
  return { piezas, errores };
}

/** Aplica la importación: los datos de cada pieza y, si trae stock, un conteo. */
export function aplicarImportacion(estado, piezas, quien = null, archivo = '') {
  let e = estado;
  const articulos = { ...estado.articulos };
  for (const p of piezas) {
    const datos = { nombre: p.nombre, familia: p.familia, clase: p.clase };
    if (p.codigo) datos.codigo = p.codigo;
    if (p.ubicacion) datos.ubicacion = p.ubicacion;
    if (p.demandaSemanal !== null) datos.demandaSemanal = p.demandaSemanal;
    articulos[p.clave] = { ...articulos[p.clave], ...datos };
    if (p.stock !== null) e = registrarMovimiento(e, { item: `corte:${p.clave}`, tipo: 'conteo', cantidad: p.stock, detalle: `planilla ${archivo}`.trim(), quien });
  }
  return { ...e, articulos };
}
