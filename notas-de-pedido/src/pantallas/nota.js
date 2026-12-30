// =============================================================
// nota.js
// Pantalla de la nota de pedido:
// - encabezado: origen, NP (se asigna al EMITIR), fecha, factura y cliente;
// - fecha de entrega y prioridad (las usa producción) y la vista 3D de la nota;
// - renglones (tarjetas con miniatura, descripción, código, piezas y cantidad de chapas);
// - agregar / editar / duplicar / eliminar piezas;
// - guardado automático del borrador cada pocos segundos;
// - emitir: valida todo, asigna el número y abre la impresión.
// =============================================================

import { limpiarCodigoManual } from '../logica/codigos.js';
import { h, selector, ayuda, mostrarAviso, confirmar } from './util.js';
import { estado, ir, sucursalActual } from './estado.js';
import { listaEmpresas, localDeRetiro, empresaDeSucursal, empresaDeNota, sucursalesDeEmpresa, repartoPorPlanta } from '../logica/empresas.js';
import { abrirAsistente } from './asistente.js';
import * as almacenamiento from '../datos/almacenamiento.js';
import { calcularRenglon } from '../logica/calculoRenglon.js';
import { fotoDelCalculo, mostrar3d, medidasDibujables, OPCIONES_3D_NOTA } from '../logica/fotoCalculo.js';
import { cantidadDeLaNota, explicarDiferencia } from '../logica/chapas.js';
import { PRIORIDADES } from '../logica/produccion.js';
import { tiempoDeRenglon, tiempoDeNota, textoDeTiempo } from '../logica/tiemposRenglon.js';
import { cargarModelo } from './contextoProduccion.js';
import { validarNota, faltantesDeNota, avisosDeNota } from '../logica/validaciones.js';
import { numeroOTexto, textoDeCantidad } from '../logica/numeros.js';
import { diaDe } from '../logica/produccion.js';
import { registrarUso, clientesConocidos } from '../logica/preferencias.js';
import { siguienteNumeroNP } from '../logica/numeracion.js';
import { fechaEntregaDe } from '../logica/produccion.js';
import { formatearCorto, leerNumero } from '../logica/numeros.js';
import { duplicarRenglon, datosParaRepetir, buscarPlantilla } from '../logica/renglones.js';
import { panelDeStock } from './panelStock.js';
import { registrarAtajos, etiquetaAtajo } from './atajos.js';
import { svgDelPerfil } from '../vistas2d/perfilSvg.js';
import { svgDeEspecial } from '../vistas2d/especialSvg.js';
import { abrirCroquis } from './croquis.js';
import { svgDelCroquis } from '../vistas2d/croquisSvg.js';
import { llevaDibujo, tieneCroquis, pideDibujo } from '../logica/dibujo.js';
import { tieneTaller } from '../logica/taller.js';
import { svgDelTaller } from '../vistas2d/tallerSvg.js';
import { abrirTaller } from './taller.js';
import { pasaPorLaser, destinoDespuesDelLaser, fechaListoDelLaser } from '../logica/laser.js';
import { cargar3d } from '../vistas3d/cargar3d.js';

/**
 * @param {HTMLElement} contenedor
 * @param {string} notaId  id de la nota o "nueva"
 * @returns {Promise<() => void>} función para limpiar al salir de la pantalla
 */
/** 'aaaa-mm-dd' → 'dd/mm'. */
const fechaCortaDia = (dia) => { const [, m, d] = String(dia).split('-'); return `${d}/${m}`; };

