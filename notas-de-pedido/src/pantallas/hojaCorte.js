// =============================================================
// hojaCorte.js
//   #hoja-corte/<notaId>      qué recorte o chapa usar para cada tira de la nota y qué guardar
//   #pedido-laser/<pedidoId>  pedido de reposición de cortes láser
// Las dos se imprimen (A4).
// =============================================================

import { h, mostrarAviso, fechaCorta } from './util.js';
import { estado } from './estado.js';
import { esJefe, quienSoy } from './contextoProduccion.js';
import * as almacenamiento from '../datos/almacenamiento.js';
import { formatearCorto } from '../logica/numeros.js';
import { nombreDeChapa, rehacerPlan } from '../logica/stock.js';

const cm = (v) => formatearCorto(v, 1);
const fechaDia = (dia) => { const [a, m, d] = String(dia).split('-'); return `${d}/${m}/${a}`; };
const aviso = (contenedor, texto, volver) => { contenedor.replaceChildren(h('p', { class: 'aviso-caja' }, texto), h('a', { href: volver, class: 'boton' }, 'Volver')); return () => {}; };

export async function pantallaHojaCorte(contenedor, notaId) {
  const { datos } = estado;
  const [nota, stock] = [await almacenamiento.leerNota(notaId), await almacenamiento.leerStock(datos)];
  const consumo = stock.consumos[notaId];
  if (!nota || !consumo) return aviso(contenedor, 'La hoja de corte sale cuando la nota está emitida.', notaId ? `#imprimir/${notaId}` : '#stock');
  if (!consumo.planes.length) return aviso(contenedor, consumo.afectaStock ? 'Esta nota no lleva chapa del depósito.' : 'Esta nota se emitió antes de empezar a llevar el stock: no tiene hoja de corte.', `#imprimir/${notaId}`);
  const registro = (await almacenamiento.leerRegistros())[notaId];
  const empezada = Object.values(registro?.renglones || {}).some((r) => r.hecha || r.eventos?.length);
  const puede = esJefe() && !empezada;

  const rehacer = async (descartar, mensaje) => {
    try {
      await almacenamiento.cambiarStock(datos, (e) => rehacerPlan(e, nota, datos, { descartar, quien: quienSoy().nombre }));
      mostrarAviso(mensaje, 'ok');
      await pantallaHojaCorte(contenedor, notaId);
    } catch (error) { mostrarAviso(error.message, 'error', 6); }
  };
  const numeroDe = (ref) => nota.renglones.findIndex((r) => r.id === ref) + 1;
  const recorte = (id) => stock.recortes.find((r) => r.id === id);

  contenedor.replaceChildren(
    h('div', { class: 'barra-botones no-imprimir barra-impresion' },
      h('a', { class: 'boton', href: `#imprimir/${notaId}` }, 'Volver a la nota'),
      h('button', { type: 'button', class: 'boton grande principal', onclick: () => window.print() }, 'Imprimir / Guardar PDF'),
      puede ? h('button', { type: 'button', class: 'boton', title: 'Vuelve a buscar con los recortes que hay ahora', onclick: () => rehacer([], 'Plan actualizado con los recortes de hoy') }, 'Buscar recortes de nuevo') : null),
    h('article', { class: 'hoja-a4 hoja-corte' },
      h('header', { class: 'titulo-corte' }, h('h1', {}, `Hoja de corte · Nota Nº ${nota.numero}`), h('p', {}, `${nota.cliente} · emitida el ${fechaCorta(nota.fechaEmision)}`)),
      consumo.planes.map((plan) => h('section', {},
        h('h2', {}, nombreDeChapa(plan.clave, datos.materiales)),
        h('p', {}, h('strong', {}, plan.chapas ? `${plan.chapas} ${plan.chapas === 1 ? 'chapa entera' : 'chapas enteras'}` : 'No hace falta abrir ninguna chapa'), plan.recortesUsados.length ? ` · ${plan.recortesUsados.length} ${plan.recortesUsados.length === 1 ? 'recorte' : 'recortes'}` : '', ` · desperdicio ${formatearCorto(plan.desperdicioM2)} m²`),
        plan.estimado ? h('p', { class: 'aviso-caja' }, 'Es un pedido muy grande: la cantidad de chapas está estimada y no se armó el plan tira por tira.')
          : h('table', { class: 'hoja-tabla' }, h('thead', {}, h('tr', {}, h('th', {}, 'Cortar de'), h('th', {}, 'Tiras (ancho × largo, cm)'), puede ? h('th', { class: 'no-imprimir' }, '') : null)),
            h('tbody', {}, agruparIguales(plan.origenes).map(({ origen: o, veces }) => h('tr', {},
              h('td', {}, h('strong', {}, o.tipo === 'recorte' ? `Recorte ${o.id}` : `${veces > 1 ? `${veces} chapas enteras, cada una` : 'Chapa entera'}`), h('div', { class: 'texto-chico' }, `${cm(o.anchoCm)} × ${cm(o.largoCm)} cm${o.tipo === 'recorte' && recorte(o.id)?.ubicacion ? ` · está en ${recorte(o.id).ubicacion}` : ''}`)),
              h('td', {}, o.piezas.map((p) => h('div', {}, h('strong', {}, `${p.cantidad} de ${cm(p.anchoCm)} × ${cm(p.largoCm)}`), h('span', { class: 'texto-chico' }, ` renglón ${numeroDe(p.ref)}`)))),
              puede ? h('td', { class: 'no-imprimir' }, o.tipo === 'recorte' ? h('button', { type: 'button', class: 'boton chico', title: 'Se descarta y se arma otro plan', onclick: () => rehacer([o.id], `${o.id} descartado: hay otro plan`) }, 'No está o no sirve') : null) : null)))),
        plan.recortesNuevos.length ? h('div', {}, h('h3', {}, 'Guardar estos recortes (escribirles el número)'),
          h('ul', { class: 'lista-guardar' }, plan.recortesNuevos.map((id) => recorte(id)).filter(Boolean).map((r) => h('li', {}, h('strong', {}, r.id), ` ${cm(r.anchoCm)} × ${cm(r.largoCm)} cm`, r.estado === 'usado' ? ` (ya lo usa la nota Nº ${stock.consumos[r.usadoEn]?.numero ?? '?'})` : '')))) : h('p', { class: 'texto-chico' }, 'No queda ningún recorte para guardar.'))),
      consumo.cortes.length ? h('section', {}, h('h2', {}, 'Sacar del depósito (cortes láser)'), h('ul', { class: 'lista-guardar' }, consumo.cortes.map((c) => h('li', {}, h('strong', {}, `${formatearCorto(c.cantidad)} `), stock.articulos[c.clave]?.nombre || c.nombre, stock.articulos[c.clave]?.ubicacion ? ` · ${stock.articulos[c.clave].ubicacion}` : '')))) : null,
      consumo.aFabricar?.length ? h('section', {}, h('h2', {}, 'Fabricar (tapas que no son estándar)'), h('ul', { class: 'lista-guardar' }, consumo.aFabricar.map((c) => h('li', {}, h('strong', {}, `${formatearCorto(c.cantidad)} `), c.nombre)))) : null,
      empezada ? h('p', { class: 'texto-chico no-imprimir' }, 'La producción ya empezó: el plan no se cambia.') : null));
  document.title = `Hoja de corte NP ${nota.numero}`;
  return () => { document.title = 'Notas de pedido'; };
}

