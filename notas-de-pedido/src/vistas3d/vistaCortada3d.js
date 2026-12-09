// =============================================================
// vistaCortada3d.js
// Aplica la "vista cortada" (ver logica/vistaCortada.js) a un objeto 3D ya
// armado: saca el largo que no tiene nada (cortando las caras de la chapa y
// las líneas que lo cruzan), corre cada parte que se ve para que queden
// cerca, y marca cada corte con el perfil en las dos orillas y un cartel
// con el largo que se sacó ("≈ 4,20 m").
//
// Se cambia la geometría (no la pieza): las cotas siguen con sus textos
// reales y lo que se fabrica no cambia.
// =============================================================

import * as THREE from 'three';
import { formatearNumero } from '../logica/numeros.js';
import { crearEtiqueta } from './modelo.js';

const COLOR_CORTE = 0x8a1c1c;

/**
 * Corta y corre todo lo que cuelga de `raiz` (mallas, líneas y carteles).
 * @param {THREE.Object3D} raiz
 * @param {object} plan  lo que devuelve planearVistaCortada()
 */
export function aplicarVistaCortada(raiz, plan) {
  if (!plan) return;
  raiz.updateMatrixWorld(true);
  const raizInversa = raiz.matrixWorld.clone().invert();
  const objetos = [];
  raiz.traverse((o) => objetos.push(o));
  for (const objeto of objetos) {
    // Matriz del objeto relativa a la raíz (la raíz puede no estar en el origen).
    const matriz = raizInversa.clone().multiply(objeto.matrixWorld);
    if (objeto.isSprite) {
      correrPosicion(objeto, plan, raiz);
    } else if (objeto.isMesh && objeto.geometry?.attributes?.position) {
      reemplazarGeometria(objeto, cortarMalla(objeto.geometry, matriz, plan));
    } else if (objeto.isLineSegments && objeto.geometry?.attributes?.position) {
      reemplazarGeometria(objeto, cortarSegmentos(objeto.geometry, matriz, plan));
    } else if (objeto.isLine && objeto.geometry?.attributes?.position) {
      reemplazarGeometria(objeto, correrVertices(objeto.geometry, matriz, plan));
    }
  }
}

/** Corre la posición de un punto dado en coordenadas de `ancla` (para las etiquetas HTML de las cotas). */
export function correrPunto(posicion, ancla, plan) {
  if (!plan) return posicion;
  ancla.updateMatrixWorld(true);
  const mundo = posicion.clone().applyMatrix4(ancla.matrixWorld);
  mundo.z = plan.aMostrado(mundo.z);
  return mundo.applyMatrix4(ancla.matrixWorld.clone().invert());
}

/**
 * Marcas de cada corte: el contorno del perfil en las dos orillas y el cartel con lo que se sacó.
 * @param {{puntos: Array<{x,y}>}} geometriaInicio  perfil en la punta izquierda
 * @param {{puntos: Array<{x,y}>}|null} geometriaFinal  perfil en la punta derecha (con pendiente)
 */
export function marcasDeCortes(plan, geometriaInicio, geometriaFinal, ladoCm) {
  const grupo = new THREE.Group();
  grupo.userData.esMarcaDeCorte = true;
  if (!plan || !geometriaInicio?.puntos?.length) return grupo;
  const final = geometriaFinal || geometriaInicio;
  const material = new THREE.LineBasicMaterial({ color: COLOR_CORTE });
  const perfilEn = (zReal) => {
    const t = plan.largoCm > 0 ? zReal / plan.largoCm : 0;
    return geometriaInicio.puntos.map((p, i) => {
      const q = final.puntos[i] || p;
      return { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t };
    });
  };
  for (const hueco of plan.huecos) {
    let maxY = -Infinity;
    for (const [zReal, zMostrado] of [[hueco.desde, hueco.mostradoDesde], [hueco.hasta, hueco.mostradoHasta]]) {
      const puntos = perfilEn(zReal);
      // Contorno con un serrucho chiquito (como la línea de corte de los planos).
      const serrucho = [];
      puntos.forEach((p, i) => {
        serrucho.push(new THREE.Vector3(p.x, p.y, zMostrado));
        const siguiente = puntos[i + 1];
        if (siguiente) {
          serrucho.push(new THREE.Vector3((p.x + siguiente.x) / 2, (p.y + siguiente.y) / 2, zMostrado + (i % 2 ? 1 : -1) * ladoCm * 0.04));
        }
        maxY = Math.max(maxY, p.y);
      });
      grupo.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(serrucho), material));
    }
    const cartel = crearEtiqueta(`≈ ${formatearNumero(hueco.ocultoCm / 100, 2)} m`, Math.max(ladoCm * 0.3, 2.5));
    cartel.position.set(0, maxY + ladoCm * 0.45, (hueco.mostradoDesde + hueco.mostradoHasta) / 2);
    const xs = geometriaInicio.puntos.map((p) => p.x);
    cartel.position.x = (Math.min(...xs) + Math.max(...xs)) / 2;
    cartel.userData.esCartelDeCorte = true;
    cartel.userData.texto = `corte ≈ ${formatearNumero(hueco.ocultoCm / 100, 2)} m`;
    grupo.add(cartel);
  }
  return grupo;
}

