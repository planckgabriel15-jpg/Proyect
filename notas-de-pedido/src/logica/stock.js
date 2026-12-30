// =============================================================
// stock.js
// STOCK de cortes láser, de chapas y de recortes. Cada nota emitida descuenta sola.
//
// Estado (se guarda entero, ver datos/almacenamiento.js):
//   inicio       día en que se empezó a llevar el stock: las notas anteriores no descuentan,
//                pero su consumo sí cuenta para la demanda.
//   movimientos  [{id, fecha, item, tipo, cantidad, notaId, numero, detalle, quien}]  (no se borran)
//                tipo: conteo (fija el valor) | entrada | consumo | ajuste | anula
//   recortes     [{id, clave, anchoCm, largoCm, estado, ubicacion, origen, usadoEn, fecha}]
//   consumos     {notaId: {fecha, numero, afectaStock, chapas, cortes, planes…}}
//   articulos    {clave: datos cargados a mano: nombre, codigo, familia, clase, ubicacion, lote…}
//   vinculos     {claveDeLaNota: claveDelDeposito}   ("esta tapa es la TAPA HIPER 15 DER")
//   pedidos      [{id, fecha, llega, estado, lineas}]  pedidos al láser
//   parametros   cambios a datos/stock.json → demanda
// item = 'corte:<clave>' o 'chapa:<clave>'. Lo que nunca se contó vale null: "sin contar", NO cero.
// Puro: recibe el estado y devuelve otro; se prueba con node --test.
// =============================================================

import { leerNumero, redondear, formatearCorto } from './numeros.js';
import { crearId, buscarPlantilla } from './renglones.js';
import { datosDelRenglon } from './fotoCalculo.js';
import { seCuentaEnChapas, piezasDe } from './chapas.js';
import { tramosDeChapa } from './empalme.js';
import { plantaDeRenglon } from './empresas.js';
import { nombreDeBoqueta, normalizarBoqueta, perfilDeTapa, tipoDeTapa } from './accesoriosCanaleta.js';
import { calcularDesarrollo } from './desarrollo.js';
import { diaDe, sumarDiasHabiles } from './dias.js';
import { planificarCorte, entraEn } from './corteDeChapa.js';
import { consumoPorSemana, politicaDeReposicion, cantidadAPedir } from './demanda.js';

export function estadoVacio(inicio = null) {
  return { version: 1, inicio, movimientos: [], recortes: [], consumos: {}, articulos: {}, vinculos: {}, pedidos: [], parametros: {}, proximoRecorte: 1 };
}

const itemCorte = (clave) => `corte:${clave}`;
const itemChapa = (clave) => `chapa:${clave}`;

// ---------- chapas ----------

/** "galvanizado|C25|negro" (o "|N" sin pintar): lo que distingue una chapa de otra en el depósito. */
export function claveDeChapa(r) {
  return `${r.materialId}|${r.calibreId}|${r.terminacion === 'P' ? (r.colorId || 'sin color') : 'N'}`;
}

export function nombreDeChapa(clave, materiales) {
  const [materialId, calibreId, color] = clave.split('|');
  const m = materiales.materiales.find((x) => x.id === materialId);
  const c = materiales.calibres.find((x) => x.id === calibreId);
  return `${m?.nombre || materialId} C${c?.numero ?? calibreId.replace(/^C/, '')}${color === 'N' ? '' : ` prepintada ${materiales.colores.find((x) => x.id === color)?.nombre || color}`}`;
}

// ---------- cortes láser (artículos) ----------

const materialDe = (r) => (r.sinMaterial ? '' : `|${claveDeChapa(r)}`);
const familiaDePlantilla = (plantillaId, reglas) => reglas.familias.find((f) => f.plantillas.includes(plantillaId)) || null;

