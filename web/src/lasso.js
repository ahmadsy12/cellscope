import * as THREE from 'three';
import { isSplit } from './compare.js';

const overlay = document.getElementById('lasso');
const ctx = overlay ? overlay.getContext('2d') : null;

const MIN_RADIUS = 10;
const MAX_RADIUS = 120;
let brushRadius = 22;
let active = false;
let mode = 'replace';
let selectedSet = new Set();
let lastPointer = { x: null, y: null };
let shiftHeld = false;

function resizeOverlay() {
  if (!overlay) return;
  overlay.width = window.innerWidth;
  overlay.height = window.innerHeight;
}
window.addEventListener('resize', resizeOverlay);
resizeOverlay();

function clampRadius(r) {
  return Math.max(MIN_RADIUS, Math.min(MAX_RADIUS, Math.round(r)));
}

function drawCircleBrush(x, y) {
  if (!ctx || !overlay || x == null || y == null) return;
  ctx.clearRect(0, 0, overlay.width, overlay.height);
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, brushRadius, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#38bdf8';
  ctx.stroke();

  ctx.font = '11px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(226, 232, 240, 0.9)';
  ctx.fillText(`r=${brushRadius}px`, x + brushRadius + 6, y - 4);
  ctx.restore();
}

function cellsInCircle(cx, cy, radius) {
  if (!window.cs || !window.cs.camera || !window.cs.points) return [];
  const { camera, points } = window.cs;
  const pos = points.geometry.attributes.position.array;
  const splitActive = isSplit();
  const width = splitActive ? window.innerWidth / 2 : window.innerWidth;
  const height = window.innerHeight;
  const xOffset = splitActive && cx >= width ? width : 0;
  const r2 = radius * radius;

  camera.updateMatrixWorld();
  const m = new THREE.Matrix4()
    .multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    .multiply(points.matrixWorld);
  const e = m.elements;
  const out = [];

  for (let i = 0; i < pos.length / 3; i++) {
    const x = pos[3 * i], y = pos[3 * i + 1], z = pos[3 * i + 2];
    const w = e[3] * x + e[7] * y + e[11] * z + e[15];
    if (w <= 0) continue;
    const sx = xOffset + ((e[0] * x + e[4] * y + e[8] * z + e[12]) / w + 1) / 2 * width;
    const sy = (1 - (e[1] * x + e[5] * y + e[9] * z + e[13]) / w) / 2 * height;
    const dx = sx - cx;
    const dy = sy - cy;
    if (dx * dx + dy * dy <= r2) out.push(i);
  }
  return out;
}

function applyBrushAt(x, y, onDone) {
  const hits = cellsInCircle(x, y, brushRadius);
  for (const idx of hits) {
    if (mode === 'subtract') selectedSet.delete(idx);
    else selectedSet.add(idx);
  }
  onDone(Array.from(selectedSet), mode);
}

export function initLasso(onDone) {
  if (!overlay || !ctx) return;
  const app = document.getElementById('app');

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Shift') shiftHeld = true;
    if (shiftHeld) {
      if (e.key === '[' || e.key === '-') {
        brushRadius = clampRadius(brushRadius - 4);
        if (lastPointer.x != null) drawCircleBrush(lastPointer.x, lastPointer.y);
      } else if (e.key === ']' || e.key === '=' || e.key === '+') {
        brushRadius = clampRadius(brushRadius + 4);
        if (lastPointer.x != null) drawCircleBrush(lastPointer.x, lastPointer.y);
      }
    }
    if (e.key === 'Escape') {
      selectedSet.clear();
      active = false;
      ctx.clearRect(0, 0, overlay.width, overlay.height);
      if (window.cs && window.cs.controls) window.cs.controls.enabled = true;
    }
  });

  window.addEventListener('keyup', (e) => {
    if (e.key === 'Shift') {
      shiftHeld = false;
      if (!active) ctx.clearRect(0, 0, overlay.width, overlay.height);
    }
  });

  window.addEventListener('wheel', (e) => {
    if (!e.shiftKey && !shiftHeld) return;
    e.preventDefault();
    e.stopPropagation();
    const delta = e.deltaY < 0 ? 4 : -4;
    brushRadius = clampRadius(brushRadius + delta);
    if (lastPointer.x != null) {
      drawCircleBrush(lastPointer.x, lastPointer.y);
      if (active) applyBrushAt(lastPointer.x, lastPointer.y, onDone);
    }
  }, { passive: false, capture: true });

  app.addEventListener('pointerdown', (e) => {
    shiftHeld = Boolean(e.shiftKey);
    lastPointer = { x: e.clientX, y: e.clientY };
    if (!e.shiftKey || !window.cs || !window.cs.controls) return;
    window.cs.controls.enabled = false;
    active = true;
    mode = e.ctrlKey ? 'add' : e.altKey ? 'subtract' : 'replace';
    if (mode === 'replace') selectedSet.clear();

    drawCircleBrush(e.clientX, e.clientY);
    applyBrushAt(e.clientX, e.clientY, onDone);
  }, true);

  window.addEventListener('pointermove', (e) => {
    shiftHeld = Boolean(e.shiftKey);
    lastPointer = { x: e.clientX, y: e.clientY };
    if (e.shiftKey || active) {
      drawCircleBrush(e.clientX, e.clientY);
    } else {
      ctx.clearRect(0, 0, overlay.width, overlay.height);
    }
    if (!active) return;
    applyBrushAt(e.clientX, e.clientY, onDone);
  });

  window.addEventListener('pointerup', (e) => {
    if (!active) return;
    active = false;
    shiftHeld = Boolean(e.shiftKey);
    if (window.cs && window.cs.controls) window.cs.controls.enabled = true;
    if (!shiftHeld) ctx.clearRect(0, 0, overlay.width, overlay.height);
  });
}

export function cellsInPolygon(poly) {
  if (!Array.isArray(poly) || poly.length === 0) return [];
  const [cx, cy] = poly[poly.length - 1];
  return cellsInCircle(cx, cy, brushRadius);
}
