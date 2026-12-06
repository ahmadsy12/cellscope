import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { loadManifest, loadU8 } from './data.js';
import { listEmbeddings, loadPositions, loadPreservation } from './embeddings.js';
import { initEmbeddingUI } from './ui-embeddings.js';
import { renderViews, updateAspect, isSplit } from './compare.js';
import { stepMorph, isMorphing } from './morph.js';
import { initLasso } from './lasso.js';
import { setSelection, clearSelection } from './selection.js';
import { initPanel, requestCellExplanation } from './panel.js';
import { connect } from './socket.js';

const appEl = document.getElementById('app');
const hudEl = document.getElementById('hud');
const tooltipEl = document.getElementById('tooltip');

function updateHud() {
  const cs = window.cs;
  if (!cs || !cs.manifest) return;
  const parts = [`cells: ${cs.manifest.n_cells}`];
  if (cs.embedding) parts.push(`emb: ${cs.embedding}`);
  if (cs.activeGene) parts.push(`gene: ${cs.activeGene}`);
  if (cs.socketStatus) parts.push(`ws: ${cs.socketStatus}`);
  hudEl.textContent = parts.join(' | ');
}

function applyGeneColors(symbol, values) {
  const cs = window.cs;
  if (!cs || !cs.points) return;
  const n = cs.manifest.n_cells;
  const colors = new Float32Array(n * 3);
  let maxVal = 0;
  for (let i = 0; i < n; i++) {
    const v = values[i] ?? 0;
    if (v > maxVal) maxVal = v;
  }
  const denom = maxVal > 0 ? maxVal : 1;
  for (let i = 0; i < n; i++) {
    const t = Math.max(0, Math.min(1, (values[i] ?? 0) / denom));
    colors[3 * i] = 0.15 + 0.85 * t;
    colors[3 * i + 1] = 0.25 * (1 - t) + 0.65 * t;
    colors[3 * i + 2] = 0.85 * (1 - t) + 0.15 * t;
  }
  const colorAttr = cs.points.geometry.getAttribute('color');
  if (colorAttr) {
    colorAttr.array.set(colors);
    colorAttr.needsUpdate = true;
  }
  cs.activeGene = symbol;
  updateHud();
}

function applyClusterColors(clusters) {
  const cs = window.cs;
  if (!cs || !cs.points) return;
  const n = cs.manifest.n_cells;
  const palette = [
    [0.25, 0.62, 0.95],
    [0.95, 0.45, 0.35],
    [0.25, 0.82, 0.55],
    [0.95, 0.75, 0.25],
    [0.68, 0.42, 0.92],
    [0.25, 0.82, 0.85],
    [0.92, 0.42, 0.72],
    [0.62, 0.85, 0.32],
  ];
  const colors = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const c = Math.abs(Number(clusters[i] ?? 0)) % palette.length;
    const [r, g, b] = palette[c];
    colors[3 * i] = r;
    colors[3 * i + 1] = g;
    colors[3 * i + 2] = b;
  }
  const colorAttr = cs.points.geometry.getAttribute('color');
  if (colorAttr) {
    colorAttr.array.set(colors);
    colorAttr.needsUpdate = true;
  }
  cs.activeGene = null;
  updateHud();
}