/** Todas las piezas del catálogo que pertenecen a las familias del depósito. */
export function piezasDelCatalogo(datos) {
  const lista = [];
  for (const familia of datos.stock.familias) {
    for (const id of familia.plantillas) {
      const plantilla = buscarPlantilla(datos.catalogo, id);
      if (!plantilla?.sinMaterial) continue; // las piezas a medida aparecen cuando se piden
      const variantes = (plantilla.parametros || []).find((p) => p.id === 'variante')?.opciones;
      for (const v of variantes?.length ? variantes : [null]) {
        const clave = v ? `${id}|${v.valor}` : id;
        if (lista.some((x) => x.clave === clave)) continue;
        lista.push({ clave, nombre: v ? (v.etiqueta.toUpperCase().startsWith(plantilla.nombre.slice(0, 4).toUpperCase()) ? v.etiqueta : `${plantilla.nombre} ${v.etiqueta}`) : plantilla.nombre, codigo: v?.codigo || plantilla.codigo || null, familia: familia.id, clase: familia.clase, ubicacion: '' });
      }
    }
  }
  return lista;
}

/** Firma de un perfil: "1·20·32·7". Dos tapas son iguales si el perfil es igual. */
const firma = (perfil) => (perfil?.tramos || []).map((t) => formatearCorto(leerNumero(t.medidaCm), 1)).join('·');

const firmaCompleta = (perfil) => (perfil?.tramos || []).map((t) => `${leerNumero(t.medidaCm)}/${leerNumero(t.anguloPliegue)}`).join('·');

/** Artículo del depósito para esa tapa, si es estándar (datos/stock.json → tapasEstandar); si no, null. */
export function tapaEstandar(perfil, lado, datos) {
  const igual = datos.stock.tapasEstandar.find((t) => t.canaletas.some((id) => firmaCompleta(buscarPlantilla(datos.catalogo, id)?.perfil) === firmaCompleta(perfil)));
  return igual?.[lado] || null;
}

/**
 * Cortes láser que lleva un renglón: la pieza misma, si es de una familia del depósito, y las
 * tapas y boquetas puestas en la canaleta. Las tapas que no son estándar se fabrican:
 * vienen con aFabricar = true y no descuentan del depósito.
 * @returns {Array<{clave, nombre, familia, cantidad, aFabricar?: true}>}
 */
export function cortesDeRenglon(renglon, datos) {
  const reglas = datos.stock;
  const piezas = piezasDe(renglon);
  const lista = [];
  const sumar = (clave, nombre, familia, cantidad, extra = {}) => {
    const igual = lista.find((x) => x.clave === clave);
    if (igual) igual.cantidad += cantidad;
    else lista.push({ clave, nombre, familia, cantidad, ...extra });
  };
  const familia = familiaDePlantilla(renglon.plantillaId, reglas);
  if (familia && piezas > 0) {
    const plantilla = buscarPlantilla(datos.catalogo, renglon.plantillaId);
    const p = renglon.parametros || {};
    if (renglon.plantillaId === 'boqueta_suelta') sumar(claveBoqueta({ tipo: 'boqueta', ...p }, renglon), nombreDeBoqueta({ tipo: 'boqueta', ...p }), familia.id, piezas);
    else if (p.variante) sumar(`${renglon.plantillaId}|${p.variante}`, String(p.variante), familia.id, piezas);
    else {
      const medidas = Object.entries(p).filter(([, v]) => v !== '' && v !== null && v !== undefined).sort(([a], [b]) => a.localeCompare(b));
      const definiciones = plantilla?.parametros || [];
      const texto = medidas.map(([k, v]) => `${(definiciones.find((d) => d.id === k)?.etiqueta || k).toLowerCase()} ${typeof v === 'number' ? formatearCorto(v) : v}`).join(', ');
      sumar(`${renglon.plantillaId}${medidas.length ? `|${medidas.map(([k, v]) => `${k}=${v}`).join(';')}` : ''}${materialDe(renglon)}`, `${plantilla?.nombre || renglon.plantillaId}${texto ? ` (${texto})` : ''}`, familia.id, piezas);
    }
  }
  if (renglon.plantillaId === 'tapa_suelta') sumarTapa(renglon.perfil, renglon.parametros?.lado, piezas);
  if (renglon.accesorios) {
    for (const lado of ['izquierda', 'derecha']) {
      if (tipoDeTapa(renglon.accesorios, lado) !== 'ninguna') sumarTapa(perfilDeTapa(renglon, lado, datos.config), lado, piezas);
    }
    for (const b of renglon.accesorios.boquetas || []) {
      const boqueta = normalizarBoqueta(b, datos.config);
      sumar(claveBoqueta(boqueta, renglon), nombreDeBoqueta(boqueta), 'boquetas', piezas);
    }
  }
  return lista;

  function sumarTapa(perfil, lado, cantidad) {
    if (!perfil?.tramos?.length || !(cantidad > 0)) return;
    const estandar = tapaEstandar(perfil, lado, datos);
    if (estandar) { sumar(estandar, estandar.split('|')[1], 'tapas', cantidad); return; }
    sumar(`tapa|${lado}|${firma(perfil)}${materialDe(renglon)}`, `tapa ${lado === 'derecha' ? 'der.' : 'izq.'} para canaleta ${firma(perfil)} (D${formatearCorto(calcularDesarrollo(perfil.tramos), 1)})`, 'tapas', cantidad, { aFabricar: true });
  }
}
const claveBoqueta = (b, renglon) => `boqueta|${nombreDeBoqueta(b)}${materialDe(renglon)}`;

