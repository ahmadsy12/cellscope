import * as THREE from 'three';
import { loadPositions } from './embeddings.js';

let split = false, sceneB = null, pointsB = null, dividerEl = null;

function ensureDivider() {
  if (dividerEl) return dividerEl;
  dividerEl = document.createElement('div');
  dividerEl.id = 'compare-divider';
  dividerEl.style.cssText = [
    'position:fixed',
    'top:0',
    'bottom:0',
    'left:50%',
    'width:2px',
    'transform:translateX(-50%)',
    'background:rgba(255,255,255,0.28)',
    'pointer-events:none',
    'z-index:5',
    'display:none',
  ].join(';');
  document.body.appendChild(dividerEl);
  return dividerEl;
}

export async function showCompare(name) {
  const { points, material, scene } = window.cs;
  const geo = new THREE.BufferGeometry();
  for (const [key, attr] of Object.entries(points.geometry.attributes)) {
    if (key === 'position' || key === 'aPosB') continue;
    if (key === 'color') {
      const clonedColor = new THREE.BufferAttribute(new Float32Array(attr.array), attr.itemSize);
      clonedColor.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('color', clonedColor);
    } else {
      geo.setAttribute(key, attr);
    }
  }
  const pos = new THREE.BufferAttribute(new Float32Array(await loadPositions(name)), 3);
  geo.setAttribute('position', pos);
  geo.setAttribute('aPosB', pos);
  if (pointsB) pointsB.geometry.dispose();
  pointsB = new THREE.Points(geo, material);
  window.cs.pointsB = pointsB;
  sceneB = new THREE.Scene();
  sceneB.background = scene.background;
  if (points.onBeforeRender) pointsB.onBeforeRender = points.onBeforeRender;
  sceneB.add(pointsB);
  split = true;
  ensureDivider().style.display = 'block';
  updateAspect();
}

export function hideCompare() {
  split = false;
  if (window.cs) window.cs.pointsB = null;
  if (dividerEl) dividerEl.style.display = 'none';
  updateAspect();
}

export const isSplit = () => split;
export const getComparePoints = () => (split ? pointsB : null);

export function updateAspect() {
  const { camera } = window.cs;
  camera.aspect = (split ? window.innerWidth / 2 : window.innerWidth) / window.innerHeight;
  camera.updateProjectionMatrix();
}

export function renderViews() {
  const { renderer, scene, camera } = window.cs;
  if (!split || window.cs?.renderer?.xr?.isPresenting) {
    renderer.render(scene, camera);
    return;
  }
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setScissorTest(true);
  renderer.setViewport(0, 0, w / 2, h);
  renderer.setScissor(0, 0, w / 2, h);
  renderer.render(scene, camera);
  renderer.setViewport(w / 2, 0, w / 2, h);
  renderer.setScissor(w / 2, 0, w / 2, h);
  renderer.render(sceneB, camera);
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, w, h);
}