// -------------------------------------------------------------

function reemplazarGeometria(objeto, nueva) {
  if (!nueva || nueva === objeto.geometry) return;
  objeto.geometry.dispose();
  objeto.geometry = nueva;
}

function correrPosicion(objeto, plan, raiz) {
  const padre = objeto.parent || raiz;
  const mundo = objeto.position.clone().applyMatrix4(padre.matrixWorld);
  const z = plan.aMostrado(mundo.z);
  if (Math.abs(z - mundo.z) < 1e-9) return;
  mundo.z = z;
  objeto.position.copy(mundo.applyMatrix4(padre.matrixWorld.clone().invert()));
  objeto.updateMatrixWorld(true);
}

/** Rango Z (en la raíz) de una geometría. */
function rangoZ(geometria, matriz) {
  const posiciones = geometria.attributes.position;
  const v = new THREE.Vector3();
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < posiciones.count; i++) {
    v.fromBufferAttribute(posiciones, i).applyMatrix4(matriz);
    min = Math.min(min, v.z);
    max = Math.max(max, v.z);
  }
  return { min, max };
}

const cruzaAlgunHueco = (rango, plan) => plan.huecos.some((h) => rango.max > h.desde + 1e-6 && rango.min < h.hasta - 1e-6);

/** Solo corre los vértices (sin cortar). */
function correrVertices(geometria, matriz, plan) {
  const nueva = geometria.clone();
  const posiciones = nueva.attributes.position;
  const inversa = matriz.clone().invert();
  const v = new THREE.Vector3();
  let cambio = false;
  for (let i = 0; i < posiciones.count; i++) {
    v.fromBufferAttribute(posiciones, i).applyMatrix4(matriz);
    const z = plan.aMostrado(v.z);
    if (Math.abs(z - v.z) > 1e-9) cambio = true;
    v.z = z;
    v.applyMatrix4(inversa);
    posiciones.setXYZ(i, v.x, v.y, v.z);
  }
  if (!cambio) {
    nueva.dispose();
    return geometria;
  }
  posiciones.needsUpdate = true;
  nueva.computeBoundingBox();
  nueva.computeBoundingSphere();
  return nueva;
}

/**
 * Corta los triángulos que cruzan un hueco (se queda con lo de antes y lo de después) y corre todo.
 * Los atributos (normal, uv) se interpolan en las orillas.
 */