// ---------- chapa que lleva una nota ----------

/** Tiras de chapa de un renglón: desarrollo × cada tramo. [] si no se cuenta por chapas. */
export function tirasDeRenglon(renglon, foto, nota, datos) {
  if (renglon.sinMaterial || !seCuentaEnChapas(renglon, foto) || !(foto.desarrolloCm > 0)) return [];
  const { plantaId, motivo } = plantaDeRenglon(renglon, nota, datos);
  if (motivo !== 'fabrica' || (plantaId && !datos.stock.plantasConStock.includes(plantaId))) return [];
  const piezas = piezasDe(renglon);
  const largo = leerNumero(renglon.largoCm);
  if (!(piezas > 0) || piezas > (datos.config.cantidadMaxima ?? 100000) || largo > (datos.config.largoMaximoPiezaCm ?? Infinity)) return [];
  const tramos = renglon.tipoPieza === 'plegada' ? tramosDeChapa(renglon, datos.config) : [largo];
  return tramos.filter((t) => t > 0).map((t) => ({ ref: renglon.id, anchoCm: foto.desarrolloCm, largoCm: t, cantidad: Math.ceil(piezas) }));
}

function opcionesDeCorte(datos) {
  return { anchoChapaCm: datos.config.anchoChapaCm, largoChapaCm: datos.config.largoMaximoChapaCm, margenCm: datos.config.cantidadDeChapas?.margenEscuadreCm ?? 0, recortes: datos.stock.recortes };
}

export const recortesDisponibles = (estado, clave = null) => estado.recortes.filter((r) => r.estado === 'disponible' && (!clave || r.clave === clave));

/**
 * Qué consumiría la nota con los recortes que hay hoy. No cambia nada: sirve para mostrarlo
 * antes de emitir y para registrarlo después.
 * @returns {{cortes: Array, aFabricar: Array (tapas que no son estándar), planes: Array<{clave, chapas, origenes, recortesUsados, recortesNuevos, …}>, sinChapa: string[]}}
 */
