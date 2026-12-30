// =============================================================
// hojaImpresa.js
// Arma el CONTENIDO de la hoja impresa (sin dibujarla): qué se escribe y dónde.
// Regla: cada dato aparece UNA sola vez en la hoja (ver docs/DIAGNOSTICO.md, matriz R1 a R15).
//
// La hoja tiene dos zonas por renglón:
//  - FACTURACIÓN (fila de la tabla): descripción, código, piezas y cantidad. Es la "foto"
//    guardada al emitir: no se toca. Las tapas y boquetas puestas van en filas con su código.
//  - FABRICACIÓN (debajo): el dibujo 2D acotado (medidas, ángulos, tipo de tramo, flecha de
//    pintura), la FICHA DE MATERIAL junto al dibujo (material, calibre, color, lado de pintura)
//    y las NOTAS, que son solo lo que el dibujo NO dice (boca de una boqueta, pared de un corte,
//    observaciones, avisos).
// Única superposición admitida, pedida por la empresa: material, calibre y color figuran
// abreviados en la descripción ("pp negro CH 25") y completos en la ficha.
//
// No se pierde ningún dato de producción: lo que se quitó del texto está en un dibujo
// (ver la tabla de docs/CAMBIOS.md, cambio D9).
// =============================================================

import { datosDelRenglon, mostrar3d, medidasDibujables } from './fotoCalculo.js';
import { llevaDibujo as llevaDibujoSegunRegla, tieneCroquis } from './dibujo.js';
import { tieneTaller } from './taller.js';
import { pasaPorLaser, destinoDespuesDelLaser, fechaListoDelLaser, fechaMinimaPorLaser, ordenDeLaser } from './laser.js';

/** Con láser y sin fecha pedida: "desde dd/mm/aaaa" (lo que tarda la orden de láser). */
function entregaPorLaser(nota, datos) {
  const minima = fechaMinimaPorLaser(nota, datos);
  if (!minima) return null;
  const [a, m, d] = minima.split('-');
  return `desde ${d}/${m}/${a} (láser)`;
}
import { leerNumero, formatearCorto, formatearFecha, formatearHora } from './numeros.js';
import { localDeRetiro, empresaDeNota, identificadorDeNota, repartoPorPlanta, plantaDeRenglon, buscarPlanta } from './empresas.js';
import { tienePendiente } from './pendiente.js';
import { normalizarBoqueta, medidasDeTapa, tipoDeTapa } from './accesoriosCanaleta.js';
import { calcularDesarrollo } from './desarrollo.js';

const f = (valor) => {
  const n = leerNumero(valor);
  return Number.isFinite(n) ? formatearCorto(n) : '?';
};

/**
 * ¿El renglón lleva dibujo (2D o 3D) en la hoja? Solo los trabajos específicos (logica/dibujo.js);
 * lo estándar, los artículos y los servicios no. El croquis a mano va aparte (siempre se imprime).
 */
export function llevaDibujo(renglon, catalogo = null) {
  if (renglon.sinDibujo || renglon.generador3d === 'articulo') return false;
  return llevaDibujoSegunRegla(renglon, catalogo);
}

/** Ficha de material que va junto al 2D. Vacía si el renglón no lleva chapa. */
export function fichaDeMaterial(renglon, materiales) {
  if (renglon.sinMaterial) return [];
  const material = materiales.materiales.find((m) => m.id === renglon.materialId);
  const calibre = materiales.calibres.find((c) => c.id === renglon.calibreId);
  const prepintada = renglon.terminacion === 'P';
  const ficha = [
    { rotulo: 'Material', valor: `${material?.nombre || renglon.materialId || '—'}${prepintada ? ' prepintada' : ''}` },
    { rotulo: 'Calibre', valor: calibre ? `C${calibre.numero} (${formatearCorto(calibre.espesorMm)} mm)` : '—' },
  ];
  if (prepintada) {
    ficha.push({ rotulo: 'Color', valor: materiales.colores.find((c) => c.id === renglon.colorId)?.nombre || '—' });
    // Una sola cara pintada. Con dibujo, la cara es la marcada en el dibujo (las palabras afuera/adentro se
    // prestan a confusión según la forma de la pieza): el texto acompaña, la marca manda.
    ficha.push({ rotulo: 'Pintura', valor: `${String(renglon.ladoPintura || '—').toUpperCase()} (1 cara: la marcada en el dibujo)` });
  }
  return ficha;
}

