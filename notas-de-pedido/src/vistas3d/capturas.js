// =============================================================
// capturas.js
// "Fotos" 3D chicas para las tarjetas de renglón y para la impresión.
// Se usa UN SOLO dibujador escondido para todas las fotos, porque los
// navegadores permiten pocos dibujos 3D (contextos WebGL) abiertos a la vez.
// =============================================================

import * as THREE from 'three';
import { construirModelo } from './modelo.js';
import { encuadrar, DIRECCIONES_VISTA } from './encuadre.js';
import { planearVistaCortada, ladoDelPerfil } from '../logica/vistaCortada.js';
import { renglonParaEl3d } from '../logica/frente.js';
import { aplicarVistaCortada, marcasDeCortes } from './vistaCortada3d.js';

let renderer = null;
let escena = null;
let camara = null;

function preparar() {
  if (renderer) return;
  renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, logarithmicDepthBuffer: true });
  escena = new THREE.Scene();
  escena.background = new THREE.Color('#ffffff');
  escena.add(new THREE.HemisphereLight(0xffffff, 0x8899aa, 1.6));
  const luz = new THREE.DirectionalLight(0xffffff, 1.6);
  luz.position.set(1, 2, 1.5);
  escena.add(luz);
  camara = new THREE.PerspectiveCamera(30, 1, 0.1, 50000);
}

/** Los carteles miran siempre a la cámara, así que sobresalen de la caja de la pieza: se aleja hasta que entren enteros. */
function alejarHastaVerCarteles(modelo, centro) {
  for (let vuelta = 0; vuelta < 3; vuelta++) {
    camara.updateMatrixWorld();
    modelo.updateMatrixWorld(true);
    let maximo = 0;
    modelo.traverse((o) => {
      if (!o.isSprite || !o.visible || !o.userData.cartel) return;
      const p = o.getWorldPosition(new THREE.Vector3()).applyMatrix4(camara.matrixWorldInverse);
      for (const signo of [-1, 1]) {
        const punta = new THREE.Vector3(p.x + signo * o.scale.x / 2, p.y + signo * o.scale.y / 2, p.z).applyMatrix4(camara.projectionMatrix);
        maximo = Math.max(maximo, Math.abs(punta.x), Math.abs(punta.y));
      }
    });
    if (maximo <= 0.98) return;
    camara.position.sub(centro).multiplyScalar(maximo / 0.96).add(centro);
  }
}

/**
 * @returns {string} imagen PNG como texto "data:image/png;base64,…"
 */
export function capturarRenglon(renglon, datos, ancho = 320, alto = 220) {
  preparar();
  renderer.setSize(ancho, alto, false);
  camara.aspect = ancho / alto;

  const modelo = construirModelo(renglon, datos);
  escena.add(modelo);
  // Plegado muy largo: vista cortada (se ven las puntas, las tapas y las boquetas).
  const paraVer = renglonParaEl3d(renglon);
  const plan = planearVistaCortada(paraVer, datos.config);
  if (plan) {
    aplicarVistaCortada(modelo, plan);
    const pieza = modelo.children.find((o) => o.userData.esPiezaPrincipal);
    modelo.add(marcasDeCortes(plan, pieza?.userData.geometria2d, pieza?.userData.geometria2dFinal, ladoDelPerfil(paraVer, datos.config)));
  }
  // En la foto (chica) los carteles (FRENTE, izq., der., corte) se agrandan según el tamaño de la pieza.
  const tamano = new THREE.Box3().setFromObject(modelo).getSize(new THREE.Vector3());
  const altoCartel = Math.max(tamano.x, tamano.y, tamano.z) * 0.06;
  const conFrente = modelo.children.some((o) => o.userData.esCartelFrente);
  modelo.traverse((o) => {
    if (!o.isSprite) return;
    // Lo que se sacó en cada corte ya lo marca la línea de corte; con el frente, el largo va en la descripción.
    if (o.userData.esCartelDeCorte || (conFrente && o.parent?.userData.esRegla)) o.visible = false;
    else if (o.userData.cartel && o.scale.y < altoCartel) o.scale.set(altoCartel * 4, altoCartel, 1);
  });

  const centro = encuadrar(camara, modelo, DIRECCIONES_VISTA.iso, 1.05);
  alejarHastaVerCarteles(modelo, centro);

  renderer.render(escena, camara);
  const imagen = renderer.domElement.toDataURL('image/png');

  escena.remove(modelo);
  modelo.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { m.map?.dispose(); m.dispose(); });
  });
  return imagen;
}
