import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { loadManifest, loadF32, loadU8, loadJSON } from './data.js';
import vertexShader from './shaders/points.vert.glsl?raw';
import fragmentShader from './shaders/points.frag.glsl?raw';

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
document.getElementById('app').appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x101114);

const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.01, 100);
camera.position.set(0, 0, 3);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

window.cs = { THREE, renderer, scene, camera, controls };

// ---- CONTENT START ----
const hex = (h) => new THREE.Vector3(((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255);
const PALETTE = [0x4e79a7, 0xf28e2b, 0xe15759, 0x76b7b2, 0x59a14f, 0xedc948,
                 0xb07aa1, 0xff9da7, 0x9c755f, 0xbab0ac, 0x1b9e77, 0x7570b3].map(hex);

const uniforms = {
  uWorldSize: { value: 0.03 },
  uPxPerUnit: { value: 1.0 },
  uHighlight: { value: -1.0 },
  uPalette:   { value: PALETTE },
  uShowExpression: { value: 0.0 },
};

function updatePointScale() {
  const h = renderer.getDrawingBufferSize(new THREE.Vector2()).y;
  uniforms.uPxPerUnit.value = h / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
}
window.addEventListener('resize', updatePointScale);
updatePointScale();

let points = null, material = null, manifest = null, clusterCodes = null, markers = null;
let genesIndex = null;

async function loadCells(embeddingName = 'pca') {
  if (points) {
    scene.remove(points);
    points.geometry.dispose();
  }

  manifest = await loadManifest();
  const emb = manifest.embeddings[embeddingName];
  const nCells = emb.n_cells || manifest.n_cells;
  const isSynthetic = emb.synthetic || false;

  const positions = await loadF32('/data/' + emb.file);
  const clusterFile = isSynthetic ? emb.cluster_file : manifest.obs.cluster.file;
  clusterCodes = await loadU8('/data/' + clusterFile);
  markers = await loadJSON('/data/' + manifest.markers);
  genesIndex = await loadJSON('/data/genes.json');

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aCluster', new THREE.BufferAttribute(clusterCodes, 1));
  geometry.setAttribute('aValue', new THREE.BufferAttribute(new Uint8Array(nCells), 1, true));

  material = new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader });
  points = new THREE.Points(geometry, material);
  scene.add(points);
  window.cs.points = points;

  const label = isSynthetic ? 'SYNTHETIC' : 'PCA';
  hudInfo = `${nCells} cells · ${label} · ${manifest.obs.cluster.categories.length} clusters`;

  populateGeneSelect();
}

function populateGeneSelect() {
  const sel = document.getElementById('geneSelect');
  if (!sel) return;
  sel.innerHTML = '<option value="">Cluster colours</option>';
  for (const g of Object.keys(genesIndex.genes)) {
    const opt = document.createElement('option');
    opt.value = g;
    opt.textContent = g;
    sel.appendChild(opt);
  }
}

async function showGene(gene) {
  if (!gene || !points) {
    uniforms.uShowExpression.value = 0.0;
    hudInfo = `${manifest.n_cells} cells · PCA · ${manifest.obs.cluster.categories.length} clusters`;
    return;
  }
  const info = genesIndex.genes[gene];
  const data = await loadU8('/data/' + info.file);
  points.geometry.attributes.aValue.array.set(data);
  points.geometry.attributes.aValue.needsUpdate = true;
  uniforms.uShowExpression.value = 1.0;
  hudInfo = `${manifest.n_cells} cells · ${gene} (log-norm, 0=not detected, ≥${info.hi.toFixed(2)}=clipped)`;
}

loadCells().catch((err) => { console.error(err); hud.textContent = String(err); });

// Gene selector
const geneSelect = document.createElement('select');
geneSelect.id = 'geneSelect';
geneSelect.style.cssText = 'position:fixed;top:40px;left:10px;z-index:10;padding:4px;';
geneSelect.addEventListener('change', () => showGene(geneSelect.value));
document.body.appendChild(geneSelect);

// Uncertainty button
const uncBtn = document.createElement('button');
uncBtn.textContent = 'Show Uncertainty';
uncBtn.style.cssText = 'position:fixed;top:70px;left:10px;z-index:10;padding:4px;';
uncBtn.addEventListener('click', async () => {
  if (!points) return;
  const data = await loadU8('/data/obs_uncertainty.u8');
  points.geometry.attributes.aValue.array.set(data);
  points.geometry.attributes.aValue.needsUpdate = true;
  uniforms.uShowExpression.value = 1.0;
  hudInfo = 'Uncertainty (higher = brighter) · distance to cluster center';
});
document.body.appendChild(uncBtn);

const tooltip = document.getElementById('tooltip');

function describeCell(i) {
  const label = manifest.obs.cluster.categories[clusterCodes[i]];
  const top = markers.markers[label].slice(0, 3).map((m) => m.gene).join(', ');
  return `cell ${i}<br>cluster ${label}<br>top markers: ${top}`;
}

function showTooltip(i, x, y) {
  if (i < 0) { 
    tooltip.style.display = 'none'; 
    uniforms.uHighlight.value = -1; 
    return; 
  }
  tooltip.innerHTML = describeCell(i);
  tooltip.style.left = x + 14 + 'px';
  tooltip.style.top = y + 14 + 'px';
  tooltip.style.display = 'block';
  uniforms.uHighlight.value = clusterCodes[i];
}

const raycaster = new THREE.Raycaster();
raycaster.params.Points.threshold = 0.015;
const pointer = new THREE.Vector2();

renderer.domElement.addEventListener('pointermove', (e) => {
  if (!points) return;
  pointer.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObject(points);
  if (hits.length > 0) {
    showTooltip(hits[0].index, e.clientX, e.clientY);
  } else {
    showTooltip(-1, 0, 0);
  }
});

function update(dt) {}
// ---- CONTENT END ----

const hud = document.getElementById('hud');
let hudInfo = '';
let frames = 0, last = performance.now(), prev = last;

function animate(now) {
  requestAnimationFrame(animate);
  update((now - prev) / 1000);
  prev = now;
  controls.update();
  renderer.render(scene, camera);

  frames++;
  if (now - last > 500) {
    const fps = Math.round(frames * 1000 / (now - last));
    const r = renderer.info.render;
    hud.textContent = `${hudInfo} · ${r.calls} calls · ${r.points} points · ${fps} FPS`;
    frames = 0; last = now;
  }
}
requestAnimationFrame(animate);