// =============================================================
// laser.js
// Plegados con CORTE LÁSER (pedido del área comercial, 09/12/2026):
//
//   "Todo lo que es plegado pero con algún trabajo que pasa por láser tiene una demora de 5 días,
//    porque hay que generar una orden de producción para láser; ellos hacen el trabajo y después
//    lo envían al local de retiro si ya está terminado, o a producción si hay que hacerle algún
//    trabajo extra."
//
// De acá salen:
//   - qué renglones pasan por láser;
//   - a dónde va la pieza después del láser (local de retiro o producción);
//   - la fecha mínima de entrega de la nota (emisión + 5 días hábiles, + producción si vuelve);
//   - la ORDEN DE PRODUCCIÓN PARA LÁSER (qué cortar, cuántas, para cuándo y a dónde mandarlo).
// Confirmado por el área comercial: 5 días HÁBILES y el láser lo hace G-TEC.
// Los números están en datos/config.json → laser.
// =============================================================

import { leerNumero } from './numeros.js';
import { sumarDiasHabiles, diaDe } from './dias.js';
import { buscarPlanta, empresaDeNota } from './empresas.js';

/** ¿El renglón pasa por láser? Un plegado (o una tapa con perfil) con algún tramo con corte láser. */
export function pasaPorLaser(renglon) {
  if (renglon.tipoPieza !== 'plegada' && !renglon.usaPerfil) return false;
  return (renglon.perfil?.tramos || []).some((t) => t.corteLaser);
}

/**
 * ¿Le falta algún trabajo después del láser? (lo que el láser no hace: tapas o boquetas soldadas,
 * agujeros, uniones de un empalme). CONFIRMADO (09/12/2026): el láser corta y también pliega.
 * @returns {string[]} los trabajos que faltan (vacío = sale terminado del láser)
 */
export function trabajosDespuesDelLaser(renglon) {
  const faltan = [];
  const acc = renglon.accesorios;
  if (acc && ((acc.tapaIzquierda && acc.tapaIzquierda !== 'ninguna') || (acc.tapaDerecha && acc.tapaDerecha !== 'ninguna'))) faltan.push('tapas');
  if (acc?.boquetas?.length) faltan.push('boquetas');
  if (renglon.cortes?.length) faltan.push('cortes');
  const largo = leerNumero(renglon.largoCm);
  const empalmado = renglon.empalme?.modo === 'manual' || renglon.empalme?.modo === 'iguales';
  if (empalmado || largo > 244) faltan.push('uniones del empalme');
  return faltan;
}

/**
 * A dónde va la pieza cuando sale del láser. Manda lo que eligió el vendedor (renglon.despuesDelLaser:
 * 'local' | 'produccion'); si no eligió, a producción si le falta algún trabajo y si no al local.
 * @returns {{tipo: 'local'|'produccion', nombre: string, motivo: string, automatico: boolean}}
 */
export function destinoDespuesDelLaser(renglon, nota, datos) {
  const faltan = trabajosDespuesDelLaser(renglon);
  const elegido = renglon.despuesDelLaser === 'local' || renglon.despuesDelLaser === 'produccion' ? renglon.despuesDelLaser : null;
  const tipo = elegido || (faltan.length ? 'produccion' : 'local');
  if (tipo === 'produccion') {
    const planta = buscarPlanta(datos, empresaDeNota(nota, datos)?.plantaPorDefecto);
    return { tipo, nombre: `Producción (${planta?.nombreCorto || planta?.nombre || 'taller'})`, motivo: elegido ? 'elegido por el vendedor' : `le falta: ${faltan.join(', ')}`, automatico: !elegido };
  }
  const sucursal = (datos.sucursales || []).find((s) => s.id === nota.sucursalId);
  return { tipo, nombre: `Local de retiro: ${sucursal?.nombre || nota.sucursalId || '—'}`, motivo: elegido ? 'elegido por el vendedor' : 'sale terminado del láser', automatico: !elegido };
}

const diasHabilesDe = (datos) => datos.produccion?.diasHabiles || [1, 2, 3, 4, 5];
const diaDeEmision = (nota) => diaDe(nota.fechaEmision || nota.fechaCreacion || new Date());

/** Día en que el láser tiene listo el trabajo (emisión + demora, en días hábiles). */
export function fechaListoDelLaser(nota, datos) {
  return sumarDiasHabiles(diaDeEmision(nota), datos.config?.laser?.demoraDiasHabiles ?? 5, diasHabilesDe(datos));
}

/**
 * Fecha mínima de entrega por el láser: el día que el láser lo tiene listo; si alguna pieza vuelve a
 * producción, además los días de producción. null si la nota no tiene nada que pase por láser.
 */
export function fechaMinimaPorLaser(nota, datos) {
  const conLaser = (nota.renglones || []).filter(pasaPorLaser);
  if (!conLaser.length) return null;
  const listo = fechaListoDelLaser(nota, datos);
  const vuelve = conLaser.some((r) => destinoDespuesDelLaser(r, nota, datos).tipo === 'produccion');
  return vuelve ? sumarDiasHabiles(listo, datos.config?.laser?.diasDeProduccionDespues ?? 2, diasHabilesDe(datos)) : listo;
}

/**
 * La ORDEN DE PRODUCCIÓN PARA LÁSER de una nota (null si no lleva láser).
 * @returns {null | {fechaPedido, fechaListo, planta, renglones: Array<{renglonId, numero, piezas, cortes, destino}>}}
 */
export function ordenDeLaser(nota, datos) {
  const renglones = (nota.renglones || []).map((r, i) => ({ r, i })).filter(({ r }) => pasaPorLaser(r));
  if (!renglones.length) return null;
  const planta = buscarPlanta(datos, datos.config?.laser?.plantaId);
  return {
    fechaPedido: diaDeEmision(nota),
    fechaListo: fechaListoDelLaser(nota, datos),
    planta: planta?.nombre || 'Láser',
    renglones: renglones.map(({ r, i }) => ({
      renglonId: r.id,
      numero: i + 1,
      piezas: leerNumero(r.cantidad) || 0,
      cortes: r.perfil.tramos.map((t, n) => (t.corteLaser ? { tramo: n + 1, tipo: t.corteLaser.tipo, alturaOndaCm: t.corteLaser.alturaOndaCm, separacionVallesCm: t.corteLaser.separacionVallesCm } : null)).filter(Boolean),
      destino: destinoDespuesDelLaser(r, nota, datos),
    })),
  };
}