export function consumoDeNota(nota, datos, estado, recortes = recortesDisponibles(estado)) {
  const cortes = [];
  const aFabricar = [];
  const grupos = new Map();
  for (const renglon of nota.renglones || []) {
    for (const c of cortesDeRenglon(renglon, datos)) {
      const clave = estado.vinculos[c.clave] || c.clave;
      const lista = c.aFabricar && clave === c.clave ? aFabricar : cortes;
      const igual = lista.find((x) => x.clave === clave);
      if (igual) igual.cantidad += c.cantidad;
      else lista.push({ ...c, clave, nombre: estado.articulos[clave]?.nombre || c.nombre });
    }
    const { foto } = datosDelRenglon(renglon, datos);
    const tiras = tirasDeRenglon(renglon, foto, nota, datos);
    if (tiras.length) {
      const clave = claveDeChapa(renglon);
      grupos.set(clave, (grupos.get(clave) || []).concat(tiras));
    }
  }
  const planes = [...grupos].map(([clave, tiras]) => ({ clave, ...planificarCorte(tiras, recortes.filter((r) => r.clave === clave), opcionesDeCorte(datos)) }));
  return { cortes, aFabricar, planes };
}

// ---------- registrar ----------

const movimiento = (datosMov) => ({ id: crearId('mov'), fecha: new Date().toISOString(), notaId: null, numero: null, detalle: '', quien: null, ...datosMov });

const fechaDeNota = (nota) => nota.fechaEmision || nota.fechaCreacion;

/** Descuenta una nota emitida (una sola vez). Las anteriores al inicio solo quedan como historia de demanda. */
export function registrarNota(estado, nota, datos, { recortesHistoria = null, quien = null } = {}) {
  if (nota.estado !== 'emitida' || nota.demo || estado.consumos[nota.id]) return estado;
  const afectaStock = Boolean(estado.inicio) && fechaDeNota(nota) >= estado.inicio;
  const { cortes, aFabricar, planes } = consumoDeNota(nota, datos, estado, afectaStock ? undefined : (recortesHistoria || []));
  const comun = { notaId: nota.id, numero: nota.numero, quien };
  let { proximoRecorte } = estado;
  let recortes = estado.recortes;
  const movimientos = [];
  const guardados = [];
  for (const plan of planes) {
    if (!afectaStock) {
      // Historia: los recortes de una nota vieja se usan en la siguiente, pero no entran al depósito de hoy.
      if (recortesHistoria) {
        for (const id of plan.recortesUsados) recortesHistoria.splice(recortesHistoria.findIndex((r) => r.id === id), 1);
        for (const r of plan.recortesNuevos) recortesHistoria.push({ ...r, id: crearId('h'), clave: plan.clave });
      }
    } else {
      if (plan.chapas) movimientos.push(movimiento({ ...comun, item: itemChapa(plan.clave), tipo: 'consumo', cantidad: -plan.chapas }));
      recortes = recortes.map((r) => (plan.recortesUsados.includes(r.id) ? { ...r, estado: 'usado', usadoEn: nota.id } : r));
      const nuevos = plan.recortesNuevos.map((r) => ({ id: `R-${String(proximoRecorte++).padStart(4, '0')}`, clave: plan.clave, anchoCm: r.anchoCm, largoCm: r.largoCm, estado: 'disponible', ubicacion: '', origen: nota.id, usadoEn: null, fecha: new Date().toISOString() }));
      recortes = recortes.concat(nuevos);
      guardados.push({ ...plan, recortesNuevos: nuevos.map((r) => r.id) });
    }
  }
  if (afectaStock) for (const c of cortes) movimientos.push(movimiento({ ...comun, item: itemCorte(c.clave), tipo: 'consumo', cantidad: -c.cantidad }));
  return {
    ...estado, recortes, proximoRecorte, movimientos: estado.movimientos.concat(movimientos),
    consumos: {
      ...estado.consumos,
      [nota.id]: {
        fecha: diaDe(fechaDeNota(nota)), numero: nota.numero, sucursalId: nota.sucursalId, afectaStock, cortes, aFabricar,
        chapas: planes.map((p) => ({ clave: p.clave, cantidad: p.chapas, utilM2: p.utilM2, desperdicioM2: p.desperdicioM2 })),
        planes: guardados,
      },
    },
  };
}

