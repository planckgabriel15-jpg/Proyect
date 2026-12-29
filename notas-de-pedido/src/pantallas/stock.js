// =============================================================
// stock.js (pantalla)
// Stock de cortes láser, chapas y recortes, y el plan de envíos del láser.
//   #stock/cortes · #stock/chapas · #stock/recortes · #stock/pedido · #stock/parametros
// El jefe de producción carga y cambia; el resto solo mira.
// Las cuentas están en logica/stock.js, logica/demanda.js y logica/corteDeChapa.js.
// =============================================================

import { h, selector, mostrarAviso, confirmar, fechaCorta, fechaYHora, hoyIso, descargarArchivo, textoPorcentaje } from './util.js';
import { estado, nombreSucursal } from './estado.js';
import { esJefe, quienSoy } from './contextoProduccion.js';
import { kpi } from './produccionLotes.js';
import * as almacenamiento from '../datos/almacenamiento.js';
import { armarCsv } from '../logica/exportar.js';
import { formatearCorto, leerNumero } from '../logica/numeros.js';
import * as S from '../logica/stock.js';
import { CAMPOS, normalizar, leerPlanilla, armarImportacion, aplicarImportacion } from '../logica/importarStock.js';

const PESTANAS = [['cortes', 'Cortes láser'], ['chapas', 'Chapas'], ['recortes', 'Recortes'], ['pedido', 'Pedido al láser'], ['parametros', 'Parámetros']];
const SITUACIONES = {
  agotado: ['Agotado', 'mal'], negativo: ['Menos que cero: volver a contar', 'mal'], pedir: ['Pedir', 'aviso'], bien: ['Alcanza', 'bien'], sin_contar: ['Sin contar', 'nada'],
};
const TIPOS = [{ valor: 'conteo', texto: 'Conté y hay' }, { valor: 'entrada', texto: 'Entraron' }, { valor: 'ajuste', texto: 'Ajuste (+ o −)' }];
const NOMBRE_TIPO = { conteo: 'Conteo', entrada: 'Entrada', ajuste: 'Ajuste', consumo: 'Nota de pedido', anula: 'Se devolvió' };

const n = (v, dec = 1) => (v === null || v === undefined ? '—' : formatearCorto(v, dec));
const fechaDia = (dia) => { const [a, m, d] = String(dia).split('-'); return `${d}/${m}/${a}`; };
const etiqueta = (situacion) => h('span', { class: `etiqueta-estado stock-${SITUACIONES[situacion][1]}` }, SITUACIONES[situacion][0]);
export const textoSemanas = (s) => (s === 1 ? 'cada semana' : `cada ${n(s)} semanas`);

/** Qué tan firme es la cuenta, en palabras. */
function textoPolitica(p) {
  if (p.estado === 'faltan_semanas') return `Faltan ${p.faltanSemanas} ${p.faltanSemanas === 1 ? 'semana' : 'semanas'} de historia`;
  if (p.estado === 'sin_consumo') return `Sin pedidos en ${p.semanas} semanas`;
  if (p.estado === 'falta_plazo') return 'Falta el plazo del proveedor';
  if (p.estado === 'estimada') return 'Estimada (demanda de planilla)';
  return p.estado === 'firme' ? `Firme (${p.semanas} semanas)` : `Provisoria (${p.semanas} semanas)`;
}