/** Las chapas que se cortan igual van en una sola fila. */
function agruparIguales(origenes) {
  const grupos = [];
  for (const origen of origenes) {
    const firma = origen.tipo === 'recorte' ? origen.id : JSON.stringify(origen.piezas);
    const igual = grupos.find((g) => g.firma === firma);
    if (igual) igual.veces += 1; else grupos.push({ firma, origen, veces: 1 });
  }
  return grupos;
}

export async function pantallaPedidoLaser(contenedor, pedidoId) {
  const stock = await almacenamiento.leerStock(estado.datos);
  const pedido = stock.pedidos.find((p) => p.id === pedidoId);
  if (!pedido) return aviso(contenedor, 'No se encontró el pedido.', '#stock/pedido');
  const recibido = pedido.estado === 'recibido';
  contenedor.replaceChildren(
    h('div', { class: 'barra-botones no-imprimir barra-impresion' }, h('a', { class: 'boton', href: '#stock/pedido' }, 'Volver al stock'),
      h('button', { type: 'button', class: 'boton grande principal', onclick: () => window.print() }, 'Imprimir / Guardar PDF')),
    h('article', { class: 'hoja-a4 hoja-corte' },
      h('header', { class: 'titulo-corte' }, h('h1', {}, `Pedido al láser Nº ${pedido.numero}`), h('p', {}, `Reposición de stock · pedido el ${fechaDia(pedido.fecha)} · para el `, h('strong', {}, fechaDia(pedido.llega)), pedido.estado === 'anulado' ? ' · ANULADO' : (recibido ? ` · recibido el ${fechaDia(pedido.recibido)}` : ''))),
      h('table', { class: 'hoja-tabla' }, h('thead', {}, h('tr', {}, h('th', { class: 'col-piezas' }, 'Piezas'), h('th', {}, 'Descripción'), h('th', {}, 'Código'), recibido ? h('th', {}, 'Llegaron') : null)),
        h('tbody', {}, pedido.lineas.map((l) => h('tr', {}, h('td', { class: 'col-piezas' }, h('strong', {}, formatearCorto(l.cantidad))), h('td', {}, l.nombre), h('td', {}, l.codigo || ''), recibido ? h('td', {}, formatearCorto(l.recibida)) : null))))));
  document.title = `Pedido al láser ${pedido.numero}`;
  return () => { document.title = 'Notas de pedido'; };
}