/** Pone al día todas las notas emitidas que falten (en orden de emisión). */
export function sincronizar(estado, notas, datos) {
  const recortesHistoria = [];
  return notas.filter((n) => n.estado === 'emitida' && !n.demo && !estado.consumos[n.id])
    .sort((a, b) => String(fechaDeNota(a)).localeCompare(String(fechaDeNota(b))))
    .reduce((e, nota) => {
      // Una nota dañada no puede frenar el descuento de las demás.
      try { return registrarNota(e, nota, datos, { recortesHistoria }); } catch (error) { console.error(`Stock, nota ${nota.numero}:`, error); return e; }
    }, estado);
}

/**
 * Vuelve a armar el plan de una nota que todavía no se cortó: un recorte no estaba o no servía
 * (descartar) o apareció uno nuevo que sirve. Se anula lo anterior y se registra de nuevo.
 */
export function rehacerPlan(estado, nota, datos, { descartar = [], quien = null } = {}) {
  const anterior = estado.consumos[nota.id];
  if (!anterior?.afectaStock) throw new Error('Esta nota no descontó stock');
  const generados = anterior.planes.flatMap((p) => p.recortesNuevos);
  const enUso = estado.recortes.filter((r) => generados.includes(r.id) && r.estado === 'usado');
  if (enUso.length) throw new Error(`No se puede rehacer: los recortes ${enUso.map((r) => r.id).join(', ')} de esta nota ya se usaron en otra`);
  const usados = anterior.planes.flatMap((p) => p.recortesUsados);
  const devueltos = estado.movimientos.length ? anterior.chapas.filter((c) => c.cantidad).map((c) => ({ item: itemChapa(c.clave), cantidad: c.cantidad }))
    .concat(anterior.cortes.map((c) => ({ item: itemCorte(c.clave), cantidad: c.cantidad }))) : [];
  const { [nota.id]: _, ...consumos } = estado.consumos;
  const limpio = {
    ...estado, consumos,
    recortes: estado.recortes.filter((r) => !generados.includes(r.id))
      .map((r) => (descartar.includes(r.id) ? { ...r, estado: 'descartado', usadoEn: null } : (usados.includes(r.id) ? { ...r, estado: 'disponible', usadoEn: null } : r))),
    movimientos: estado.movimientos.concat(devueltos.map((d) => movimiento({ ...d, tipo: 'anula', notaId: nota.id, numero: nota.numero, detalle: 'se rehízo el plan de corte', quien }))),
  };
  return registrarNota(limpio, nota, datos, { quien });
}

/** Movimiento cargado a mano: conteo (fija el valor), entrada o ajuste (suma o resta). */
export function registrarMovimiento(estado, { item, tipo, cantidad, detalle = '', quien = null }) {
  const valor = leerNumero(cantidad);
  if (!Number.isFinite(valor)) throw new Error('Escribí la cantidad');
  if (tipo === 'conteo' && valor < 0) throw new Error('Lo contado no puede ser menor que 0');
  if (tipo === 'entrada' && !(valor > 0)) throw new Error('Lo que entra tiene que ser más de 0');
  if (tipo !== 'conteo' && existencias(estado).get(item) === undefined) throw new Error('Primero contá lo que hay hoy; después se suman las entradas');
  return { ...estado, movimientos: estado.movimientos.concat(movimiento({ item, tipo, cantidad: valor, detalle, quien })) };
}

/** Lo que hay de cada item desde su último conteo. Lo nunca contado no está en el mapa. */
export function existencias(estado) {
  const mapa = new Map();
  for (const m of estado.movimientos) {
    if (m.tipo === 'conteo') mapa.set(m.item, m.cantidad);
    else if (mapa.has(m.item)) mapa.set(m.item, redondear(mapa.get(m.item) + m.cantidad, 4));
  }
  return mapa;
}

// ---------- recortes ----------