/** Notas de tapas y boquetas: solo lo que la vista desde arriba y las caras NO muestran. */
function notasDeAccesorios(renglon, config) {
  const accesorios = renglon.accesorios;
  if (!accesorios) return [];
  const notas = [];
  for (const lado of ['izquierda', 'derecha']) {
    if (tipoDeTapa(accesorios, lado) === 'ninguna') continue;
    const medidas = medidasDeTapa(accesorios, lado, config);
    const partes = [];
    if (medidas.aMedida) partes.push(`a medida (${medidas.perfil.tramos.map((t) => f(t.medidaCm)).join(' + ')} = ${formatearCorto(calcularDesarrollo(medidas.perfil.tramos))} cm)`);
    const propias = accesorios[lado === 'izquierda' ? 'tapaIzquierdaMedidas' : 'tapaDerechaMedidas'];
    if (propias?.pestanaCm !== undefined) partes.push(`pestaña ${formatearCorto(medidas.pestanaCm)} cm`);
    if (partes.length) notas.push({ rotulo: `Tapa ${lado}`, valor: partes.join(', ') });
  }
  (accesorios.boquetas || []).forEach((original, i) => {
    const b = normalizarBoqueta(original, config);
    const partes = [];
    if (b.tipo === 'boqueta') partes.push(`boca ${f(b.largoBocaCm)} cm`);
    if (b.tipo === 'tronera') partes.push(`alto ${f(b.altoCm)} cm`);
    if (b.ubicacion !== 'fondo') {
      partes.push(`en la tapa ${b.ubicacion === 'tapaDerecha' ? 'derecha' : 'izquierda'}: centro a ${f(b.alturaCm)} cm del fondo`);
      if (leerNumero(b.desplazamientoCm)) partes.push(`corrida ${f(b.desplazamientoCm)} cm del medio`);
    }
    if (partes.length) notas.push({ rotulo: `Boqueta ${i + 1}`, valor: partes.join(', ') });
  });
  return notas;
}

/** Notas de cortes: solo la pared (alto y lado), que el dibujo de la cara no muestra. */
function notasDeCortes(renglon) {
  return (renglon.cortes || []).map((c, i) => (leerNumero(c.paredAlturaCm) > 0
    ? { rotulo: `Corte ${i + 1}`, valor: `pared de ${f(c.paredAlturaCm)} cm ${c.paredLado === 'adentro' ? 'hacia adentro' : 'hacia afuera'}` }
    : null)).filter(Boolean);
}

/** Avisos que ya están dichos en otro lugar de la hoja (no se repiten). */
function avisoYaDicho(aviso, foto) {
  return aviso.startsWith('Código pendiente') || aviso.startsWith('Código genérico')
    || (Boolean(foto.empalmeTexto) && aviso.startsWith('Supera el largo de la chapa'));
}

/**
 * Contenido de un renglón de la hoja.
 * @returns {{id, numero, descripcion, codigo, piezas, cantidad, adicionales, ficha, notas, dibujo, con3d}}
 *   dibujo: 'perfil' | 'pendiente' | 'especial' | null (sin dibujo)
 */
export function armarRenglonDeHoja(renglon, indice, nota, datos, variasPlantas = false) {
  const { vivo, foto } = datosDelRenglon(renglon, datos);
  const usaPerfil = renglon.tipoPieza === 'plegada' || renglon.usaPerfil;
  const conPendiente = Boolean(tienePendiente(renglon) && vivo.pendiente);
  const conDibujo = llevaDibujo(renglon, datos.catalogo);

  const notas = [];
  if (conPendiente) notas.push({ rotulo: 'Pendiente', valor: foto.pendienteTexto || vivo.pendiente.texto });
  notas.push(...notasDeAccesorios(renglon, datos.config), ...notasDeCortes(renglon));
  (usaPerfil ? renglon.perfil?.tramos || [] : []).forEach((tramo, n) => {
    if (tramo.observacion) notas.push({ rotulo: `Tramo ${n + 1}`, valor: tramo.observacion });
  });
  for (const aviso of (foto.avisos || []).filter((a) => !avisoYaDicho(a, foto))) notas.push({ rotulo: 'Aviso', valor: aviso });
  // Sin dibujo no hay ficha de material (el material, el calibre y el color ya están en la descripción),
  // pero la cara pintada la necesita el taller: va como nota.
  if (!conDibujo && !renglon.sinMaterial && renglon.terminacion === 'P') {
    notas.push({ rotulo: 'Pintura', valor: `1 cara, ${String(renglon.ladoPintura || 'afuera').toUpperCase()}` });
  }
  // Láser: va con orden de producción para láser y después al local o a producción.
  if (pasaPorLaser(renglon)) {
    const destino = destinoDespuesDelLaser(renglon, nota, datos);
    const [, m, d] = fechaListoDelLaser(nota, datos).split('-');
    notas.push({ rotulo: 'Láser', valor: `orden de producción para láser, listo el ${d}/${m}; después va a ${destino.nombre}` });
  }
  if (renglon.observaciones) notas.push({ rotulo: 'Observaciones', valor: renglon.observaciones });
  if (variasPlantas) {
    const destino = plantaDeRenglon(renglon, nota, datos);
    notas.push({ rotulo: destino.motivo === 'deposito' ? 'Sale del depósito de' : 'Lo hace', valor: buscarPlanta(datos, destino.plantaId)?.nombre || '—' });
  }

  return {
    id: renglon.id,
    numero: indice + 1,
    descripcion: foto.descripcion,
    // El estado del código va UNA vez, en su columna.
    codigo: foto.codigo ? `${foto.codigo}${foto.codigoGenerico ? ' (genérico)' : ''}` : 'PENDIENTE',
    piezas: formatearCorto(foto.cantidad.piezas, 2),
    cantidad: foto.cantidad.unidad === 'chapas' ? foto.cantidad.texto : `${foto.cantidad.texto} ${foto.cantidad.abreviatura ?? 'u.'}`,
    adicionales: (foto.codigosAdicionales || []).map((extra) => ({ descripcion: `+ ${extra.descripcion} (puesta en la canaleta)`, codigo: extra.codigo, cantidad: `${extra.cantidad} u.` })),
    ficha: conDibujo ? fichaDeMaterial(renglon, datos.materiales) : [],
    croquis: tieneCroquis(renglon) ? renglon.croquis : null,
    taller: tieneTaller(renglon) ? renglon.taller : null,
    notas,
    dibujo: !conDibujo ? null : (conPendiente ? 'pendiente' : (usaPerfil ? 'perfil' : 'especial')),
    con3d: conDibujo && mostrar3d(renglon, nota, datos) && medidasDibujables(renglon, vivo),
  };
}