export async function pantallaNota(contenedor, notaId) {
  const { datos } = estado;
  let nota;
  let guardadaAlgunaVez = true;

  if (notaId === 'nueva' || notaId.startsWith('repetir-')) {
    nota = await almacenamiento.crearNotaVacia({
      sucursalId: estado.sesion.sucursalHoyId, vendedorId: estado.sesion.vendedorId,
      empresaId: empresaDeSucursal(datos, estado.sesion.sucursalHoyId)?.id || null,
    });
    guardadaAlgunaVez = false;
    if (notaId.startsWith('repetir-')) {
      // "Lo mismo que la vez pasada": cliente y piezas de otra nota, en una nota nueva (la original no se toca).
      const original = await almacenamiento.leerNota(notaId.slice('repetir-'.length));
      if (original && empresaDeNota(original, datos)?.id !== nota.empresaId) {
        // No se copian clientes ni pedidos de otra empresa del grupo (se llega solo escribiendo la dirección a mano).
        mostrarAviso('Esa nota es de otra empresa del grupo: no se puede repetir desde acá.', 'error', 8);
      } else if (!original) {
        mostrarAviso('No se encontró la nota para repetir: se abrió una nota nueva vacía.', 'info', 8);
      } else if (original) {
        Object.assign(nota, datosParaRepetir(original));
        mostrarAviso(`Se copiaron ${nota.renglones.length} pieza(s) de la nota ${original.numero ?? 'en borrador'} de ${original.cliente || 'sin cliente'}. Revisá cantidades y cargá la factura nueva.`, 'ok', 8);
      }
    }
  } else {
    nota = await almacenamiento.leerNota(notaId);
    if (!nota) {
      contenedor.replaceChildren(h('p', { class: 'aviso-caja' }, 'No se encontró la nota.'), h('a', { href: '#inicio', class: 'boton' }, 'Volver al inicio'));
      return () => {};
    }
    if (nota.estado === 'emitida') {
      ir(`#imprimir/${nota.id}`);
      return () => {};
    }
  }

  let hayCambios = false;
  let asistenteAbierto = null;
  let confirmando = false;   // está abierta la confirmación de emitir
  let emitiendo = false;     // evita emitir dos veces con doble clic
  // Lo que se recuerda del vendedor (último material, piezas recientes…) y los clientes de notas anteriores.
  let preferencias = await almacenamiento.leerPreferencias(estado.sesion.vendedorId);
  const todasLasNotas = await almacenamiento.listarNotas({});
  const clientes = clientesConocidos(todasLasNotas.filter((n) => empresaDeNota(n, datos)?.id === empresaDeSucursal(datos, estado.sesion.sucursalHoyId)?.id));
  // Modelo de tiempos (con los parámetros que haya cambiado el jefe), para mostrar el tiempo estándar.
  const { modelo } = await cargarModelo();
  const contadores = await almacenamiento.leerContadores(datos.sucursales);
  const totalTiempo = h('span', { class: 'texto-chico' });

  // ---------- guardado ----------

  async function guardar(silencioso = true) {
    try {
      nota = await almacenamiento.guardarBorrador(nota);
      hayCambios = false;
      if (!guardadaAlgunaVez) {
        guardadaAlgunaVez = true;
        // Cambiamos la dirección a la de esta nota sin recargar la pantalla.
        history.replaceState(null, '', `#nota/${nota.id}`);
      }
      estadoGuardado.textContent = `Guardado ${new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`;
      if (!silencioso) mostrarAviso('Borrador guardado', 'ok');
    } catch (error) {
      if (error.message === almacenamiento.ERROR_NOTA_EMITIDA || error.message === almacenamiento.ERROR_NOTA_CAMBIADA) {
        bloquearPorOtraVentana(error.message);
        return;
      }
      mostrarAviso(`No se pudo guardar: ${error.message}`, 'error', 8);
    }
  }

  /**
   * La nota se emitió o se cambió en otra ventana: se deja de guardar (para no pisar nada) y se
   * explica una sola vez qué pasó y qué hacer, en vez de repetir el error cada 5 segundos.
   */
  let bloqueada = false;
  function bloquearPorOtraVentana(motivo) {
    if (bloqueada) return;
    bloqueada = true;
    hayCambios = false;
    clearInterval(intervalo);
    asistenteAbierto?.cerrar();
    const emitida = motivo === almacenamiento.ERROR_NOTA_EMITIDA;
    estadoGuardado.textContent = 'No se guardó: abierta en otra ventana';
    zonaRecuperar.replaceChildren(h('div', { class: 'aviso-caja error-caja', role: 'alert' },
      h('strong', {}, emitida ? 'Esta nota ya se emitió en otra ventana o pestaña. ' : 'Esta nota se cambió en otra ventana o pestaña. '),
      'Lo que cambiaste acá en los últimos segundos no se guardó, para no pisar lo de la otra ventana. ',
      emitida
        ? h('a', { class: 'boton principal', href: `#imprimir/${nota.id}` }, 'Ver la nota emitida')
        : h('button', { type: 'button', class: 'boton principal', onclick: () => { window.dispatchEvent(new HashChangeEvent('hashchange')); } }, 'Abrir la versión guardada')));
    contenedor.querySelectorAll('.encabezado-nota input, .encabezado-nota select, .lista-renglones button, .lista-renglones input, .barra-final button').forEach((x) => { x.disabled = true; });
    zonaRecuperar.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function marcarCambio() {
    if (bloqueada) return;
    hayCambios = true;
    estadoGuardado.textContent = 'Cambios sin guardar…';
    actualizarGuia();
    // Si estaba abierta la confirmación de emitir, cualquier cambio la cierra: hay que volver a revisar.
    if (confirmando) { zonaErrores.replaceChildren(); confirmando = false; }
  }

  const intervalo = setInterval(() => { if (hayCambios) guardar(); }, (datos.config.autoguardadoSegundos || 5) * 1000);
  const guardarAlSalir = () => { if (hayCambios) guardar(); };
  window.addEventListener('beforeunload', guardarAlSalir);
  document.addEventListener('visibilitychange', guardarAlSalir);

  // ---------- encabezado ----------

  const estadoGuardado = h('span', { class: 'estado-guardado texto-chico' }, guardadaAlgunaVez ? 'Borrador' : 'Nota nueva (todavía sin guardar)');
  // Cliente con sugerencias de notas anteriores (se puede escribir uno nuevo igual).
  const listaClientes = h('datalist', { id: 'clientes-conocidos' }, clientes.map((nombre) => h('option', { value: nombre })));
  const campoCliente = h('input', {
    type: 'text', value: nota.cliente, placeholder: 'Nombre del cliente', autocomplete: 'off', list: 'clientes-conocidos', maxlength: 120,
    oninput: (e) => { nota.cliente = e.target.value; marcarCambio(); quitarError('cliente'); },
  });
  const campoFactura = h('input', {
    type: 'text', value: nota.factura, placeholder: 'Pegá el número de factura', autocomplete: 'off', inputmode: 'text', maxlength: 40,
    oninput: (e) => { nota.factura = e.target.value.trim(); marcarCambio(); quitarError('factura'); },
  });
  const botonPegar = navigator.clipboard?.readText
    ? h('button', {
      type: 'button', class: 'boton chico',
      onclick: async () => {
        try {
          const texto = (await navigator.clipboard.readText()).trim();
          if (texto) { campoFactura.value = texto.slice(0, 40); nota.factura = campoFactura.value; marcarCambio(); quitarError('factura'); }
        } catch { mostrarAviso('El navegador no dejó leer el portapapeles: pegalo con Ctrl+V', 'info'); }
      },
    }, 'Pegar')
    : null;
  // Origen = empresa + sucursal. La empresa es la del vendedor; se elige entre SUS sucursales.
  const empresa = empresaDeNota(nota, datos);
  nota.empresaId ??= empresa?.id || null;
  // El que importa es el local donde RETIRA el cliente (se le pregunta): va a la vista y no viene elegido.
  // Donde se tomó el pedido solo define el número: queda en las opciones plegadas.
  const locales = [empresa, ...listaEmpresas(datos).filter((e) => e.id !== empresa?.id)].filter(Boolean);
  const selectorRetiro = h('select', {
    'aria-label': 'Local donde retira el cliente',
    onchange: (e) => { nota.retiroId = e.target.value || null; marcarCambio(); quitarError('retiroId'); dibujarRenglones(); },
  }, h('option', { value: '' }, '¿Dónde lo retira?'),
  locales.map((e) => h('optgroup', { label: e.nombre }, sucursalesDeEmpresa(datos, e.id).map((s) => h('option', { value: s.id, selected: s.id === nota.retiroId }, s.nombre)))));
  const selectorOrigen = selector(sucursalesDeEmpresa(datos, empresa?.id).map((s) => ({ valor: s.id, texto: s.nombre })), nota.sucursalId, {
    'aria-label': 'Sucursal donde se toma el pedido',
    onchange: (e) => { nota.sucursalId = e.target.value; marcarCambio(); actualizarResumenOpciones(); },
  });

  const campoEntrega = h('input', {
    type: 'date', value: nota.fechaEntrega || '', 'aria-label': 'Fecha de entrega',
    onchange: (e) => { nota.fechaEntrega = e.target.value || null; marcarCambio(); },
  });
  const selectorPrioridad = selector(PRIORIDADES, nota.prioridad || 'normal', {
    'aria-label': 'Prioridad',
    onchange: (e) => { nota.prioridad = e.target.value; marcarCambio(); },
  });
  const selector3d = selector(OPCIONES_3D_NOTA, nota.mostrar3d || 'auto', {
    'aria-label': 'Vista 3D de la nota',
    onchange: (e) => { nota.mostrar3d = e.target.value; marcarCambio(); dibujarRenglones(); },
  });

  /** Resumen de lo que hay en "Entrega, prioridad e imagen 3D" (se ve aunque esté plegado). */
  const resumenOpciones = h('summary', {});
  function actualizarResumenOpciones() {
    const [a, m, d] = String(fechaEntregaDe(nota, datos.produccion, datos)).split('-');
    const conLaser = nota.renglones.some(pasaPorLaser);
    resumenOpciones.textContent = `Entrega ${d}/${m}/${a}${nota.fechaEntrega ? '' : (conLaser ? ' (automática, con la demora del láser)' : ' (automática)')} · ${nota.prioridad === 'urgente' ? 'URGENTE' : 'prioridad normal'} · ${OPCIONES_3D_NOTA.find((o) => o.valor === (nota.mostrar3d || 'auto'))?.texto || ''} · tomado en ${datos.sucursales.find((s) => s.id === nota.sucursalId)?.nombre || '—'}`;
  }
  for (const control of [campoEntrega, selectorPrioridad, selector3d]) control.addEventListener('change', actualizarResumenOpciones);
  actualizarResumenOpciones();

  const encabezado = h('section', { class: 'encabezado-nota panel' },
    listaClientes,
    h('div', { class: 'fila-campos' },
      h('label', { class: 'campo-parametro ancho', 'data-campo': 'cliente' }, h('span', {}, 'Cliente *'), campoCliente),
      h('label', { class: 'campo-parametro', 'data-campo': 'factura' }, h('span', {}, 'Factura Nº *'), h('span', { class: 'campo-con-atajos' }, campoFactura, botonPegar)),
      h('label', { class: 'campo-parametro', 'data-campo': 'retiroId' }, h('span', {}, 'Retira en *'), selectorRetiro)),
    // Lo que casi siempre queda como está: plegado, con su valor a la vista.
    h('details', { class: 'plegable', open: Boolean(nota.fechaEntrega) || nota.prioridad === 'urgente' },
      resumenOpciones,
      h('div', { class: 'fila-campos' },
        h('label', { class: 'campo-parametro' }, h('span', {}, 'Fecha de entrega'), campoEntrega),
        h('label', { class: 'campo-parametro' }, h('span', {}, 'Prioridad'), selectorPrioridad),
        h('label', { class: 'campo-parametro' }, h('span', {}, 'Imagen 3D'), selector3d),
        h('label', { class: 'campo-parametro', 'data-campo': 'sucursalId' }, h('span', {}, `Tomado en · ${empresa?.nombreCorto || ''}`), selectorOrigen))),
    estadoGuardado);

  /** Marca un campo del encabezado con lo que le falta (y lo desmarca al corregirlo). */
  function marcarError(campo, mensaje) {
    const lugar = encabezado.querySelector(`[data-campo="${campo}"]`);
    if (!lugar || lugar.classList.contains('campo-con-error')) return;
    lugar.classList.add('campo-con-error');
    lugar.append(h('span', { class: 'error-campo', role: 'alert' }, mensaje));
  }
  // ---------- guía de pasos: qué está listo y qué falta para emitir ----------

  const guia = h('ol', { class: 'guia-nota', 'aria-label': 'Pasos de la nota' });
  let resultadosDeHoy = [];
  function actualizarGuia() {
    const faltan = faltantesDeNota(nota, resultadosDeHoy);
    const datosQueFaltan = faltan.filter((f) => f.donde === 'encabezado');
    const conError = new Set(faltan.filter((f) => f.donde === 'renglon').map((f) => f.numero));
    const n = nota.renglones.length;
    const NOMBRES = { cliente: 'cliente', factura: 'factura', retiroId: 'dónde retira', sucursalId: 'sucursal' };
    const pasos = [
      { titulo: 'Datos del pedido', listo: !datosQueFaltan.length, detalle: datosQueFaltan.length ? `Falta ${Object.keys(NOMBRES).filter((c) => datosQueFaltan.some((f) => f.campo === c)).map((c) => NOMBRES[c]).join(', ')}` : 'Completos',
        ir: () => encabezado.querySelector(`[data-campo="${Object.keys(NOMBRES).find((c) => datosQueFaltan.some((f) => f.campo === c)) || 'cliente'}"]`)?.querySelector('input, select')?.focus() },
      { titulo: 'Piezas', listo: n > 0 && !conError.size, detalle: !n ? 'Agregá la primera' : conError.size ? `Revisá ${conError.size === 1 ? 'el renglón' : 'los renglones'} ${[...conError].join(', ')}` : `${n} ${n === 1 ? 'cargada' : 'cargadas'}`,
        ir: () => { if (!n) abrir(null); else if (conError.size) editarRenglon(nota.renglones[[...conError][0] - 1]); else listaRenglones.scrollIntoView({ block: 'center' }); } },
      { titulo: 'Emitir e imprimir', listo: false, detalle: faltan.length ? 'Cuando esté lo anterior' : 'Lista para emitir', ir: () => emitir() },
    ];
    const actual = pasos.findIndex((p) => !p.listo);
    // Se cambia solo lo que cambió: así el foco no se pierde y la animación marca el paso que se completó.
    pasos.forEach((p, i) => {
      let li = guia.children[i];
      if (!li) {
        li = h('li', {}, h('button', { type: 'button', class: 'paso-nota', 'data-paso': i + 1 }, h('span', { class: 'paso-numero' }), h('span', { class: 'paso-textos' }, h('strong', {}, p.titulo), h('span', { class: 'paso-detalle' }))));
        guia.append(li);
      }
      li.className = p.listo ? 'listo' : (i === actual ? 'actual' : '');
      if (i === actual) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
      li.querySelector('.paso-numero').textContent = p.listo ? '✓' : i + 1;
      li.querySelector('.paso-detalle').textContent = p.detalle;
      li.firstChild.onclick = p.ir;
    });
  }

  function quitarError(campo) {
    const lugar = encabezado.querySelector(`[data-campo="${campo}"]`);
    lugar?.classList.remove('campo-con-error');
    lugar?.querySelector('.error-campo')?.remove();
  }

  // ---------- renglones ----------

  const listaRenglones = h('div', { class: 'lista-renglones' });
  const zonaErrores = h('div', { class: 'zona-errores', 'aria-live': 'polite' });
  const zonaRecuperar = h('div');

  function numeroDeRenglon(id) {
    return nota.renglones.findIndex((r) => r.id === id) + 1;
  }

  // Qué saldría del depósito si se emitiera ahora (chapas, recortes y cortes láser).
  const stock = await almacenamiento.leerStock(datos).catch(() => null);
  const zonaStock = h('div');
  const dibujarStock = () => zonaStock.replaceChildren(...[stock && panelDeStock(nota, datos, stock)].filter(Boolean));

  let yaVistos = null; // renglones que ya estaban dibujados
  function dibujarRenglones() {
    actualizarResumenOpciones();
    dibujarStock();
    listaRenglones.replaceChildren();
    if (!nota.renglones.length) {
      listaRenglones.append(h('p', { class: 'vacio' }, 'Todavía no hay piezas. Tocá "Agregar pieza".'));
    }
    const tiempoTotal = tiempoDeNota(nota, datos, modelo);
    // Si la nota tiene renglones de más de una planta, se avisa cómo se reparte (lo hace sola).
    const reparto = repartoPorPlanta(nota, datos);
    const textoReparto = reparto.length > 1 ? ` · Se reparte sola: ${reparto.map((g) => `${g.nombre} (renglón ${g.renglones.map((n) => n + 1).join(', ')})`).join(' · ')}` : '';
    // El tiempo total es un dato de producción: queda como texto chico (el de cada pieza está en "ver cálculo").
    totalTiempo.textContent = nota.renglones.length ? `Fabricación estimada: ${textoDeTiempo(tiempoTotal.totalEstandarS)}${textoReparto}` : '';
    resultadosDeHoy = [];
    nota.renglones.forEach((renglon, i) => {
      const r = calcularRenglon(renglon, datos);
      resultadosDeHoy.push(r);
      const tiempo = tiempoDeRenglon(renglon, datos, modelo, r);
      const cantidad = cantidadDeLaNota(renglon, r, datos.config);
      const diferencia = explicarDiferencia(renglon, r, datos.config);
      // Sin medidas válidas no se intenta la foto 3D (queda el 2D).
      const con3d = mostrar3d(renglon, nota, datos) && medidasDibujables(renglon, r);
      // Lo estándar va sin dibujo (como en el talonario); el croquis a mano, si hay, se ve en la tarjeta.
      let miniatura = null;
      if (tieneTaller(renglon)) {
        miniatura = h('div', { class: 'miniatura-renglon', html: svgDelTaller(renglon.taller, { chico: true }) });
      } else if (tieneCroquis(renglon)) {
        miniatura = h('div', { class: 'miniatura-renglon', html: svgDelCroquis(renglon.croquis, { ancho: 200, recortar: true }) });
      } else if (llevaDibujo(renglon, datos.catalogo) && !renglon.sinDibujo && renglon.generador3d !== 'articulo') {
        miniatura = h('div', { class: 'miniatura-renglon', 'data-renglon': renglon.id, 'data-con3d': con3d ? 'si' : 'no',
          html: renglon.tipoPieza === 'plegada' || renglon.usaPerfil
            ? svgDelPerfil(renglon.perfil, { config: datos.config, ancho: 200, alto: 140, miniatura: true, ladoPintura: renglon.terminacion === 'P' ? renglon.ladoPintura : null })
            : svgDeEspecial(renglon) });
      }
      // Tocar el dibujo abre lo que se dibujó: el tablero o la pieza.
      if (miniatura) {
        const abrirDibujo = () => (tieneTaller(renglon) ? disenarRenglon(renglon, r.descripcion) : tieneCroquis(renglon) ? dibujarRenglon(renglon, r.descripcion) : editarRenglon(renglon));
        miniatura.classList.add('se-toca');
        miniatura.title = 'Tocá para corregir el dibujo';
        miniatura.addEventListener('click', abrirDibujo);
      }
      // Cantidad editable en la tarjeta: cambiarla no obliga a abrir la pieza.
      const campoCantidad = h('input', {
        type: 'text', inputmode: renglon.cantidadDecimal ? 'decimal' : 'numeric', class: 'campo-cantidad', 'aria-label': `Cantidad del renglón ${i + 1}`,
        value: textoDeCantidad(renglon.cantidad),
        onfocus: (e) => e.target.select(),
        onchange: (e) => { renglon.cantidad = numeroOTexto(e.target.value); marcarCambio(); dibujarRenglones(); },
      });
      // El código sale solo y se puede cambiar hasta emitir; borrándolo vuelve el automático.
      const campoDeCodigo = (valor, automatico, etiqueta, alCambiar) => h('input', {
        type: 'text', class: 'campo-codigo', value: valor || '', placeholder: 'sale solo', maxlength: 24, autocomplete: 'off', spellcheck: false, 'aria-label': etiqueta,
        title: `Se puede cambiar antes de emitir. Vacío = automático${automatico ? ` (${automatico})` : ''}`,
        onfocus: (e) => e.target.select(),
        onkeydown: (e) => { if (e.key === 'Enter' && !e.ctrlKey) e.target.blur(); },
        onchange: (e) => { const escrito = limpiarCodigoManual(e.target.value); alCambiar(escrito === automatico ? '' : escrito); marcarCambio(); dibujarRenglones(); },
      });
      const campoCodigo = campoDeCodigo(r.codigo.codigo, r.codigoAutomatico, `Código del renglón ${i + 1}`, (escrito) => { renglon.codigoManual = escrito; });
      listaRenglones.append(h('article', { class: `tarjeta-renglon${r.errores.length ? ' con-error' : ''}${miniatura ? '' : ' sin-miniatura'}`, 'data-renglon': renglon.id },
        h('div', { class: 'numero-renglon' }, String(i + 1)),
        miniatura,
        h('div', { class: 'datos-renglon' },
          h('div', { class: 'descripcion-renglon' }, r.descripcion),
          h('div', { class: 'linea-renglon' }, h('label', { class: 'campo-en-linea' }, 'Código', campoCodigo),
            r.codigo.manual ? h('span', { class: 'texto-chico' }, `a mano${r.codigoAutomatico ? ` (automático: ${r.codigoAutomatico})` : ''}`) : (r.codigo.generico ? h('span', { class: 'texto-chico' }, 'genérico') : null),
            r.codigosAdicionales.map((c) => h('label', { class: 'campo-en-linea codigo-extra', title: c.descripcion }, '+', campoDeCodigo(c.codigo, c.automatico, `Código de ${c.descripcion}`, (escrito) => { renglon.codigosExtraManual = { ...renglon.codigosExtraManual, [c.automatico]: escrito }; }), `x${c.cantidad}`)),
            ' · ', h('label', { class: 'campo-en-linea' }, cantidad.unidad === 'chapas' ? 'Piezas' : 'Cantidad', campoCantidad),
            cantidad.unidad === 'chapas' ? [' = ', h('strong', {}, `${cantidad.texto} chapa(s)`)] : (cantidad.abreviatura !== 'u.' ? ` ${cantidad.abreviatura}` : '')),
          // Datos de producción y del cálculo: a un toque, no encima de lo que el vendedor controla.
          h('details', { class: 'texto-chico ver-calculo' }, h('summary', {}, 'ver cálculo'),
            h('div', {}, r.porUnidad ? 'Se cotiza por unidad.' : `Desarrollo ${formatearCorto(r.desarrolloCm ?? 0, 1)} cm (${r.formulaDesarrollo}) · banda ${r.banda.nombre}`),
            cantidad.unidad === 'chapas' ? h('div', {}, `Cantidad de chapas: ${cantidad.regla} = ${cantidad.texto}`) : null,
            h('div', {}, 'Tiempo estándar de fabricación: ', tiempo.fuente === 'error' ? `sin calcular (${tiempo.estado})` : `${textoDeTiempo(tiempo.totalEstandarS)} (preparación ${textoDeTiempo(tiempo.setupEstandarS)} + ${textoDeTiempo(tiempo.piezaEstandarS)} por pieza)`),
            diferencia && Math.abs(diferencia.diferencia) >= 0.005 ? h('div', {}, 'Consumo físico estimado (no cambia la cantidad): ', diferencia.texto) : null),
          r.errores.length ? h('div', { class: 'error' }, h('strong', {}, 'Falta: '), r.errores.slice(0, 2).join(' · '), r.errores.length > 2 ? ` (y ${r.errores.length - 2} más)` : '', ' ',
            h('button', { type: 'button', class: 'boton chico', onclick: () => editarRenglon(renglon) }, 'Corregir')) : null,
          r.avisos.length ? h('div', { class: 'aviso' }, h('strong', {}, 'Aviso: '), r.avisos.join(' · ')) : null,
          pasaPorLaser(renglon) ? h('div', { class: 'linea-laser' }, h('strong', {}, 'Láser: '), `orden de producción para láser (${datos.config.laser?.demoraDiasHabiles ?? 5} días hábiles, listo el ${fechaCortaDia(fechaListoDelLaser(nota, datos))}) · después va a ${destinoDespuesDelLaser(renglon, nota, datos).nombre}`) : null),
        h('div', { class: 'acciones-renglon' },
          h('button', { type: 'button', class: 'boton', onclick: () => editarRenglon(renglon) }, 'Editar'),
          tieneTaller(renglon) ? h('button', { type: 'button', class: 'boton', 'data-accion': 'disenar-renglon', onclick: () => disenarRenglon(renglon, r.descripcion) }, 'Corregir diseño') : null,
          tieneCroquis(renglon) || !tieneTaller(renglon) && pideDibujo(buscarPlantilla(datos.catalogo, renglon.plantillaId))
            ? h('button', { type: 'button', class: `boton${tieneCroquis(renglon) ? '' : ' principal'}`, 'data-accion': 'dibujar-renglon', onclick: () => dibujarRenglon(renglon, r.descripcion) }, tieneCroquis(renglon) ? 'Corregir dibujo' : 'Dibujar') : null,
          h('button', { type: 'button', class: 'boton', onclick: () => duplicar(renglon) }, 'Duplicar'),
          renglon.sinDibujo ? null : h('button', {
            type: 'button', class: `boton chico${con3d ? ' elegido' : ''}`,
            title: renglon.mostrar3d === null || renglon.mostrar3d === undefined ? 'Imagen 3D en la hoja impresa: sigue la opción de la nota' : 'Imagen 3D en la hoja impresa: elegido en este renglón',
            onclick: () => alternar3d(renglon),
          }, `3D: ${con3d ? 'sí' : 'no'}${renglon.mostrar3d === true || renglon.mostrar3d === false ? '' : ' (auto)'}`),
          h('button', { type: 'button', class: 'boton peligro', onclick: () => eliminar(renglon) }, 'Eliminar'))));
    });
    zonaErrores.replaceChildren();
    actualizarGuia();
    // La pieza que se acaba de agregar se marca un momento, para verla entrar en la nota.
    if (yaVistos) {
      const nuevas = nota.renglones.filter((r) => !yaVistos.has(r.id)).map((r) => listaRenglones.querySelector(`[data-renglon="${r.id}"].tarjeta-renglon`)).filter(Boolean);
      nuevas.forEach((t) => t.classList.add('recien'));
      nuevas[0]?.scrollIntoView({ block: 'nearest' });
    }
    yaVistos = new Set(nota.renglones.map((r) => r.id));
    dibujarMiniaturas3d();
  }

  /** 3D del renglón: automático → al revés de lo automático → vuelve a automático. */
  function alternar3d(renglon) {
    const automatico = mostrar3d({ ...renglon, mostrar3d: null }, nota, datos);
    if (renglon.mostrar3d === null || renglon.mostrar3d === undefined) renglon.mostrar3d = !automatico;
    else renglon.mostrar3d = null;
    marcarCambio();
    dibujarRenglones();
  }

  /** Cambia las miniaturas 2D por fotos 3D cuando el 3D está disponible (solo en los renglones con 3D). */
  async function dibujarMiniaturas3d() {
    // El 3D se baja solo si algún renglón lo muestra (una nota de artículos nunca lo carga).
    if (!listaRenglones.querySelector('.miniatura-renglon[data-con3d="si"]')) return;
    const modulo = await cargar3d();
    if (!modulo) return;
    for (const renglon of nota.renglones) {
      const lugar = listaRenglones.querySelector(`.miniatura-renglon[data-renglon="${renglon.id}"][data-con3d="si"]`);
      if (!lugar) continue;
      try {
        const imagen = modulo.capturarRenglon(renglon, datos, 240, 160);
        lugar.replaceChildren(h('img', { src: imagen, alt: 'Vista 3D de la pieza' }));
      } catch (error) {
        console.warn('Miniatura 3D:', error);
      }
    }
  }

  // ---------- acciones sobre renglones ----------

  function abrir(renglon, paso) {
    asistenteAbierto = abrirAsistente({
      nota, renglon, paso, datos, preferencias,
      alCambiarPreferencias: (cambios) => {
        preferencias = { ...preferencias, ...cambios };
        almacenamiento.guardarPreferencias(estado.sesion.vendedorId, preferencias);
      },
      alGuardar: (guardado) => {
        const posicion = nota.renglones.findIndex((r) => r.id === guardado.id);
        if (posicion >= 0) nota.renglones[posicion] = guardado;
        else nota.renglones.push(guardado);
        // Se recuerda la pieza y su material para la próxima vez.
        preferencias = registrarUso(preferencias, guardado);
        almacenamiento.guardarPreferencias(estado.sesion.vendedorId, preferencias);
        delete nota.piezaEnCurso;
        asistenteAbierto = null;
        marcarCambio();
        guardar();
        dibujarRenglones();
        zonaRecuperar.replaceChildren();
        mostrarAviso(posicion >= 0 ? 'Pieza actualizada' : 'Pieza agregada a la nota', 'ok');
      },
      alCerrar: () => {
        delete nota.piezaEnCurso;
        asistenteAbierto = null;
        marcarCambio();
      },
      alCambiarBorrador: (borrador, paso) => {
        // Se guarda la pieza a medio cargar, por si se corta la luz o internet.
        nota.piezaEnCurso = { renglon: borrador, paso };
        marcarCambio();
      },
    });
  }

  function editarRenglon(renglon) { abrir(renglon); }

  /** El tablero directo desde la nota, sin pasar por la ficha. */
  function dibujarRenglon(renglon, titulo) {
    abrirCroquis({
      croquis: renglon.croquis, titulo, exigirMedidas: true,
      alGuardar: (nuevo) => { renglon.croquis = nuevo; marcarCambio(); guardar(); dibujarRenglones(); },
    });
  }

  function disenarRenglon(renglon, titulo) {
    abrirTaller({ taller: renglon.taller, titulo, alGuardar: (nuevo) => { renglon.taller = nuevo; marcarCambio(); guardar(); dibujarRenglones(); } });
  }

  function duplicar(renglon) {
    const copia = duplicarRenglon(renglon);
    nota.renglones.splice(nota.renglones.indexOf(renglon) + 1, 0, copia);
    marcarCambio();
    dibujarRenglones();
    mostrarAviso('Pieza duplicada', 'ok');
  }

  function eliminar(renglon) {
    const numero = numeroDeRenglon(renglon.id);
    if (!confirmar(`¿Eliminar el renglón ${numero}?`)) return;
    nota.renglones = nota.renglones.filter((r) => r.id !== renglon.id);
    marcarCambio();
    dibujarRenglones();
  }

  // ---------- emitir ----------

  /** Paso 1 de emitir: si falta algo, se marca dónde; si no, se pide la confirmación en la misma página. */
  function emitir() {
    const resultados = nota.renglones.map((r) => calcularRenglon(r, datos));
    const faltantes = faltantesDeNota(nota, resultados);
    zonaErrores.replaceChildren();
    for (const campo of ['cliente', 'factura', 'retiroId', 'sucursalId']) quitarError(campo);
    if (faltantes.length) {
      // Cada cosa que falta se marca en su lugar y la lista lleva hasta ahí con un toque.
      for (const f of faltantes.filter((x) => x.donde === 'encabezado')) marcarError(f.campo, f.mensaje);
      const irA = (f) => {
        if (f.donde === 'encabezado') { encabezado.querySelector(`[data-campo="${f.campo}"] input, [data-campo="${f.campo}"] select`)?.focus(); return; }
        if (f.donde === 'renglon') { editarRenglon(nota.renglones.find((r) => r.id === f.renglonId)); return; }
        if (f.donde === 'nota') abrir(null);
      };
      zonaErrores.append(h('div', { class: 'aviso-caja error-caja', role: 'alert' },
        h('strong', {}, `Para emitir falta${faltantes.length > 1 ? 'n' : ''} ${faltantes.length} cosa${faltantes.length > 1 ? 's' : ''}:`),
        h('ul', { class: 'lista-faltantes' }, faltantes.slice(0, 8).map((f) => h('li', {},
          h('button', { type: 'button', class: 'enlace-error', onclick: () => irA(f) }, `${f.donde === 'renglon' ? `Renglón ${f.numero}: ` : ''}${f.mensaje}`))),
          faltantes.length > 8 ? h('li', {}, `… y ${faltantes.length - 8} más`) : null)));
      // Solo se lleva el cursor a un campo del encabezado; un renglón se abre recién si el vendedor toca el enlace.
      if (faltantes[0].donde === 'encabezado') irA(faltantes[0]);
      zonaErrores.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    // Emitir no se puede deshacer (le pone el número): se confirma acá mismo, sin cartel del navegador.
    const validacion = validarNota(nota, resultados);
    validacion.avisos.unshift(...avisosDeNota(nota, todasLasNotas, diaDe(new Date()), datos));
    const sucursal = datos.sucursales.find((s) => s.id === nota.sucursalId);
    const proximo = siguienteNumeroNP(contadores, nota.sucursalId);
    const confirmarBoton = h('button', { type: 'button', class: 'boton grande principal', onclick: () => emitirDeVerdad() }, 'Emitir e imprimir', etiquetaAtajo('Ctrl+Enter'));
    zonaErrores.append(h('div', { class: 'aviso-caja caja-confirmar', role: 'alertdialog', 'aria-label': 'Confirmar emisión' },
      h('strong', {}, `Vas a emitir la nota Nº ${proximo} de ${sucursal?.nombre}. `), h('strong', {}, `El cliente retira en ${localDeRetiro(nota, datos)?.nombre}. `), 'Después no se puede modificar.',
      validacion.avisos.length ? h('ul', { class: 'lista-mensajes' }, validacion.avisos.map((a) => h('li', { class: 'aviso' }, a))) : null,
      h('div', { class: 'barra-botones' }, confirmarBoton,
        h('button', { type: 'button', class: 'boton', onclick: () => zonaErrores.replaceChildren() }, 'Seguir editando'))));
    confirmando = true;
    confirmarBoton.focus();
    zonaErrores.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  async function emitirDeVerdad() {
    if (emitiendo || bloqueada) return;
    confirmando = false;
    // Se vuelve a calcular y revisar en el momento de emitir: si algo cambió después de la confirmación
    // (por ejemplo se borró el cliente), no se emite y se muestra qué falta.
    const resultados = nota.renglones.map((r) => calcularRenglon(r, datos));
    if (faltantesDeNota(nota, resultados).length) { emitir(); return; }
    emitiendo = true;
    // Se guarda una "foto" de lo calculado, para que la nota impresa no cambie si mañana cambia la tabla de códigos.
    nota.renglones = nota.renglones.map((renglon, i) => ({ ...renglon, calculado: fotoDelCalculo(renglon, resultados[i], datos.config) }));
    delete nota.piezaEnCurso;
    try {
      await almacenamiento.guardarBorrador(nota);
      const emitida = await almacenamiento.emitirNota(nota, datos.sucursales);
      hayCambios = false;
      // Descuenta chapas, recortes y cortes láser. Si falla no frena la nota: se descuenta la próxima vez que se abra el programa.
      await almacenamiento.leerStock(datos).catch((error) => console.error('Stock:', error));
      mostrarAviso(`Nota emitida: NP Nº ${emitida.numero}`, 'ok', 3);
      // "Emitir e imprimir": la hoja se abre y la ventana de impresión aparece sola.
      ir(`#imprimir/${emitida.id}/imprimir`);
    } catch (error) {
      emitiendo = false;
      if (error.message === almacenamiento.ERROR_NOTA_EMITIDA || error.message === almacenamiento.ERROR_NOTA_CAMBIADA) { bloquearPorOtraVentana(error.message); return; }
      mostrarAviso(`No se pudo emitir: ${error.message}`, 'error', 8);
    }
  }

  // ---------- armado de la pantalla ----------

  const sucursal = sucursalActual();
  contenedor.replaceChildren(
    h('div', { class: 'titulo-pantalla' },
      h('h1', {}, 'Nota de pedido'),
      h('span', { class: 'texto-chico' }, sucursal ? `Trabajando hoy en ${sucursal.nombre} · el número se asigna al emitir` : ''),
      datos.config.codigosProvisorios ? h('span', { class: 'etiqueta-supuesto', title: 'Se reemplazan importando la lista real en Configuración → Códigos' }, 'Códigos provisorios: falta cargar la lista de la empresa') : null),
    guia,
    zonaRecuperar,
    encabezado,
    h('section', { class: 'panel' },
      h('div', { class: 'titulo-seccion' }, h('h2', {}, 'Piezas'), ayuda(datos.glosario, 'desarrollo'), totalTiempo),
      listaRenglones,
      h('button', { type: 'button', class: 'boton grande principal', onclick: () => abrir(null) }, 'Agregar pieza', etiquetaAtajo('Alt+P'))),
    zonaStock,
    zonaErrores,
    h('div', { class: 'barra-botones barra-final' },
      h('a', { href: '#inicio', class: 'boton' }, 'Volver al inicio'),
      h('button', { type: 'button', class: 'boton', onclick: () => guardar(false) }, 'Guardar borrador', etiquetaAtajo('Ctrl+S')),
      h('button', { type: 'button', class: 'boton grande principal', onclick: () => emitir() }, 'Emitir nota', etiquetaAtajo('Ctrl+Enter'))));

  // Atajos de teclado de la nota (F1 muestra la lista).
  const quitarAtajos = registrarAtajos('Nota de pedido', [
    { teclas: 'Alt+P', descripcion: 'Agregar pieza', accion: () => { if (!asistenteAbierto) abrir(null); } },
    { teclas: 'Ctrl+S', descripcion: 'Guardar borrador', accion: () => guardar(false) },
    { teclas: 'Ctrl+Enter', descripcion: 'Emitir nota (dos veces: la segunda confirma)', accion: () => {
      if (asistenteAbierto) return;
      const boton = zonaErrores.querySelector('.caja-confirmar .principal');
      if (confirmando && boton) boton.click(); else emitir();
    } },
  ]);

  // ¿Quedó una pieza a medio cargar (se cortó algo)?
  if (nota.piezaEnCurso?.renglon) {
    zonaRecuperar.append(h('div', { class: 'aviso-caja' },
      h('strong', {}, 'Quedó una pieza sin terminar. '),
      h('button', { type: 'button', class: 'boton principal', onclick: () => { zonaRecuperar.replaceChildren(); abrir(nota.piezaEnCurso.renglon, nota.piezaEnCurso.paso); } }, 'Recuperarla'),
      ' ',
      h('button', { type: 'button', class: 'boton', onclick: () => { delete nota.piezaEnCurso; marcarCambio(); zonaRecuperar.replaceChildren(); } }, 'Descartarla')));
  }

  dibujarRenglones();
  if (!guardadaAlgunaVez) campoCliente.focus();

  // Limpieza al salir de la pantalla.
  return () => {
    quitarAtajos();
    clearInterval(intervalo);
    window.removeEventListener('beforeunload', guardarAlSalir);
    document.removeEventListener('visibilitychange', guardarAlSalir);
    if (hayCambios && (guardadaAlgunaVez || nota.renglones.length || nota.cliente)) guardar();
    asistenteAbierto?.cerrar();
  };
}
