// =============================================================
// ordenLaser.js
// ORDEN DE PRODUCCIÓN PARA LÁSER (A4, se imprime o se guarda en PDF).
// Se arma sola con los renglones de la nota que llevan corte láser (logica/laser.js):
// qué cortar (tramo, tipo de corte, onda y valles, con su dibujo), cuántas piezas,
// para cuándo y a dónde mandarlo después (local de retiro o producción).
//   #orden-laser/<notaId>
// =============================================================

import { llevaFrente, frenteDe } from '../logica/frente.js';
import { h, logoDeEmpresa } from './util.js';
import { estado } from './estado.js';
import * as almacenamiento from '../datos/almacenamiento.js';
import { armarHoja } from '../logica/hojaImpresa.js';
import { svgDelPerfil } from '../vistas2d/perfilSvg.js';
import { svgCorteLaser } from '../vistas2d/corteLaserSvg.js';

const fecha = (dia) => { const [a, m, d] = String(dia).split('-'); return `${d}/${m}/${a}`; };

export async function pantallaOrdenLaser(contenedor, notaId) {
  const { datos } = estado;
  const nota = await almacenamiento.leerNota(notaId);
  const hoja = nota ? armarHoja(nota, datos) : null;
  if (!hoja?.ordenLaser) {
    contenedor.replaceChildren(h('p', { class: 'aviso-caja' }, 'Esta nota no tiene piezas con corte láser.'), h('a', { href: notaId ? `#imprimir/${notaId}` : '#inicio', class: 'boton' }, 'Volver'));
    return () => {};
  }
  const orden = hoja.ordenLaser;
  const filas = orden.renglones.map((o) => {
    const renglon = nota.renglones.find((r) => r.id === o.renglonId);
    const delaHoja = hoja.renglones.find((r) => r.id === o.renglonId);
    const opciones = { config: datos.config, ancho: 420, alto: 260, ladoPintura: renglon.terminacion === 'P' ? renglon.ladoPintura : null, sinLeyendaPintura: true, frente: llevaFrente(renglon) ? frenteDe(renglon) : null };
    const cortes = renglon.perfil.tramos.map((t, n) => (t.corteLaser ? svgCorteLaser(t, n + 1, renglon.largoCm, datos.config, 520, 170) : '')).join('');
    return h('tbody', { class: 'hoja-renglon' },
      h('tr', { class: 'fila-principal' },
        h('td', { class: 'col-piezas' }, String(o.piezas)),
        h('td', {}, `${o.numero}. ${delaHoja.descripcion}`),
        h('td', {}, h('strong', {}, o.destino.nombre), h('div', { class: 'texto-chico' }, o.destino.motivo))),
      h('tr', { class: 'fila-dibujo' }, h('td', { class: 'col-piezas' }), h('td', { colspan: 2 },
        h('div', { class: 'orden-laser-dibujos' },
          h('div', { class: 'hoja-2d', html: svgDelPerfil(renglon.perfil, opciones) }),
          h('div', { class: 'hoja-laser', html: cortes })),
        h('ul', { class: 'hoja-detalles' }, o.cortes.map((c) => h('li', {}, h('strong', {}, `Tramo ${c.tramo}: `),
          `corte ${c.tipo}, onda ${String(c.alturaOndaCm).replace('.', ',')} cm, valles cada ${String(c.separacionVallesCm).replace('.', ',')} cm`))))));
  });

  contenedor.replaceChildren(
    h('div', { class: 'barra-botones no-imprimir barra-impresion' },
      h('a', { class: 'boton', href: `#imprimir/${nota.id}` }, 'Volver a la nota'),
      h('button', { type: 'button', class: 'boton grande principal', onclick: () => window.print() }, 'Imprimir / Guardar PDF')),
    h('article', { class: 'hoja-a4 orden-laser' },
      h('header', { class: 'hoja-encabezado hoja-talonario' },
        h('div', { class: 'hoja-origen' }, logoDeEmpresa(hoja.empresa, 'hoja-logo'),
          h('span', { class: 'origen-grande' }, 'LÁSER'), h('span', { class: 'hoja-telefono' }, `Orden de producción · ${orden.planta}`)),
        h('div', { class: 'hoja-datos' },
          h('div', {}, h('span', { class: 'rotulo' }, 'Nota de pedido '), h('strong', { class: 'numero-np' }, `${hoja.sigla} ${hoja.numeroConCeros}`)),
          h('div', {}, h('span', { class: 'rotulo' }, 'Pedido el '), h('strong', {}, fecha(orden.fechaPedido))),
          h('div', {}, h('span', { class: 'rotulo' }, 'Listo para el '), h('strong', { class: 'numero-np' }, fecha(orden.fechaListo)))),
        h('div', { class: 'hoja-cliente' },
          h('span', {}, h('span', { class: 'rotulo' }, 'Cliente: '), h('strong', {}, hoja.cliente)),
          h('span', {}, h('span', { class: 'rotulo' }, 'Origen: '), h('strong', {}, hoja.origen)))),
      h('table', { class: 'hoja-tabla' },
        h('thead', {}, h('tr', {}, h('th', { class: 'col-piezas' }, 'Piezas'), h('th', {}, 'Qué hacer'), h('th', {}, 'Cuando esté listo, mandarlo a'))),
        filas),
      h('p', { class: 'texto-chico' }, 'Si la pieza va al local de retiro, sale terminada del láser. Si va a producción, le falta un trabajo (tapas, boquetas, cortes o uniones).')));
  document.title = `Orden láser ${hoja.sigla} ${hoja.numeroConCeros}`;
  return () => { document.title = 'Notas de pedido'; };
}