export function agregarRecorte(estado, { clave, anchoCm, largoCm, ubicacion = '' }, datos) {
  const a = leerNumero(anchoCm);
  const l = leerNumero(largoCm);
  const { anchoChapaCm, largoMaximoChapaCm } = datos.config;
  if (!clave) throw new Error('Elegí de qué chapa es el recorte');
  if (!(a > 0) || !(l > 0)) throw new Error('Escribí las dos medidas del recorte, en cm');
  if (Math.min(a, l) > anchoChapaCm || Math.max(a, l) > largoMaximoChapaCm) throw new Error(`El recorte no puede ser más grande que la chapa (${anchoChapaCm} × ${largoMaximoChapaCm} cm)`);
  const nuevo = { id: `R-${String(estado.proximoRecorte).padStart(4, '0')}`, clave, anchoCm: Math.min(a, l), largoCm: Math.max(a, l), estado: 'disponible', ubicacion: String(ubicacion).trim(), origen: null, usadoEn: null, fecha: new Date().toISOString() };
  return { ...estado, proximoRecorte: estado.proximoRecorte + 1, recortes: estado.recortes.concat(nuevo) };
}

export const cambiarRecorte = (estado, id, cambios) => ({ ...estado, recortes: estado.recortes.map((r) => (r.id === id ? { ...r, ...cambios } : r)) });

/**
 * ¿En qué notas sirve este recorte? Las que todavía no se cortaron y llevan una tira de esa misma
 * chapa que entra en el recorte y hoy saldría de una chapa entera.
 * @param {Array} notas  borradores y emitidas sin terminar
 */
export function notasParaRecorte(recorte, notas, datos, estado) {
  const girar = datos.stock.recortes.permitirGirar;
  return notas.map((nota) => {
    const planes = estado.consumos[nota.id]?.planes || null;
    const tiras = planes
      ? planes.filter((p) => p.clave === recorte.clave).flatMap((p) => p.origenes.filter((o) => o.tipo === 'chapa').flatMap((o) => o.piezas))
      : (nota.renglones || []).filter((r) => !r.sinMaterial && claveDeChapa(r) === recorte.clave).flatMap((r) => tirasDeRenglon(r, datosDelRenglon(r, datos).foto, nota, datos));
    const entran = tiras.filter((t) => entraEn(t, recorte, girar));
    return entran.length ? { nota, tira: entran.sort((a, b) => b.anchoCm * b.largoCm - a.anchoCm * a.largoCm)[0] } : null;
  }).filter(Boolean);
}

// ---------- demanda y reposición ----------

/** Reglas del archivo con los cambios de la pantalla. */
export function reglasDeDemanda(datos, estado) {
  const base = datos.stock.demanda;
  const p = estado.parametros || {};
  return { ...base, ...p, nivelServicio: { ...base.nivelServicio, ...p.nivelServicio }, semanasEntreEnvios: { ...base.semanasEntreEnvios, ...p.semanasEntreEnvios } };
}

/** Primer día con historia: la nota más vieja registrada o el inicio del stock. */
export function primerDia(estado) {
  const dias = Object.values(estado.consumos).map((c) => c.fecha).concat(estado.inicio ? [diaDe(estado.inicio)] : []);
  return dias.sort()[0] || null;
}

export function enCamino(estado, clave) {
  return estado.pedidos.filter((p) => p.estado === 'pedido').flatMap((p) => p.lineas).filter((l) => l.clave === clave).reduce((s, l) => s + l.cantidad, 0);
}