/**
 * Contenido completo de la hoja de una nota.
 * @returns {{empresa, origen, emitida, numero, identificador, fecha, factura, cliente, entrega, urgente, renglones, pie}}
 */
export function armarHoja(nota, datos) {
  const emitida = nota.estado === 'emitida';
  const variasPlantas = repartoPorPlanta(nota, datos).length > 1;
  const momento = new Date(nota.fechaEmision || nota.fechaCreacion || Date.now());
  const sucursal = (datos.sucursales || []).find((s) => s.id === nota.sucursalId);
  // En grande va el local de RETIRO: es a donde producción manda el pedido (área comercial, 29/12/2026).
  const retiro = localDeRetiro(nota, datos);
  const vendedor = (datos.vendedores || []).find((v) => v.id === nota.vendedorId);
  const [a, m, d] = String(nota.fechaEntrega || '').split('-');
  const digitos = datos.config?.digitosNumeroNP ?? 7;
  return {
    empresa: empresaDeNota(nota, datos),
    origen: sucursal?.nombre || nota.sucursalId || '—',
    // Como en el talonario: la sigla en grande (JBJ, D.A., MONSE…) y el teléfono abajo.
    retiro: retiro?.nombre || '—',
    sigla: retiro?.abreviatura || retiro?.nombre || '—',
    telefono: retiro?.telefono || '',
    emitida,
    numero: emitida ? String(nota.numero) : 'BORRADOR',
    // "Nº 0011506": con ceros adelante, como el número impreso del talonario.
    numeroConCeros: emitida && /^\d+$/.test(String(nota.numero)) ? String(nota.numero).padStart(digitos, '0') : (emitida ? String(nota.numero) : 'BORRADOR'),
    fechaPartes: [String(momento.getDate()).padStart(2, '0'), String(momento.getMonth() + 1).padStart(2, '0'), String(momento.getFullYear()).slice(-2)],
    identificador: identificadorDeNota(nota, datos),
    fecha: formatearFecha(momento),
    factura: nota.factura || '—',
    cliente: nota.cliente || '—',
    // La entrega comprometida y la urgencia las usa producción: van una vez, en el encabezado, si se cargaron.
    entrega: nota.fechaEntrega ? `${d}/${m}/${a}` : entregaPorLaser(nota, datos),
    // Si hay piezas con corte láser, se imprime además la orden de producción para láser.
    ordenLaser: ordenDeLaser(nota, datos),
    urgente: nota.prioridad === 'urgente',
    renglones: (nota.renglones || []).map((renglon, i) => armarRenglonDeHoja(renglon, i, nota, datos, variasPlantas)),
    // La fecha ya está en el encabezado: en el pie va solo la hora de emisión.
    pie: { vendedor: vendedor?.nombre || nota.vendedorId || '—', tomada: sucursal?.nombre || '—', emision: emitida ? `Emitida a las ${formatearHora(momento)}` : 'BORRADOR (sin emitir)' },
  };
}

/** Todos los textos de un renglón de la hoja (para revisar que nada se repita). */
export function textosDeRenglon(renglonDeHoja, textosDeDibujos = []) {
  return {
    facturacion: [renglonDeHoja.descripcion, renglonDeHoja.codigo, ...renglonDeHoja.adicionales.flatMap((x) => [x.descripcion, x.codigo])],
    fabricacion: [
      ...renglonDeHoja.ficha.map((x) => `${x.rotulo}: ${x.valor}`),
      ...renglonDeHoja.notas.map((x) => `${x.rotulo}: ${x.valor}`),
      ...textosDeDibujos,
    ],
  };
}
