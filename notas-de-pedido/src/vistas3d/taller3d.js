// =============================================================
// taller3d.js
// Vista 3D del Taller de chapa: muestra el modelo (logica/taller.js) y avisa qué cara se tocó y en
// qué punto. No sabe de herramientas: eso es de pantallas/taller.js.
// La cara de arriba de la chapa va clara y la de abajo oscura, para ubicarse al plegar.
// =============================================================

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { encuadrar } from './encuadre.js';
import { marcosDeCaras, alEspacio, arosDeTubo, contornoDeHueco, ladoDe } from '../logica/taller.js';

const DIRECCIONES = { iso: [-0.7, 0.8, 1], arriba: [0, 1, 0.001], frente: [0, 0.001, 1], costado: [1, 0.001, 0] };

/**
 * @param {HTMLElement} contenedor
 * @param {{alTocar: (info: {pieza, cara, punto, cerca: Function}|null) => void}} opciones
 */
export function crearTaller3d(contenedor, { alTocar }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.domElement.classList.add('lienzo-3d');
  contenedor.append(renderer.domElement);
  const escena = new THREE.Scene();
  escena.background = new THREE.Color('#eef1f4');
  escena.add(new THREE.HemisphereLight(0xffffff, 0x8899aa, 1.7));
  const luz = new THREE.DirectionalLight(0xffffff, 1.5);
  luz.position.set(-0.6, 2, 1.4);
  escena.add(luz);
  const camara = new THREE.PerspectiveCamera(35, 1, 0.1, 50000);
  const controles = new OrbitControls(camara, renderer.domElement);
  controles.enableDamping = true;

  // El modelo trabaja con Z para arriba y Three con Y: se gira el grupo entero.
  const grupo = new THREE.Group();
  grupo.rotation.x = -Math.PI / 2;
  escena.add(grupo);
  const material = (color, lado) => new THREE.MeshStandardMaterial({ color, side: lado, metalness: 0.25, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  const juego = (arriba, abajo) => [material(arriba, THREE.FrontSide), material(abajo, THREE.BackSide)];
  const MATERIALES = { normal: juego('#dfe5ea', '#8fa1b3'), elegida: juego('#ffd9a8', '#e0a35c'), nueva: juego('#ffb257', '#d98524') };
  const lineas = { normal: new THREE.LineBasicMaterial({ color: '#1b2733' }), nueva: new THREE.LineBasicMaterial({ color: '#c24e00' }) };
  const marcaLinea = new THREE.LineBasicMaterial({ color: '#d94400', depthTest: false });
  const marcaPunto = new THREE.PointsMaterial({ color: '#d94400', size: 11, sizeAttenuation: false, depthTest: false });
  const marcaGruesa = new THREE.MeshBasicMaterial({ color: '#d94400', depthTest: false, transparent: true, opacity: 0.85 });

  let ultimo = null; // { modelo, plegado, marcos: Map(piezaId → Map) }

  function vaciar() {
    grupo.traverse((o) => o.geometry?.dispose());
    grupo.clear();
  }
  const v3 = (p) => new THREE.Vector3(...p);
  const agregarAro = (puntos, mat) => grupo.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(puntos.map(v3)), mat));

  /**
   * @param {object} modelo
   * @param {{plegado?: number, elegido?: {pieza, cara, hueco}, conocidos?: Set<string>, marca?: {pieza, cara, puntos, borde}}} opciones
   *   conocidos = ids que ya estaban: lo que no está ahí se pinta como "nuevo" (vista previa)
   */
  function mostrar(modelo, { plegado = 1, elegido = null, conocidos = null, marca = null } = {}) {
    vaciar();
    ultimo = { modelo, plegado, marcos: new Map() };
    for (const p of modelo.piezas) {
      const nuevaPieza = conocidos && !conocidos.has(p.id);
      if (p.tipo === 'tubo') {
        const { abajo, arriba } = arosDeTubo(p, 48);
        const indices = abajo.flatMap((_, i) => { const j = (i + 1) % 48; return [i, j, 48 + j, i, 48 + j, 48 + i]; });
        const geo = new THREE.BufferGeometry().setFromPoints([...abajo, ...arriba].map(v3));
        geo.setIndex(indices);
        geo.computeVertexNormals();
        ponerMallas(geo, elegido?.pieza === p.id ? 'elegida' : (nuevaPieza ? 'nueva' : 'normal'), { pieza: p.id, cara: null }, null);
        agregarAro(abajo, lineas.normal);
        agregarAro(arriba, lineas.normal);
        continue;
      }
      const marcos = marcosDeCaras(p, plegado);
      ultimo.marcos.set(p.id, marcos);
      for (const cara of p.caras) {
        const marco = marcos.get(cara.id);
        const forma = new THREE.Shape(cara.puntos.map(([x, y]) => new THREE.Vector2(x, y)));
        for (const h of cara.huecos) forma.holes.push(new THREE.Path(contornoDeHueco(h).map(([x, y]) => new THREE.Vector2(x, y))));
        const nueva = nuevaPieza || (conocidos && !conocidos.has(cara.id));
        const esta = elegido?.pieza === p.id && elegido.cara === cara.id;
        const matriz = new THREE.Matrix4().makeBasis(v3(marco.x), v3(marco.y), v3(marco.z)).setPosition(v3(marco.o));
        ponerMallas(new THREE.ShapeGeometry(forma), nueva ? 'nueva' : (esta ? 'elegida' : 'normal'), { pieza: p.id, cara: cara.id }, matriz);
        agregarAro(cara.puntos.map((q) => alEspacio(marco, q)), nueva ? lineas.nueva : lineas.normal);
        for (const h of cara.huecos) agregarAro(contornoDeHueco(h).map((q) => alEspacio(marco, q)), (conocidos && !conocidos.has(h.id)) || (esta && elegido.hueco === h.id) ? marcaLinea : lineas.normal);
        if (marca?.pieza === p.id && marca.cara === cara.id) dibujarMarca(marca, cara, marco);
      }
    }
  }

  function ponerMallas(geometria, juegoDe, datos, matriz) {
    for (const mat of MATERIALES[juegoDe]) {
      const malla = new THREE.Mesh(geometria, mat);
      if (matriz) { malla.matrixAutoUpdate = false; malla.matrix.copy(matriz); }
      malla.userData = datos;
      grupo.add(malla);
    }
  }

  function dibujarMarca(marca, cara, marco) {
    if (marca.borde && cara.bordes.includes(marca.borde)) {
      const l = ladoDe(cara, marca.borde);
      const [a, b] = [l.p, l.q].map((q) => v3(alEspacio(marco, q)));
      const grueso = camara.position.distanceTo(controles.target) * 0.004;
      const tubo = new THREE.Mesh(new THREE.CylinderGeometry(grueso, grueso, a.distanceTo(b), 8), marcaGruesa);
      tubo.position.copy(a).lerp(b, 0.5);
      tubo.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
      tubo.renderOrder = 5;
      grupo.add(tubo);
    }
    if (marca.puntos?.length) {
      const geo = new THREE.BufferGeometry().setFromPoints(marca.puntos.map((q) => v3(alEspacio(marco, q))));
      const puntos = new THREE.Points(geo, marcaPunto);
      const linea = new THREE.Line(geo, marcaLinea);
      puntos.renderOrder = linea.renderOrder = 6;
      grupo.add(linea, puntos);
    }
  }

  // ---------- tocar (sin confundirlo con girar la cámara) ----------

  const rayo = new THREE.Raycaster();
  let apoyo = null;
  renderer.domElement.addEventListener('pointerdown', (e) => { apoyo = [e.clientX, e.clientY]; });
  renderer.domElement.addEventListener('pointerup', (e) => {
    if (!apoyo || Math.hypot(e.clientX - apoyo[0], e.clientY - apoyo[1]) > 6 || !ultimo) return;
    apoyo = null;
    const rect = renderer.domElement.getBoundingClientRect();
    const [mx, my] = [e.clientX - rect.left, e.clientY - rect.top];
    rayo.setFromCamera(new THREE.Vector2((mx / rect.width) * 2 - 1, 1 - (my / rect.height) * 2), camara);
    const [golpe] = rayo.intersectObjects(grupo.children.filter((o) => o.isMesh && o.userData.pieza), false);
    const enPantalla = (p) => { const q = grupo.localToWorld(v3(p)).project(camara); return { x: ((q.x + 1) / 2) * rect.width, y: ((1 - q.y) / 2) * rect.height, z: q.z }; };
    let punto = null;
    if (golpe?.object.userData.cara) {
      const marco = ultimo.marcos.get(golpe.object.userData.pieza).get(golpe.object.userData.cara);
      const q = grupo.worldToLocal(golpe.point.clone()).sub(v3(marco.o));
      punto = [q.dot(v3(marco.x)), q.dot(v3(marco.y))];
    }
    alTocar({
      pieza: golpe?.object.userData.pieza ?? null, cara: golpe?.object.userData.cara ?? null, punto,
      // Distancia en píxeles del toque a un segmento de una cara (para elegir lados y puntas con puntería de dedo).
      aSegmento(piezaId, caraId, a, b) {
        const marco = ultimo.marcos.get(piezaId)?.get(caraId);
        if (!marco) return Infinity;
        const [p, q] = [a, b].map((x) => enPantalla(alEspacio(marco, x)));
        const [dx, dy] = [q.x - p.x, q.y - p.y];
        const t = Math.max(0, Math.min(1, ((mx - p.x) * dx + (my - p.y) * dy) / (dx * dx + dy * dy || 1)));
        // A igual distancia gana lo que está más cerca de la cámara.
        return Math.hypot(mx - p.x - t * dx, my - p.y - t * dy) + (p.z + (q.z - p.z) * t);
      },
    });
  });

  // ---------- cámara ----------

  let vistaActual = 'iso';
  let movida = false;
  controles.addEventListener('start', () => { movida = true; });
  function vista(nombre = vistaActual) {
    vistaActual = nombre;
    movida = false;
    const caja = new THREE.Box3();
    grupo.updateMatrixWorld(true);
    grupo.children.filter((o) => o.isMesh).forEach((o) => { if (!o.matrixAutoUpdate) o.updateMatrixWorld(true); caja.expandByObject(o); });
    if (caja.isEmpty()) caja.set(v3([-20, 0, -20]), v3([20, 5, 20]));
    controles.target.copy(encuadrar(camara, caja, v3(DIRECCIONES[nombre]).normalize(), 1.2));
    controles.update();
  }
  const ajustar = () => {
    const [w, hh] = [contenedor.clientWidth, contenedor.clientHeight];
    if (!w || !hh) return;
    renderer.setSize(w, hh, false);
    camara.aspect = w / hh;
    camara.updateProjectionMatrix();
    if (!movida) vista();
  };
  const observador = new ResizeObserver(ajustar);
  observador.observe(contenedor);
  ajustar();

  let activo = true;
  (function cuadro() {
    if (!activo) return;
    controles.update();
    renderer.render(escena, camara);
    requestAnimationFrame(cuadro);
  }());

  return {
    mostrar, vista,
    /** Reencuadra solo si el vendedor no movió la cámara. */
    acomodar() { if (!movida) vista(); },
    destruir() { activo = false; observador.disconnect(); vaciar(); controles.dispose(); renderer.dispose(); renderer.domElement.remove(); },
  };
}