/** Todos los cortes láser: los del catálogo, los cargados a mano y los que se pidieron en notas. */
export function listaDeCortes(estado, datos, hoy = diaDe(new Date())) {
  const mapa = new Map(piezasDelCatalogo(datos).map((a) => [a.clave, a]));
  const hay = existencias(estado);
  const vinculadas = new Set(Object.keys(estado.vinculos));
  for (const c of Object.values(estado.consumos)) {
    for (const x of c.cortes) {
      const clave = estado.vinculos[x.clave] || x.clave;
      // Registradas antes de separar las tapas a medida (30/12/2026): no son del depósito.
      if (clave.startsWith('tapa|') && !hay.has(itemCorte(clave))) continue;
      if (!mapa.has(clave)) mapa.set(clave, { clave, nombre: x.nombre, codigo: null, familia: x.familia, clase: datos.stock.familias.find((f) => f.id === x.familia)?.clase || 'C', ubicacion: '', deNota: true });
    }
  }
  for (const [clave, a] of Object.entries(estado.articulos)) mapa.set(clave, { clave, nombre: clave, codigo: null, familia: null, clase: 'C', ubicacion: '', ...mapa.get(clave), ...a });
  for (const clave of vinculadas) mapa.delete(clave);
  const reglas = reglasDeDemanda(datos, estado);
  const desde = primerDia(estado);
  const salidas = salidasPorClave(estado, 'cortes');
  return [...mapa.values()].map((a) => {
    const politica = politicaDeReposicion({
      serie: consumoPorSemana(salidas.get(a.clave) || [], desde, hoy, reglas.semanasMaximo),
      estimadaSemanal: a.demandaSemanal || null, clase: a.clase, plazoDiasHabiles: reglas.plazoLaserDiasHabiles, desvioPlazoSemanas: reglas.desvioPlazoSemanas, lote: a.lote || null,
    }, reglas);
    return completar(a, politica, hay.get(itemCorte(a.clave)) ?? null, enCamino(estado, a.clave));
  });
}

/** Chapas que se usan o se contaron. */
export function listaDeChapas(estado, datos, hoy = diaDe(new Date())) {
  const claves = new Set(estado.movimientos.filter((m) => m.item.startsWith('chapa:')).map((m) => m.item.slice(6)));
  for (const c of Object.values(estado.consumos)) for (const x of c.chapas) claves.add(x.clave);
  for (const r of estado.recortes) claves.add(r.clave);
  const reglas = reglasDeDemanda(datos, estado);
  const hay = existencias(estado);
  const desde = primerDia(estado);
  const salidas = salidasPorClave(estado, 'chapas');
  return [...claves].map((clave) => {
    const politica = politicaDeReposicion({
      serie: consumoPorSemana(salidas.get(clave) || [], desde, hoy, reglas.semanasMaximo),
      clase: reglas.claseChapa, plazoDiasHabiles: reglas.plazoChapaDiasHabiles,
    }, reglas);
    return completar({ clave, nombre: nombreDeChapa(clave, datos.materiales), clase: reglas.claseChapa, recortes: recortesDisponibles(estado, clave).length }, politica, hay.get(itemChapa(clave)) ?? null, 0);
  }).sort((a, b) => a.nombre.localeCompare(b.nombre));
}

function salidasPorClave(estado, campo) {
  const mapa = new Map();
  for (const c of Object.values(estado.consumos)) {
    for (const x of c[campo]) {
      const clave = campo === 'cortes' ? (estado.vinculos[x.clave] || x.clave) : x.clave;
      if (!mapa.has(clave)) mapa.set(clave, []);
      mapa.get(clave).push({ fecha: c.fecha, cantidad: x.cantidad });
    }
  }
  return mapa;
}

function completar(articulo, politica, existencia, camino) {
  let situacion = existencia === null ? 'sin_contar' : 'bien';
  if (existencia !== null && existencia < 0) situacion = 'negativo';
  else if (existencia === 0) situacion = 'agotado';
  else if (existencia !== null && politica.puntoPedido !== undefined && existencia + camino <= politica.puntoPedido) situacion = 'pedir';
  return { ...articulo, existencia, enCamino: camino, politica, situacion, aPedir: cantidadAPedir(politica, existencia, camino) };
}

// ---------- vincular y pedir al láser ----------