export async function pantallaStock(contenedor, pestanaInicial = 'cortes') {
  const { datos } = estado;
  let stock = await almacenamiento.leerStock(datos);
  let actual = PESTANAS.some(([id]) => id === pestanaInicial) ? pestanaInicial : 'cortes';
  const puede = esJefe();
  const quien = quienSoy().nombre;
  const filtro = { texto: '', familia: '', situacion: '' };
  let abierto = null; // artículo con el detalle desplegado
  const cuerpo = h('section', { class: 'panel' });
  const barra = h('div', { class: 'pestanas', role: 'tablist' }, PESTANAS.map(([id, texto]) =>
    h('button', { type: 'button', role: 'tab', class: 'pestana', 'data-id': id, onclick: () => { abierto = null; mostrar(id); } }, texto)));

  /** Hace un cambio en el stock, avisa y redibuja. Si algo está mal, muestra el motivo y no cambia nada. */
  async function cambiar(cambio, mensaje) {
    try {
      stock = await almacenamiento.cambiarStock(datos, cambio);
      if (mensaje) mostrarAviso(mensaje, 'ok');
      await mostrar(actual);
      return true;
    } catch (error) {
      mostrarAviso(error.message, 'error', 6);
      return false;
    }
  }

  async function mostrar(id) {
    actual = id;
    history.replaceState(null, '', `#stock/${id}`);
    barra.querySelectorAll('.pestana').forEach((b) => { b.classList.toggle('activa', b.dataset.id === id); b.setAttribute('aria-selected', String(b.dataset.id === id)); });
    const altura = window.scrollY;
    const partes = await ({ cortes: dibujarCortes, chapas: dibujarChapas, recortes: dibujarRecortes, pedido: dibujarPedido, parametros: dibujarParametros })[id]();
    cuerpo.replaceChildren(...partes.filter(Boolean));
    window.scrollTo(0, altura);
  }

  // ---------- cortes láser ----------

  function dibujarCortes() {
    const lista = S.listaDeCortes(stock, datos);
    const zona = h('div', { class: 'tabla-desplazable' });
    const dibujarTabla = () => {
      const texto = normalizar(filtro.texto);
      const visibles = lista.filter((a) => (!filtro.familia || a.familia === filtro.familia) && (!filtro.situacion || a.situacion === filtro.situacion)
        && (!texto || normalizar(`${a.nombre} ${a.codigo || ''} ${a.ubicacion}`).includes(texto)));
      zona.replaceChildren(visibles.length ? h('table', { class: 'tabla-notas tabla-stock' },
        h('thead', {}, h('tr', {}, ['Pieza', 'Clase', 'Hay', 'En camino', 'Por semana', 'Stock de seguridad', 'Pedir cuando queden', 'Estado', ''].map((t) => h('th', {}, t)))),
        h('tbody', {}, visibles.map((a) => [
          h('tr', { class: abierto === a.clave ? 'fila-abierta' : '' },
            h('td', {}, h('strong', {}, a.nombre), h('div', { class: 'texto-chico' }, [a.codigo, a.ubicacion && `ubicación ${a.ubicacion}`, a.deNota && 'salió de una nota'].filter(Boolean).join(' · '))),
            h('td', {}, a.clase), h('td', { class: 'numero' }, h('strong', {}, n(a.existencia))), h('td', { class: 'numero' }, a.enCamino ? n(a.enCamino) : ''),
            celdasDePolitica(a.politica), h('td', {}, etiqueta(a.situacion)),
            h('td', { class: 'acciones' }, h('button', { type: 'button', class: 'boton chico', 'aria-expanded': String(abierto === a.clave), onclick: () => { abierto = abierto === a.clave ? null : a.clave; dibujarTabla(); } }, abierto === a.clave ? 'Cerrar' : (puede ? 'Contar / editar' : 'Ver')))),
          abierto === a.clave ? h('tr', { class: 'fila-detalle' }, h('td', { colspan: 9 }, detalleDeCorte(a, lista))) : null,
        ]))) : h('p', { class: 'vacio' }, 'Ninguna pieza con ese filtro.'));
    };
    dibujarTabla();
    const sinContar = lista.filter((a) => a.situacion === 'sin_contar').length;
    return [
      h('div', { class: 'tarjetas-kpi' },
        kpi('Piezas distintas', String(lista.length)),
        kpi('Para pedir', String(lista.filter((a) => ['pedir', 'agotado', 'negativo'].includes(a.situacion)).length)),
        kpi('Sin contar', String(sinContar), 'todavía no se sabe cuántas hay')),
      sinContar === lista.length ? h('p', { class: 'aviso-caja' }, puede
        ? 'Todavía no se contó nada. Importá la planilla del depósito o tocá "Contar / editar" en cada pieza. Desde ese momento cada nota emitida descuenta sola.'
        : 'Todavía no se contó el depósito: lo carga el jefe de producción.') : null,
      puede ? importador(lista) : null,
      h('div', { class: 'filtros' },
        h('input', { type: 'search', class: 'buscador', placeholder: 'Buscar pieza, código o ubicación', 'aria-label': 'Buscar pieza', value: filtro.texto, oninput: (e) => { filtro.texto = e.target.value; dibujarTabla(); } }),
        selector([{ valor: '', texto: 'Todas las familias' }, ...datos.stock.familias.map((f) => ({ valor: f.id, texto: f.nombre }))], filtro.familia, { 'aria-label': 'Familia', onchange: (e) => { filtro.familia = e.target.value; dibujarTabla(); } }),
        selector([{ valor: '', texto: 'Cualquier estado' }, ...Object.entries(SITUACIONES).map(([valor, [texto]]) => ({ valor, texto }))], filtro.situacion, { 'aria-label': 'Estado', onchange: (e) => { filtro.situacion = e.target.value; dibujarTabla(); } }),
        h('button', { type: 'button', class: 'boton', onclick: () => bajarCsv(lista) }, 'Bajar planilla')),
      zona,
      puede ? h('div', { class: 'barra-botones' }, h('button', { type: 'button', class: 'boton', onclick: agregarPieza }, 'Agregar una pieza que no está')) : null,
    ];
  }

  function celdasDePolitica(p) {
    const media = p.media ? n(p.media) : '—';
    if (p.stockSeguridad === undefined) return [h('td', { class: 'numero' }, media), h('td', { colspan: 2, class: 'texto-chico' }, textoPolitica(p))];
    return [h('td', { class: 'numero', title: `Desvío ${n(p.desvio, 2)} por semana${p.tipo ? ` · demanda ${p.tipo}` : ''}` }, media),
      h('td', { class: 'numero' }, n(p.stockSeguridad), h('div', { class: 'texto-chico' }, textoPolitica(p))), h('td', { class: 'numero' }, n(p.puntoPedido))];
  }

  function formularioDeMovimiento(item, contado) {
    const tipo = selector(contado ? TIPOS : TIPOS.slice(0, 1), 'conteo', { 'aria-label': 'Qué pasó' });
    const cantidad = h('input', { type: 'text', inputmode: 'numeric', class: 'campo-cantidad', 'aria-label': 'Cantidad' });
    const detalle = h('input', { type: 'text', maxlength: 80, placeholder: 'Detalle (opcional)', 'aria-label': 'Detalle' });
    const guardar = () => cambiar((e) => S.registrarMovimiento(e, { item, tipo: tipo.value, cantidad: cantidad.value, detalle: detalle.value.trim(), quien }), 'Stock actualizado');
    cantidad.addEventListener('keydown', (e) => { if (e.key === 'Enter') guardar(); });
    return h('div', { class: 'fila-campos' }, tipo, cantidad, detalle, h('button', { type: 'button', class: 'boton principal', onclick: guardar }, 'Guardar cantidad'));
  }

  function ultimosMovimientos(item) {
    const lista = stock.movimientos.filter((m) => m.item === item).slice(-8).reverse();
    if (!lista.length) return h('p', { class: 'texto-chico' }, 'Sin movimientos todavía.');
    return h('table', { class: 'tabla-notas tabla-movimientos' },
      h('thead', {}, h('tr', {}, ['Fecha', 'Qué pasó', 'Cantidad', 'Detalle', 'Quién'].map((t) => h('th', {}, t)))),
      h('tbody', {}, lista.map((m) => h('tr', {}, h('td', {}, fechaYHora(m.fecha)),
        h('td', {}, m.notaId ? h('a', { href: `#imprimir/${m.notaId}` }, `${NOMBRE_TIPO[m.tipo]} Nº ${m.numero}`) : NOMBRE_TIPO[m.tipo]),
        h('td', { class: 'numero' }, `${m.tipo !== 'conteo' && m.cantidad > 0 ? '+' : ''}${n(m.cantidad)}`), h('td', {}, m.detalle), h('td', {}, m.quien || '')))));
  }

  function detalleDeCorte(a, lista) {
    const p = a.politica;
    const cuenta = p.nivelObjetivo !== undefined
      ? h('p', {}, `Conviene que el láser mande ${textoSemanas(p.cadaSemanas)} unas ${n(p.envioPromedio)} piezas. Se pide hasta llegar a ${n(p.nivelObjetivo)} (lo de ${n(p.cadaSemanas + p.plazoSemanas)} semanas más ${n(p.stockSeguridad)} de seguridad, para cubrir el ${textoPorcentaje(p.nivel)} de los casos).`)
      : h('p', { class: 'texto-chico' }, `${textoPolitica(p)}. Las notas emitidas se van sumando solas.`);
    if (!puede) return h('div', { class: 'detalle-stock' }, cuenta, ultimosMovimientos(`corte:${a.clave}`));
    const campos = {
      nombre: h('input', { type: 'text', value: a.nombre, maxlength: 90 }), codigo: h('input', { type: 'text', value: a.codigo || '', maxlength: 30 }),
      ubicacion: h('input', { type: 'text', value: a.ubicacion || '', maxlength: 30, placeholder: 'módulo, estante' }),
      familia: selector([{ valor: '', texto: '—' }, ...datos.stock.familias.map((f) => ({ valor: f.id, texto: f.nombre }))], a.familia || ''),
      clase: selector(['A', 'B', 'C'].map((c) => ({ valor: c, texto: c })), a.clase),
      lote: h('input', { type: 'text', inputmode: 'numeric', class: 'campo-cantidad', value: a.lote || '', title: 'Se pide en múltiplos de esta cantidad' }),
      demandaSemanal: h('input', { type: 'text', inputmode: 'decimal', class: 'campo-cantidad', value: a.demandaSemanal ? formatearCorto(a.demandaSemanal) : '', title: 'Se usa solo hasta juntar historia propia' }),
    };
    const guardarDatos = () => cambiar((e) => {
      const nuevo = { nombre: campos.nombre.value.trim() || a.nombre, codigo: campos.codigo.value.trim() || null, ubicacion: campos.ubicacion.value.trim(), familia: campos.familia.value || null, clase: campos.clase.value };
      for (const [k, texto] of [['lote', 'El lote'], ['demandaSemanal', 'La demanda por semana']]) {
        const v = campos[k].value.trim();
        if (v && !(leerNumero(v) > 0)) throw new Error(`${texto} tiene que ser un número mayor que 0`);
        nuevo[k] = v ? leerNumero(v) : null;
      }
      return { ...e, articulos: { ...e.articulos, [a.clave]: { ...e.articulos[a.clave], ...nuevo } } };
    }, 'Datos guardados');
    const campo = (texto, control) => h('label', { class: 'campo-parametro' }, h('span', {}, texto), control);
    const deDeposito = lista.filter((x) => !x.deNota && x.clave !== a.clave);
    const destino = selector([{ valor: '', texto: '¿Cuál es en el depósito?' }, ...deDeposito.map((x) => ({ valor: x.clave, texto: x.nombre }))], '', { 'aria-label': 'Pieza del depósito' });
    return h('div', { class: 'detalle-stock' }, cuenta,
      formularioDeMovimiento(`corte:${a.clave}`, a.existencia !== null),
      a.deNota ? h('div', { class: 'fila-campos' }, h('span', {}, 'Esta pieza salió de una nota. Si es una que ya está en el depósito:'), destino,
        h('button', { type: 'button', class: 'boton', onclick: () => cambiar((e) => S.vincular(e, a.clave, destino.value, quien), 'Vinculada: desde ahora descuenta de esa pieza') }, 'Es la misma')) : null,
      h('details', { class: 'plegable' }, h('summary', {}, 'Datos de la pieza'),
        h('div', { class: 'fila-campos' }, campo('Nombre', campos.nombre), campo('Código', campos.codigo), campo('Ubicación', campos.ubicacion), campo('Familia', campos.familia), campo('Clase ABC', campos.clase), campo('Se pide de a', campos.lote), campo('Demanda por semana (si se sabe)', campos.demandaSemanal),
          h('button', { type: 'button', class: 'boton', onclick: guardarDatos }, 'Guardar datos'))),
      h('h3', {}, 'Últimos movimientos'), ultimosMovimientos(`corte:${a.clave}`));
  }

  function agregarPieza() {
    const nombre = window.prompt('Nombre de la pieza, como la llaman en el depósito:')?.trim();
    if (!nombre) return;
    const clave = `dep|${normalizar(nombre)}`;
    if (S.listaDeCortes(stock, datos).some((a) => a.clave === clave || normalizar(a.nombre) === normalizar(nombre))) { mostrarAviso('Esa pieza ya está en la lista', 'error'); return; }
    Object.assign(filtro, { texto: '', familia: '', situacion: '' });
    abierto = clave;
    cambiar((e) => ({ ...e, articulos: { ...e.articulos, [clave]: { nombre, clase: 'C', familia: null } } }), 'Pieza agregada: ahora contala');
  }

  function bajarCsv(lista) {
    const familia = (id) => datos.stock.familias.find((f) => f.id === id)?.nombre || '';
    descargarArchivo(`stock-cortes-${hoyIso()}.csv`, armarCsv(['Código', 'Pieza', 'Familia', 'Clase ABC', 'Ubicación', 'Stock (piezas)', 'Demanda por semana', 'En camino', 'Seguridad', 'Pedir cuando queden', 'Nivel objetivo', 'Cada cuántas semanas'],
      lista.map((a) => [a.codigo || '', a.nombre, familia(a.familia), a.clase, a.ubicacion, a.existencia ?? '', a.politica.media ? formatearCorto(a.politica.media, 3) : '', a.enCamino || '', a.politica.stockSeguridad ?? '', a.politica.puntoPedido ?? '', a.politica.nivelObjetivo ?? '', a.politica.cadaSemanas ?? ''])));
  }

  // ---------- importar la planilla ----------

  function importador(lista) {
    const zona = h('div');
    const archivo = h('input', { type: 'file', accept: '.csv,.txt,text/csv', 'aria-label': 'Planilla CSV',
      onchange: async (e) => {
        const elegido = e.target.files[0];
        if (!elegido) return;
        try {
          // Excel en Windows suele guardar el CSV en Windows-1252: si no es UTF-8 válido, se lee así.
          const bytes = await elegido.arrayBuffer();
          let texto;
          try { texto = new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { texto = new TextDecoder('windows-1252').decode(bytes); }
          revisar(leerPlanilla(texto), elegido.name);
        } catch (error) { zona.replaceChildren(h('p', { class: 'aviso-caja error-caja' }, error.message)); }
      } });
    function revisar(planilla, nombreArchivo) {
      const { piezas, errores } = armarImportacion(planilla, lista, datos.stock.familias);
      const columnas = [{ valor: '', texto: '(no está)' }, ...planilla.encabezados.map((t, i) => ({ valor: i, texto: t || `columna ${i + 1}` }))];
      zona.replaceChildren(h('div', {},
        h('p', {}, 'Revisá qué trae cada columna. Nada se guarda hasta que toques "Importar".'),
        h('div', { class: 'fila-campos' }, CAMPOS.map((c) => h('label', { class: 'campo-parametro' }, h('span', {}, c.texto),
          selector(columnas, planilla.mapa[c.id] ?? '', { onchange: (e) => { const mapa = { ...planilla.mapa }; if (e.target.value === '') delete mapa[c.id]; else mapa[c.id] = Number(e.target.value); revisar({ ...planilla, mapa }, nombreArchivo); } }))),
        planilla.mapa.demanda !== undefined ? h('label', { class: 'campo-parametro' }, h('span', {}, 'La demanda es por'),
          selector([{ valor: '', texto: 'elegí…' }, { valor: 'dia', texto: 'día hábil' }, { valor: 'semana', texto: 'semana' }, { valor: 'mes', texto: 'mes' }, { valor: 'anio', texto: 'año' }], planilla.periodo || '', { onchange: (e) => revisar({ ...planilla, periodo: e.target.value || null }, nombreArchivo) })) : null),
        errores.length ? h('ul', { class: 'lista-mensajes' }, errores.slice(0, 8).map((t) => h('li', { class: 'aviso' }, t)), errores.length > 8 ? h('li', { class: 'aviso' }, `y ${errores.length - 8} más`) : null) : null,
        piezas.length ? [h('div', { class: 'tabla-desplazable alta' }, h('table', { class: 'tabla-notas' },
          h('thead', {}, h('tr', {}, ['Pieza', 'Código', 'Clase', 'Stock', 'Por semana', 'Ubicación', ''].map((t) => h('th', {}, t)))),
          h('tbody', {}, piezas.map((p) => h('tr', {}, h('td', {}, p.nombre), h('td', {}, p.codigo || ''), h('td', {}, p.clase), h('td', { class: 'numero' }, p.stock === null ? '' : formatearCorto(p.stock)), h('td', { class: 'numero' }, p.demandaSemanal === null ? '' : formatearCorto(p.demandaSemanal)), h('td', {}, p.ubicacion), h('td', { class: 'texto-chico' }, p.nueva ? 'pieza nueva' : 'ya estaba')))))),
        h('div', { class: 'barra-botones' },
          h('button', { type: 'button', class: 'boton principal', onclick: () => cambiar((e) => aplicarImportacion(e, piezas, quien, nombreArchivo), `${piezas.length} piezas importadas`) }, `Importar ${piezas.length} piezas`),
          h('button', { type: 'button', class: 'boton', onclick: () => { archivo.value = ''; zona.replaceChildren(); } }, 'Cancelar'))] : null));
    }
    return h('details', { class: 'plegable' }, h('summary', {}, 'Importar una planilla (CSV)'),
      h('p', { class: 'texto-chico' }, 'Sirve la del relevamiento del depósito. Si está en Excel: Archivo → Guardar como → CSV. La cantidad de la planilla entra como un conteo de hoy.'), archivo, zona);
  }

  // ---------- chapas ----------

  function clavesDeChapa(conCualquiera = false) {
    const usadas = S.listaDeChapas(stock, datos).map((c) => c.clave);
    if (!conCualquiera) return usadas;
    const { materiales, calibres, colores } = datos.materiales;
    const todas = materiales.flatMap((m) => calibres.flatMap((c) => ['N', ...(m.terminaciones.includes('P') ? colores.map((x) => x.id) : [])].map((t) => `${m.id}|${c.id}|${t}`)));
    return [...new Set([...usadas, ...todas])];
  }
  const selectorChapa = (atributos) => selector([{ valor: '', texto: 'Elegí la chapa…' }, ...clavesDeChapa(true).map((c) => ({ valor: c, texto: S.nombreDeChapa(c, datos.materiales) }))], '', { 'aria-label': 'Chapa', ...atributos });

  function dibujarChapas() {
    const lista = S.listaDeChapas(stock, datos);
    const { anchoChapaCm, largoMaximoChapaCm } = datos.config;
    const chapaNueva = selectorChapa();
    const cantidadNueva = h('input', { type: 'text', inputmode: 'numeric', class: 'campo-cantidad', 'aria-label': 'Chapas contadas' });
    return [
      h('p', { class: 'texto-chico' }, `Chapas enteras de ${anchoChapaCm} × ${largoMaximoChapaCm} cm. Cada nota emitida descuenta las chapas que abre de verdad, después de usar los recortes. No es lo mismo que la "Cantidad" que se factura (piezas × largo ÷ 2,44).`),
      lista.length ? h('div', { class: 'tabla-desplazable' }, h('table', { class: 'tabla-notas tabla-stock' },
        h('thead', {}, h('tr', {}, ['Chapa', 'Hay', 'Recortes', 'Por semana', 'Stock de seguridad', 'Pedir cuando queden', 'Estado', ''].map((t) => h('th', {}, t)))),
        h('tbody', {}, lista.map((c) => [
          h('tr', { class: abierto === c.clave ? 'fila-abierta' : '' }, h('td', {}, h('strong', {}, c.nombre)), h('td', { class: 'numero' }, h('strong', {}, n(c.existencia))), h('td', { class: 'numero' }, c.recortes || ''),
            celdasDePolitica(c.politica), h('td', {}, etiqueta(c.situacion)),
            h('td', { class: 'acciones' }, h('button', { type: 'button', class: 'boton chico', 'aria-expanded': String(abierto === c.clave), onclick: () => { abierto = abierto === c.clave ? null : c.clave; mostrar('chapas'); } }, abierto === c.clave ? 'Cerrar' : (puede ? 'Contar' : 'Ver')))),
          abierto === c.clave ? h('tr', { class: 'fila-detalle' }, h('td', { colspan: 8 }, h('div', { class: 'detalle-stock' },
            c.politica.nivelObjetivo !== undefined ? h('p', {}, `Conviene comprar ${textoSemanas(c.politica.cadaSemanas)}, hasta tener ${n(c.politica.nivelObjetivo)} chapas.`) : null,
            puede ? formularioDeMovimiento(`chapa:${c.clave}`, c.existencia !== null) : null, ultimosMovimientos(`chapa:${c.clave}`)))) : null,
        ])))) : h('p', { class: 'vacio' }, 'Todavía no hay chapas contadas ni notas emitidas.'),
      puede ? h('div', { class: 'fila-campos' }, h('strong', {}, 'Contar otra chapa:'), chapaNueva, cantidadNueva,
        h('button', { type: 'button', class: 'boton principal', onclick: () => {
          if (!chapaNueva.value) { mostrarAviso('Elegí la chapa', 'error'); return; }
          cambiar((e) => S.registrarMovimiento(e, { item: `chapa:${chapaNueva.value}`, tipo: 'conteo', cantidad: cantidadNueva.value, quien }), 'Chapas contadas');
        } }, 'Guardar conteo')) : null,
    ];
  }

  // ---------- recortes ----------

  /** Notas a las que todavía les sirve un recorte: borradores y emitidas sin ninguna pieza hecha. */
  async function notasSinCortar() {
    const [notas, registros] = await Promise.all([almacenamiento.listarNotas({}), almacenamiento.leerRegistros()]);
    const empezadas = new Set(Object.values(registros).filter((r) => Object.values(r.renglones || {}).some((x) => x.hecha || x.eventos?.length)).map((r) => r.notaId));
    return notas.filter((nota) => !nota.demo && !empezadas.has(nota.id) && (nota.estado === 'borrador' || stock.consumos[nota.id]?.afectaStock));
  }

  async function dibujarRecortes() {
    const notas = await notasSinCortar();
    const lista = S.recortesDisponibles(stock).sort((a, b) => a.clave.localeCompare(b.clave) || b.anchoCm * b.largoCm - a.anchoCm * a.largoCm);
    const m2 = lista.reduce((s, r) => s + r.anchoCm * r.largoCm, 0) / 10000;
    const usados = stock.recortes.filter((r) => r.estado === 'usado');
    const reglas = datos.stock.recortes;
    const chapa = selectorChapa();
    const ancho = h('input', { type: 'text', inputmode: 'decimal', class: 'campo-cantidad', 'aria-label': 'Ancho del recorte en cm' });
    const largo = h('input', { type: 'text', inputmode: 'decimal', class: 'campo-cantidad', 'aria-label': 'Largo del recorte en cm' });
    const lugar = h('input', { type: 'text', maxlength: 30, placeholder: 'dónde se guarda', 'aria-label': 'Ubicación del recorte' });
    return [
      h('div', { class: 'tarjetas-kpi' }, kpi('Recortes guardados', String(lista.length)), kpi('Superficie', `${n(m2, 2)} m²`, `como ${n(m2 / 2.9768)} chapas enteras`), kpi('Ya reutilizados', String(usados.length), `${n(usados.reduce((s, r) => s + r.anchoCm * r.largoCm, 0) / 10000, 2)} m²`)),
      h('p', { class: 'texto-chico' }, `Al emitir una nota, el programa busca primero un recorte de la misma chapa (material, calibre y color) y guarda lo que sobra si mide por lo menos ${reglas.anchoMinimoCm} × ${reglas.largoMinimoCm} cm.`),
      puede ? h('div', { class: 'fila-campos' }, h('strong', {}, 'Agregar un recorte:'), chapa, ancho, '×', largo, 'cm', lugar,
        h('button', { type: 'button', class: 'boton principal', onclick: () => cambiar((e) => S.agregarRecorte(e, { clave: chapa.value, anchoCm: ancho.value, largoCm: largo.value, ubicacion: lugar.value }, datos), 'Recorte guardado') }, 'Guardar recorte')) : null,
      lista.length ? h('div', { class: 'tabla-desplazable' }, h('table', { class: 'tabla-notas tabla-stock' },
        h('thead', {}, h('tr', {}, ['Recorte', 'Chapa', 'Medida', 'Ubicación', 'Se puede usar en', ''].map((t) => h('th', {}, t)))),
        h('tbody', {}, lista.map((r) => {
          const sirve = S.notasParaRecorte(r, notas, datos, stock);
          return h('tr', {}, h('td', {}, h('strong', {}, r.id), h('div', { class: 'texto-chico' }, r.origen ? `de la nota Nº ${stock.consumos[r.origen]?.numero ?? '?'} · ${fechaCorta(r.fecha)}` : `cargado el ${fechaCorta(r.fecha)}`)),
            h('td', {}, S.nombreDeChapa(r.clave, datos.materiales)), h('td', {}, `${n(r.anchoCm)} × ${n(r.largoCm)} cm`),
            h('td', {}, puede ? h('input', { type: 'text', value: r.ubicacion, maxlength: 30, placeholder: 'sin ubicación', 'aria-label': `Ubicación de ${r.id}`, onchange: (e) => cambiar((x) => S.cambiarRecorte(x, r.id, { ubicacion: e.target.value.trim() }), 'Ubicación guardada') }) : (r.ubicacion || '—')),
            h('td', {}, sirve.length ? sirve.slice(0, 5).map(({ nota, tira }) => h('div', {},
              h('a', { href: nota.estado === 'borrador' ? `#nota/${nota.id}` : `#hoja-corte/${nota.id}` }, nota.estado === 'borrador' ? `Borrador de ${nota.cliente || 'sin cliente'}` : `Nota Nº ${nota.numero} (${nombreSucursal(nota.sucursalId)})`),
              h('span', { class: 'texto-chico' }, ` una tira de ${n(tira.anchoCm)} × ${n(tira.largoCm)}${nota.estado === 'borrador' ? ', se usa sola al emitir' : ''}`))) : h('span', { class: 'texto-chico' }, 'ninguna nota abierta por ahora')),
            h('td', { class: 'acciones' }, puede ? h('button', { type: 'button', class: 'boton chico peligro', onclick: () => { if (confirmar(`¿Descartar el recorte ${r.id}? Deja de ofrecerse.`)) cambiar((e) => S.cambiarRecorte(e, r.id, { estado: 'descartado' }), 'Recorte descartado'); } }, 'Descartar') : null));
        })))) : h('p', { class: 'vacio' }, 'No hay recortes guardados.'),
    ];
  }

  // ---------- pedido al láser ----------

  function dibujarPedido() {
    const lista = S.listaDeCortes(stock, datos);
    const conPlan = lista.filter((a) => a.politica.nivelObjetivo !== undefined);
    const urgencia = { negativo: 0, agotado: 0, pedir: 1, bien: 2, sin_contar: 3 };
    conPlan.sort((a, b) => urgencia[a.situacion] - urgencia[b.situacion] || a.clase.localeCompare(b.clase) || b.politica.media - a.politica.media);
    const reglas = S.reglasDeDemanda(datos, stock);
    const cantidades = new Map();
    const extra = selector([{ valor: '', texto: 'Agregar otra pieza…' }, ...lista.filter((a) => !conPlan.includes(a)).map((a) => ({ valor: a.clave, texto: a.nombre }))], '', { 'aria-label': 'Agregar otra pieza', onchange: (e) => { const a = lista.find((x) => x.clave === e.target.value); if (a) { tabla.append(fila(a)); e.target.selectedOptions[0].remove(); e.target.value = ''; } } });
    const tabla = h('tbody', {});
    const fila = (a) => {
      const p = a.politica;
      const conPlan2 = p.nivelObjetivo !== undefined;
      const entrada = h('input', { type: 'text', inputmode: 'numeric', class: 'campo-cantidad', value: a.aPedir ? String(a.aPedir) : '', disabled: !puede, 'aria-label': `Piezas a pedir de ${a.nombre}` });
      cantidades.set(a.clave, { articulo: a, entrada });
      return h('tr', {}, h('td', {}, h('strong', {}, a.nombre), a.codigo ? h('div', { class: 'texto-chico' }, a.codigo) : null), h('td', {}, a.clase), h('td', {}, conPlan2 ? textoSemanas(p.cadaSemanas) : '—'), h('td', { class: 'numero' }, conPlan2 ? n(p.envioPromedio) : '—'),
        h('td', { class: 'numero' }, n(a.existencia)), h('td', { class: 'numero' }, a.enCamino ? n(a.enCamino) : ''), h('td', { class: 'numero' }, conPlan2 ? n(p.nivelObjetivo) : '—'), h('td', {}, entrada), h('td', { class: 'texto-chico' }, a.existencia === null ? 'falta contar' : textoPolitica(p)));
    };
    tabla.append(...conPlan.map(fila));
    const pendientes = stock.pedidos.filter((p) => p.estado === 'pedido');
    const cerrados = stock.pedidos.filter((p) => p.estado !== 'pedido').slice(-10).reverse();
    const faltan = lista.filter((a) => a.politica.estado === 'faltan_semanas').length;
    return [
      ...pendientes.map(cajaDePedido),
      h('h2', {}, 'Qué tiene que mandar el láser'),
      h('p', { class: 'texto-chico' }, `"Cada cuánto" y "cuánto por envío" salen de la demanda, del plazo del láser (${reglas.plazoLaserDiasHabiles} días hábiles) y de la clase de la pieza. "Pedir ahora" completa hasta el nivel objetivo descontando lo que hay y lo que está en camino.`),
      conPlan.length ? null : h('p', { class: 'aviso-caja' }, `Todavía no se puede calcular: hacen falta ${reglas.semanasMinimo} semanas de notas emitidas, o una planilla con la demanda. Mientras tanto podés armar un pedido a mano.`),
      h('div', { class: 'tabla-desplazable' }, h('table', { class: 'tabla-notas tabla-stock' }, h('thead', {}, h('tr', {}, ['Pieza', 'Clase', 'Cada cuánto', 'Por envío', 'Hay', 'En camino', 'Nivel objetivo', 'Pedir ahora', 'Cálculo'].map((t) => h('th', {}, t)))), tabla)),
      conPlan.length && faltan ? h('p', { class: 'texto-chico' }, `Otras ${faltan} piezas todavía no tienen historia para calcular.`) : null,
      puede ? h('div', { class: 'barra-botones' }, extra, h('button', { type: 'button', class: 'boton principal', onclick: async () => {
        const lineas = [...cantidades.values()].filter(({ entrada }) => entrada.value.trim()).map(({ articulo: a, entrada }) => ({ clave: a.clave, nombre: a.nombre, codigo: a.codigo || null, cantidad: entrada.value }));
        if (await cambiar((e) => S.pedirAlLaser(e, lineas, datos), 'Pedido hecho')) window.location.hash = `#pedido-laser/${stock.pedidos.at(-1).id}`;
      } }, 'Hacer el pedido')) : null,
      cerrados.length ? h('details', { class: 'plegable' }, h('summary', {}, 'Pedidos anteriores'), h('ul', {}, cerrados.map((p) => h('li', {}, h('a', { href: `#pedido-laser/${p.id}` }, `Pedido Nº ${p.numero}`), ` del ${fechaDia(p.fecha)}, ${p.estado}${p.recibido ? ` el ${fechaDia(p.recibido)}` : ''}`)))) : null,
    ];
  }

  function cajaDePedido(pedido) {
    const entradas = new Map(pedido.lineas.map((l) => [l.clave, h('input', { type: 'text', inputmode: 'numeric', class: 'campo-cantidad', value: String(l.cantidad), 'aria-label': `Llegaron de ${l.nombre}` })]));
    const atrasado = pedido.llega < hoyIso();
    return h('div', { class: `aviso-caja caja-pedido${atrasado ? ' error-caja' : ''}` },
      h('strong', {}, `Pedido Nº ${pedido.numero} en camino. `), `Pedido el ${fechaDia(pedido.fecha)}, ${atrasado ? 'tenía que llegar' : 'llega'} el ${fechaDia(pedido.llega)}. `, h('a', { href: `#pedido-laser/${pedido.id}` }, 'Ver e imprimir'),
      puede ? h('details', { class: 'plegable' }, h('summary', {}, 'Llegó: cargar lo recibido'),
        pedido.lineas.map((l) => h('label', { class: 'fila-recibir' }, h('span', {}, l.nombre), entradas.get(l.clave), h('span', { class: 'texto-chico' }, `de ${n(l.cantidad)}`))),
        h('div', { class: 'barra-botones' },
          h('button', { type: 'button', class: 'boton principal', onclick: () => {
            for (const [clave, campo] of entradas) if (!(leerNumero(campo.value) >= 0)) { mostrarAviso(`Revisá la cantidad de ${pedido.lineas.find((l) => l.clave === clave).nombre}`, 'error'); return; }
            cambiar((e) => S.recibirPedido(e, pedido.id, Object.fromEntries([...entradas].map(([k, c]) => [k, c.value])), quien), 'Entró al stock');
          } }, 'Entrar al stock'),
          h('button', { type: 'button', class: 'boton peligro', onclick: () => { if (confirmar(`¿Anular el pedido Nº ${pedido.numero}?`)) cambiar((e) => S.anularPedido(e, pedido.id), 'Pedido anulado'); } }, 'Anular'))) : null);
  }

  // ---------- parámetros ----------

  function dibujarParametros() {
    const reglas = S.reglasDeDemanda(datos, stock);
    const numero = (valor, atributos = {}) => h('input', { type: 'text', inputmode: 'decimal', class: 'campo-cantidad', disabled: !puede, value: valor ?? '', ...atributos });
    const clases = ['A', 'B', 'C'];
    const nivel = Object.fromEntries(clases.map((c) => [c, numero(formatearCorto(reglas.nivelServicio[c] * 100), { 'aria-label': `Nivel de servicio clase ${c}` })]));
    const semanas = Object.fromEntries(clases.map((c) => [c, numero(formatearCorto(reglas.semanasEntreEnvios[c]), { 'aria-label': `Semanas entre envíos clase ${c}` })]));
    const plazoLaser = numero(reglas.plazoLaserDiasHabiles);
    const plazoChapa = numero(reglas.plazoChapaDiasHabiles, { placeholder: 'falta' });
    const leerEntre = (campo, minimo, maximo, texto) => { const v = leerNumero(campo.value); if (!(v >= minimo && v <= maximo)) throw new Error(`${texto}: tiene que ser un número entre ${minimo} y ${maximo}`); return v; };
    const guardar = () => cambiar((e) => ({ ...e, parametros: { ...e.parametros,
      nivelServicio: Object.fromEntries(clases.map((c) => [c, leerEntre(nivel[c], 50, 99.9, `Nivel de servicio ${c}`) / 100])),
      semanasEntreEnvios: Object.fromEntries(clases.map((c) => [c, leerEntre(semanas[c], 1, 26, `Semanas entre envíos ${c}`)])),
      plazoLaserDiasHabiles: leerEntre(plazoLaser, 0, 120, 'Plazo del láser'),
      plazoChapaDiasHabiles: plazoChapa.value.trim() ? leerEntre(plazoChapa, 0, 120, 'Plazo de la chapa') : null } }), 'Parámetros guardados');
    return [
      h('p', {}, `El stock se lleva desde el ${fechaCorta(stock.inicio)}. Las notas anteriores no descuentan, pero cuentan para la demanda.`),
      h('table', { class: 'tabla-notas tabla-parametros' }, h('thead', {}, h('tr', {}, h('th', {}, 'Clase'), h('th', {}, 'Que no falte en (%)'), h('th', {}, 'Un envío cada (semanas)'))),
        h('tbody', {}, clases.map((c) => h('tr', {}, h('td', {}, h('strong', {}, c), ' ', h('span', { class: 'texto-chico' }, datos.stock.familias.filter((f) => f.clase === c).map((f) => f.nombre.split(',')[0]).join(', '))), h('td', {}, nivel[c]), h('td', {}, semanas[c]))))),
      h('div', { class: 'fila-campos' },
        h('label', { class: 'campo-parametro' }, h('span', {}, 'Plazo del láser (días hábiles)'), plazoLaser),
        h('label', { class: 'campo-parametro' }, h('span', {}, 'Plazo del proveedor de chapa (días hábiles)'), plazoChapa),
        puede ? h('button', { type: 'button', class: 'boton principal', onclick: guardar }, 'Guardar') : null),
      h('p', { class: 'etiqueta-supuesto' }, 'Los porcentajes y las semanas por clase son un punto de partida: los tiene que confirmar la empresa.'),
      h('h2', {}, 'Cómo se calcula'),
      h('ul', {}, [
        'Por semana: promedio de las últimas semanas completas, contando las que no tuvieron pedidos.',
        'Stock de seguridad = z × √((semanas entre envíos + plazo) × desvío²). z sale del porcentaje: 95 % → 1,645.',
        'Pedir cuando queden = demanda × plazo + seguridad.',
        'Nivel objetivo = demanda × (semanas entre envíos + plazo) + seguridad. Cada envío completa hasta ahí.',
        `Con menos de ${reglas.semanasMinimo} semanas no se calcula; hasta ${reglas.semanasFirme} es provisorio.`,
      ].map((t) => h('li', {}, t))),
    ];
  }

  contenedor.replaceChildren(h('div', { class: 'titulo-pantalla' }, h('h1', {}, 'Stock'), h('span', { class: 'texto-chico' }, puede ? 'Cada nota emitida descuenta sola' : 'Solo para mirar: lo carga el jefe de producción')), barra, cuerpo);
  await mostrar(actual);
  return () => {};
}