function cortarMalla(geometria, matriz, plan) {
  if (!cruzaAlgunHueco(rangoZ(geometria, matriz), plan)) return correrVertices(geometria, matriz, plan);
  const fuente = geometria.index ? geometria.toNonIndexed() : geometria;
  const nombres = ['position', 'normal', 'uv'].filter((n) => fuente.attributes[n]);
  const tamanos = nombres.map((n) => fuente.attributes[n].itemSize);
  const leer = (i) => {
    const vertice = {};
    nombres.forEach((n, k) => {
      const a = fuente.attributes[n];
      vertice[n] = Array.from({ length: tamanos[k] }, (_, c) => a.array[i * tamanos[k] + c]);
    });
    vertice.z = new THREE.Vector3(...vertice.position).applyMatrix4(matriz).z;
    return vertice;
  };
  const mezclar = (a, b, t) => {
    const vertice = {};
    for (const n of nombres) vertice[n] = a[n].map((valor, c) => valor + (b[n][c] - valor) * t);
    vertice.z = a.z + (b.z - a.z) * t;
    return vertice;
  };

  const salida = Object.fromEntries(nombres.map((n) => [n, []]));
  const grupos = fuente.groups?.length ? fuente.groups : [{ start: 0, count: fuente.attributes.position.count, materialIndex: 0 }];
  const gruposNuevos = [];
  for (const grupo of grupos) {
    const inicioGrupo = salida.position.length / 3;
    for (let i = grupo.start; i + 2 < grupo.start + grupo.count; i += 3) {
      let poligonos = [[leer(i), leer(i + 1), leer(i + 2)]];
      for (const hueco of plan.huecos) {
        const siguientes = [];
        for (const p of poligonos) {
          const zs = p.map((v) => v.z);
          if (Math.max(...zs) <= hueco.desde + 1e-6 || Math.min(...zs) >= hueco.hasta - 1e-6) {
            siguientes.push(p);
            continue;
          }
          const antes = recortar(p, (v) => hueco.desde - v.z, mezclar);
          const despues = recortar(p, (v) => v.z - hueco.hasta, mezclar);
          if (antes.length >= 3) siguientes.push(antes);
          if (despues.length >= 3) siguientes.push(despues);
        }
        poligonos = siguientes;
      }
      for (const p of poligonos) {
        for (let k = 1; k + 1 < p.length; k++) {
          for (const v of [p[0], p[k], p[k + 1]]) for (const n of nombres) salida[n].push(...v[n]);
        }
      }
    }
    gruposNuevos.push({ start: inicioGrupo, count: salida.position.length / 3 - inicioGrupo, materialIndex: grupo.materialIndex });
  }
  if (fuente !== geometria) fuente.dispose();

  const nueva = new THREE.BufferGeometry();
  nombres.forEach((n, k) => nueva.setAttribute(n, new THREE.Float32BufferAttribute(salida[n], tamanos[k])));
  if (geometria.groups?.length) for (const g of gruposNuevos) nueva.addGroup(g.start, g.count, g.materialIndex);
  const corrida = correrVertices(nueva, matriz, plan);
  if (corrida !== nueva) nueva.dispose();
  return corrida;
}

/** Sutherland–Hodgman contra un plano: se queda con los vértices donde distancia(v) >= 0. */
function recortar(poligono, distancia, mezclar) {
  const resultado = [];
  for (let i = 0; i < poligono.length; i++) {
    const a = poligono[i];
    const b = poligono[(i + 1) % poligono.length];
    const da = distancia(a);
    const db = distancia(b);
    if (da >= 0) resultado.push(a);
    if ((da >= 0) !== (db >= 0)) resultado.push(mezclar(a, b, da / (da - db)));
  }
  return resultado;
}

/** Corta los segmentos de línea que cruzan un hueco. */
function cortarSegmentos(geometria, matriz, plan) {
  if (!cruzaAlgunHueco(rangoZ(geometria, matriz), plan)) return correrVertices(geometria, matriz, plan);
  const fuente = geometria.index ? geometria.toNonIndexed() : geometria;
  const posiciones = fuente.attributes.position;
  const zDe = (p) => p.clone().applyMatrix4(matriz).z;
  const salida = [];
  for (let i = 0; i + 1 < posiciones.count; i += 2) {
    let tramos = [[new THREE.Vector3().fromBufferAttribute(posiciones, i), new THREE.Vector3().fromBufferAttribute(posiciones, i + 1)]];
    for (const hueco of plan.huecos) {
      const siguientes = [];
      for (const [a, b] of tramos) {
        const za = zDe(a);
        const zb = zDe(b);
        const [menor, mayor] = za <= zb ? [a, b] : [b, a];
        const zMenor = Math.min(za, zb);
        const zMayor = Math.max(za, zb);
        if (zMayor <= hueco.desde + 1e-6 || zMenor >= hueco.hasta - 1e-6) {
          siguientes.push([a, b]);
          continue;
        }
        const punto = (z) => menor.clone().lerp(mayor, (z - zMenor) / (zMayor - zMenor));
        if (zMenor < hueco.desde) siguientes.push([menor, punto(hueco.desde)]);
        if (zMayor > hueco.hasta) siguientes.push([punto(hueco.hasta), mayor]);
      }
      tramos = siguientes;
    }
    for (const [a, b] of tramos) salida.push(a, b);
  }
  if (fuente !== geometria) fuente.dispose();
  const nueva = new THREE.BufferGeometry().setFromPoints(salida);
  const corrida = correrVertices(nueva, matriz, plan);
  if (corrida !== nueva) nueva.dispose();
  return corrida;
}
