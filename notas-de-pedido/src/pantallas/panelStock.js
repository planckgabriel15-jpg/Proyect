// =============================================================
// panelStock.js
// En la nota de pedido: qué saldría del depósito si se emitiera ahora. Dice qué recortes sirven,
// cuántas chapas enteras hacen falta y si alcanza lo que hay. Solo informa: no frena la venta.
// =============================================================

import { h } from './util.js';
import { formatearCorto } from '../logica/numeros.js';
import { consumoDeNota, existencias, nombreDeChapa } from '../logica/stock.js';

const plural = (cantidad, uno, varios) => `${formatearCorto(cantidad)} ${cantidad === 1 ? uno : varios}`;

/** Una línea por chapa o pieza; null si la nota no saca nada del depósito. */
export function panelDeStock(nota, datos, stock) {
  let consumo;
  try { consumo = consumoDeNota(nota, datos, stock); } catch { return null; } // renglones a medio cargar
  const { planes, cortes, aFabricar } = consumo;
  if (!planes.length && !cortes.length && !aFabricar.length) return null;
  const hay = existencias(stock);
  const alcanza = (item, hace) => {
    const tengo = hay.get(item);
    if (tengo === undefined) return h('span', { class: 'texto-chico' }, 'sin contar');
    return tengo >= hace ? h('span', { class: 'stock-alcanza' }, `hay ${formatearCorto(tengo)}`) : h('strong', { class: 'stock-falta' }, `hay ${formatearCorto(tengo)}, ${hace - tengo === 1 ? 'falta 1' : `faltan ${formatearCorto(hace - tengo)}`}`);
  };
  const conRecortes = planes.reduce((s, p) => s + p.recortesUsados.length, 0);
  const faltan = [...planes.map((p) => [`chapa:${p.clave}`, p.chapas]), ...cortes.map((c) => [`corte:${c.clave}`, c.cantidad])].filter(([item, hace]) => hace > 0 && hay.has(item) && hay.get(item) < hace).length;
  const resumen = [planes.length ? plural(planes.reduce((s, p) => s + p.chapas, 0), 'chapa entera', 'chapas enteras') : null, conRecortes ? plural(conRecortes, 'recorte', 'recortes') : null, cortes.length ? plural(cortes.reduce((s, c) => s + c.cantidad, 0), 'corte láser', 'cortes láser') : null, aFabricar.length ? plural(aFabricar.reduce((s, c) => s + c.cantidad, 0), 'tapa para fabricar', 'tapas para fabricar') : null, faltan ? 'no alcanza el stock' : null].filter(Boolean).join(' · ');
  return h('details', { class: 'plegable panel-stock panel', open: conRecortes > 0 || faltan > 0 }, h('summary', {}, `Depósito: ${resumen}`),
    h('ul', {},
      planes.map((p) => [
        p.origenes.filter((o) => o.tipo === 'recorte').map((o) => h('li', {}, h('strong', { class: 'stock-alcanza' }, `Se puede usar el recorte ${o.id}`), ` (${nombreDeChapa(p.clave, datos.materiales)}, ${formatearCorto(o.anchoCm)} × ${formatearCorto(o.largoCm)} cm) para ${o.piezas.map((t) => `${t.cantidad} de ${formatearCorto(t.anchoCm)} × ${formatearCorto(t.largoCm)}`).join(' y ')}`)),
        p.chapas ? h('li', {}, `${plural(p.chapas, 'chapa', 'chapas')} de ${nombreDeChapa(p.clave, datos.materiales)}${p.estimado ? ' (estimado)' : ''}: `, alcanza(`chapa:${p.clave}`, p.chapas), p.recortesNuevos.length ? h('span', { class: 'texto-chico' }, ` · ${p.recortesNuevos.length === 1 ? 'queda 1 recorte' : `quedan ${p.recortesNuevos.length} recortes`} para otra nota`) : null) : null]),
      cortes.map((c) => h('li', {}, `${formatearCorto(c.cantidad)} × ${c.nombre}: `, alcanza(`corte:${c.clave}`, c.cantidad))),
      aFabricar.map((c) => h('li', {}, `${formatearCorto(c.cantidad)} × ${c.nombre}: `, h('span', { class: 'texto-chico' }, 'no es estándar, se fabrica')))),
    h('p', { class: 'texto-chico' }, 'Se descuenta solo al emitir la nota.'));
}
