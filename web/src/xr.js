import * as THREE from 'three';
import { VRButton } from 'three/addons/webxr/VRButton.js';
import { XRControllerModelFactory } from 'three/addons/webxr/XRControllerModelFactory.js';

// Tabletop placement choice: overview at comfortable height while allowing grab-and-scale
const XR_SCALE = 0.55;
const XR_POSITION = new THREE.Vector3(0, 1.35, -0.9);

export function initXR({ describe, onCell }) {
  const { renderer, scene, controls, dataGroup } = window.cs;

  renderer.xr.enabled = true;
  document.body.appendChild(VRButton.createButton(renderer));

  renderer.xr.addEventListener('sessionstart', () => {
    dataGroup.scale.setScalar(XR_SCALE);
    dataGroup.position.copy(XR_POSITION);
    controls.enabled = false;
  });

  renderer.xr.addEventListener('sessionend', () => {
    scene.attach(dataGroup);
    dataGroup.scale.setScalar(1);
    dataGroup.position.set(0, 0, 0);
    dataGroup.quaternion.identity();
    controls.enabled = true;
  });

  const panel = makePanel();
  const raycaster = new THREE.Raycaster();
  const models = new XRControllerModelFactory();
  const controllers = [];

  for (let k = 0; k < 2; k++) {
    const controller = renderer.xr.getController(k);
    controller.add(makeRay());
    controller.addEventListener('selectstart', () => select(controller));
    controller.addEventListener('squeezestart', () => controller.attach(dataGroup));
    controller.addEventListener('squeezeend', () => scene.attach(dataGroup));
    scene.add(controller);
    controllers.push(controller);

    const grip = renderer.xr.getControllerGrip(k);
    grip.add(models.createControllerModel(grip));
    scene.add(grip);
  }

  // Hand-locked reference frame on the second controller so it stays accessible without blocking the cloud
  controllers[1].add(panel.mesh);
  panel.mesh.position.set(0, 0.06, -0.12);
  panel.mesh.rotation.x = -0.6;

  panel.write(['Point at a cell and', 'pull the trigger']);

  function select(controller) {
    const { points, uniforms } = window.cs;
    if (!points) return;
    raycaster.setFromXRController(controller);
    const worldSize = uniforms?.uWorldSize?.value ?? points.material?.size ?? 0.055;
    raycaster.params.Points.threshold = worldSize / 2;
    const hit = raycaster.intersectObject(points)[0];
    console.log("XR select hit:", hit ? hit.index : null);
    if (!hit) return;
    panel.write(describe(hit.index));
    onCell(hit.index);
  }

  return { panel, controllers, select };
}

function makeRay() {
  const geometry = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0, -1),
  ]);
  const line = new THREE.Line(geometry, new THREE.LineBasicMaterial({ color: 0xffffff }));
  line.scale.z = 2;
  return line;
}

function makePanel() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.2, 0.1),
    new THREE.MeshBasicMaterial({ map: texture })
  );

  function write(lines) {
    ctx.fillStyle = '#111';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#eee';
    ctx.font = '32px sans-serif';
    lines.forEach((line, i) => ctx.fillText(line, 20, 50 + i * 48));
    texture.needsUpdate = true;
  }

  return { mesh, write, canvas };
}