/** "Esta pieza de la nota es, en el depósito, esta otra": pasa su historia y descuenta de ahí. */
export function vincular(estado, desde, hacia, quien = null) {
  if (!hacia || desde === hacia) throw new Error('Elegí con qué pieza del depósito se corresponde');
  if (estado.vinculos[hacia]) throw new Error('Esa pieza ya está vinculada con otra');
  const vinculos = { ...estado.vinculos, [desde]: hacia };
  for (const [k, v] of Object.entries(vinculos)) if (v === desde) vinculos[k] = hacia;
  // Lo que ya se había descontado de la pieza sin vincular (desde el último conteo del destino) se pasa.
  const ultimo = estado.movimientos.map((m, i) => (m.item === itemCorte(hacia) && m.tipo === 'conteo' ? i : -1)).reduce((a, b) => Math.max(a, b), -1);
  const pendiente = ultimo < 0 ? 0 : estado.movimientos.slice(ultimo + 1).filter((m) => m.item === itemCorte(desde) && (m.tipo === 'consumo' || m.tipo === 'anula')).reduce((s, m) => s + m.cantidad, 0);
  return {
    ...estado, vinculos,
    movimientos: pendiente ? estado.movimientos.concat(movimiento({ item: itemCorte(hacia), tipo: 'ajuste', cantidad: pendiente, detalle: 'consumo de la pieza vinculada', quien })) : estado.movimientos,
    consumos: Object.fromEntries(Object.entries(estado.consumos).map(([id, c]) => [id, c.cortes.some((x) => x.clave === desde) ? { ...c, cortes: juntar(c.cortes.map((x) => (x.clave === desde ? { ...x, clave: hacia } : x))) } : c])),
  };
}
const juntar = (cortes) => cortes.reduce((lista, c) => {
  const igual = lista.find((x) => x.clave === c.clave);
  if (igual) igual.cantidad += c.cantidad; else lista.push({ ...c });
  return lista;
}, []);

/** Pedido al láser: queda "en camino" hasta que llega. */
export function pedirAlLaser(estado, lineas, datos, hoy = diaDe(new Date())) {
  const validas = lineas.map((l) => ({ ...l, cantidad: leerNumero(l.cantidad) })).filter((l) => l.cantidad > 0);
  if (!validas.length) throw new Error('El pedido no tiene ninguna pieza con cantidad');
  if (validas.some((l) => !Number.isInteger(l.cantidad))) throw new Error('Las cantidades van en piezas enteras');
  const numero = estado.pedidos.reduce((m, p) => Math.max(m, p.numero), 0) + 1;
  const llega = sumarDiasHabiles(hoy, reglasDeDemanda(datos, estado).plazoLaserDiasHabiles, datos.produccion?.diasHabiles);
  return { ...estado, pedidos: estado.pedidos.concat({ id: crearId('ped'), numero, fecha: hoy, llega, estado: 'pedido', lineas: validas }) };
}

/** Llegó el pedido: lo que llegó entra al stock (puede ser distinto de lo pedido). */
export function recibirPedido(estado, pedidoId, recibidas, quien = null, hoy = diaDe(new Date())) {
  const pedido = estado.pedidos.find((p) => p.id === pedidoId);
  if (!pedido || pedido.estado !== 'pedido') throw new Error('Ese pedido ya se recibió o se anuló');
  const lineas = pedido.lineas.map((l) => ({ ...l, recibida: Math.max(0, leerNumero(recibidas[l.clave] ?? l.cantidad) || 0) }));
  const hay = existencias(estado);
  const movimientos = lineas.filter((l) => l.recibida > 0).map((l) => movimiento({
    // Lo que nunca se contó sigue "sin contar": no se sabe qué había antes de esta entrada.
    item: itemCorte(l.clave), tipo: 'entrada', cantidad: l.recibida, quien, detalle: `pedido al láser Nº ${pedido.numero}${hay.has(itemCorte(l.clave)) ? '' : ' (falta contar)'}`,
  }));
  return { ...estado, movimientos: estado.movimientos.concat(movimientos), pedidos: estado.pedidos.map((p) => (p.id === pedidoId ? { ...p, estado: 'recibido', recibido: hoy, lineas } : p)) };
}

export const anularPedido = (estado, pedidoId) => ({ ...estado, pedidos: estado.pedidos.map((p) => (p.id === pedidoId && p.estado === 'pedido' ? { ...p, estado: 'anulado' } : p)) });