async function init() {
  const manifest = await loadManifest();
  const embeddings = listEmbeddings(manifest);
  const initialEmb = embeddings[0];
  const n = manifest.n_cells;
  window.cs = { manifest, embedding: initialEmb };

  const clusterEntry = manifest.obs && manifest.obs.cluster;
  const clusters = clusterEntry
    ? (clusterEntry.dtype === 'uint32'
        ? new Uint32Array(await (await fetch('/data/' + clusterEntry.file)).arrayBuffer())
        : await loadU8('/data/' + clusterEntry.file))
    : new Uint8Array(n);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0f1117);

  const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.01, 500);
  camera.position.set(0, 0, 4.5);

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  appEl.replaceChildren(renderer.domElement);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;

  const geometry = new THREE.BufferGeometry();
  const initialPos = new Float32Array(await loadPositions(initialEmb));
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(initialPos), 3));
  geometry.setAttribute('aPosB', new THREE.BufferAttribute(new Float32Array(initialPos), 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  geometry.setAttribute('aSelected', new THREE.BufferAttribute(new Uint8Array(n), 1));
  geometry.computeBoundingSphere();

  const material = new THREE.PointsMaterial({
    size: 0.045,
    vertexColors: true,
    transparent: true,
    opacity: 0.88,
  });

  const points = new THREE.Points(geometry, material);
  scene.add(points);

  const uniforms = {
    uMix: { value: 0 },
    uDimOthers: { value: 0 },
  };

  window.cs = {
    ...window.cs,
    manifest,
    scene,
    camera,
    renderer,
    controls,
    points,
    material,
    uniforms,
    embedding: initialEmb,
    clusters,
    activeGene: null,
    socketStatus: 'connecting...',
    onEmbeddingChanged: async (name) => {
      window.cs.embedding = name;
      await loadPreservation(name);
      updateHud();
    },
  };

  applyClusterColors(clusters);
  initEmbeddingUI();

  initPanel((symbol, data) => {
    const values = data && data.values ? data.values : data;
    applyGeneColors(symbol, values);
  });

  initLasso((indices, mode) => {
    setSelection(indices, mode);
  });

  document.addEventListener('socketstatus', (e) => {
    window.cs.socketStatus = e.detail;
    updateHud();
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') clearSelection();
  });

  window.addEventListener('resize', () => {
    updateAspect();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  let downPos = null;
  renderer.domElement.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || e.shiftKey) return;
    downPos = { x: e.clientX, y: e.clientY };
  });

  renderer.domElement.addEventListener('pointerup', (e) => {
    if (!downPos || e.button !== 0 || e.shiftKey) return;
    const dist = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
    downPos = null;
    if (dist > 5 || !window.cs || !window.cs.points) return;

    const posAttr = window.cs.points.geometry.getAttribute('position');
    const posBAttr = window.cs.points.geometry.getAttribute('aPosB');
    const mix = isMorphing() && window.cs.uniforms?.uMix ? window.cs.uniforms.uMix.value : 0;
    if (!posAttr) return;

    const rect = renderer.domElement.getBoundingClientRect();
    const viewW = isSplit() ? rect.width / 2 : rect.width;
    const localX = (e.clientX - rect.left) % viewW;
    const mx = (localX / viewW) * 2 - 1;
    const my = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    window.cs.points.updateWorldMatrix(true, false);
    camera.updateMatrixWorld();
    const m = new THREE.Matrix4()
      .multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      .multiply(window.cs.points.matrixWorld);
    const el = m.elements;

    let bestIdx = -1;
    let bestD2 = 0.008;
    for (let i = 0; i < posAttr.count; i++) {
      let x = posAttr.getX(i);
      let y = posAttr.getY(i);
      let z = posAttr.getZ(i);
      if (mix > 0 && posBAttr) {
        x += (posBAttr.getX(i) - x) * mix;
        y += (posBAttr.getY(i) - y) * mix;
        z += (posBAttr.getZ(i) - z) * mix;
      }
      const w = el[3] * x + el[7] * y + el[11] * z + el[15];
      if (w <= 0) continue;
      const sx = (el[0] * x + el[4] * y + el[8] * z + el[12]) / w;
      const sy = (el[1] * x + el[5] * y + el[9] * z + el[13]) / w;
      const dx = sx - mx;
      const dy = sy - my;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        bestIdx = i;
      }
    }

    if (bestIdx >= 0) {
      if (tooltipEl) tooltipEl.textContent = `Cell #${bestIdx} (cluster ${clusters[bestIdx] ?? '?'})`;
      requestCellExplanation(bestIdx);
    } else {
      const st = document.getElementById('de-status');
      if (st) st.textContent = 'No cell under cursor — zoom in or click closer to a point';
    }
  });

  connect();
  updateHud();

  function animate(now = performance.now()) {
    requestAnimationFrame(animate);
    stepMorph(now);
    controls.update();
    renderViews();
  }
  animate();
}

init();
