
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

// MOBILE 3D STUDIO
// Main 3D engine

const viewport = document.getElementById("viewport");
const status = document.getElementById("status");
const objectInfo = document.getElementById("objectInfo");

let selectedObject = null;
let currentTool = "select";
let objectCount = 0;

// Scene
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x171a22);

// Camera
const camera = new THREE.PerspectiveCamera(
  60,
  1,
  0.1,
  1000
);

camera.position.set(6, 5, 8);

// Renderer
const renderer = new THREE.WebGLRenderer({
  antialias: true,
  alpha: false
});

renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
viewport.appendChild(renderer.domElement);

// Camera controls
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.target.set(0, 0, 0);
controls.enablePan = true;
controls.minDistance = 2;
controls.maxDistance = 40;
controls.update();

// Lighting
const ambientLight = new THREE.AmbientLight(0xffffff, 1.4);
scene.add(ambientLight);

const sun = new THREE.DirectionalLight(0xffffff, 2);
sun.position.set(5, 10, 7);
sun.castShadow = true;
scene.add(sun);

// Grid
const grid = new THREE.GridHelper(40, 40, 0x777799, 0x343946);
scene.add(grid);

// Ground
const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(200, 200),
  new THREE.MeshStandardMaterial({
    color: 0x171a22,
    roughness: 1
  })
);

ground.rotation.x = -Math.PI / 2;
ground.position.y = -0.015;
ground.receiveShadow = true;
scene.add(ground);

// Object collection
const objects = [];

function updateStatus(message) {
  status.textContent = message;
}

function updateObjectInfo() {
  if (!selectedObject) {
    objectInfo.textContent = "No object selected";
    return;
  }

  const p = selectedObject.position;
  const r = selectedObject.rotation;
  const s = selectedObject.scale;

  objectInfo.innerHTML = `
    <strong>${selectedObject.name}</strong><br>
    Position<br>
    X: ${p.x.toFixed(2)}<br>
    Y: ${p.y.toFixed(2)}<br>
    Z: ${p.z.toFixed(2)}<br><br>
    Rotation<br>
    X: ${THREE.MathUtils.radToDeg(r.x).toFixed(1)}°<br>
    Y: ${THREE.MathUtils.radToDeg(r.y).toFixed(1)}°<br>
    Z: ${THREE.MathUtils.radToDeg(r.z).toFixed(1)}°<br><br>
    Scale<br>
    X: ${s.x.toFixed(2)}<br>
    Y: ${s.y.toFixed(2)}<br>
    Z: ${s.z.toFixed(2)}
  `;
}

function createMaterial() {
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color().setHSL(
      Math.random(),
      0.55,
      0.58
    ),
    roughness: 0.65,
    metalness: 0.05
  });
}

// Add objects
function addObject(type) {
  let geometry;

  if (type === "Cube") {
    geometry = new THREE.BoxGeometry(1.5, 1.5, 1.5);
  } else if (type === "Sphere") {
    geometry = new THREE.SphereGeometry(0.85, 32, 24);
  } else if (type === "Cylinder") {
    geometry = new THREE.CylinderGeometry(0.7, 0.7, 1.5, 32);
  }

  if (!geometry) return;

  const mesh = new THREE.Mesh(geometry, createMaterial());

  objectCount++;
  mesh.name = type + "_" + objectCount;
  mesh.position.set(0, 0.8, 0);
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  scene.add(mesh);
  objects.push(mesh);

  selectObject(mesh);
  updateStatus(type + " added");
}

// Selection
function selectObject(object) {
  if (selectedObject) {
    selectedObject.material.emissive.setHex(0x000000);
  }

  selectedObject = object;

  if (selectedObject) {
    selectedObject.material.emissive.setHex(0x292044);
    updateStatus("Selected: " + selectedObject.name);
  }

  updateObjectInfo();
}

// Delete
function deleteSelected() {
  if (!selectedObject) {
    updateStatus("Select an object first");
    return;
  }

  scene.remove(selectedObject);
  selectedObject.geometry.dispose();
  selectedObject.material.dispose();

  const index = objects.indexOf(selectedObject);
  if (index !== -1) objects.splice(index, 1);

  selectedObject = null;
  updateObjectInfo();
  updateStatus("Object deleted");
}

// Tool selection
function setTool(tool) {
  currentTool = tool;
  updateStatus(tool.toUpperCase() + " tool selected");

  document.querySelectorAll(".tools button").forEach(button => {
    button.style.borderColor = "";
  });

  const button = document.getElementById(tool + "Tool");
  if (button) button.style.borderColor = "#8b75ff";
}

document.getElementById("addCube").addEventListener("click", () => {
  addObject("Cube");
});

document.getElementById("addSphere").addEventListener("click", () => {
  addObject("Sphere");
});

document.getElementById("addCylinder").addEventListener("click", () => {
  addObject("Cylinder");
});

document.getElementById("moveTool").addEventListener("click", () => {
  setTool("move");
});

document.getElementById("rotateTool").addEventListener("click", () => {
  setTool("rotate");
});

document.getElementById("scaleTool").addEventListener("click", () => {
  setTool("scale");
});

document.getElementById("deleteObject").addEventListener("click", deleteSelected);

// Raycasting
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();

function getIntersections(event) {
  const rect = renderer.domElement.getBoundingClientRect();

  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

  raycaster.setFromCamera(pointer, camera);

  return raycaster.intersectObjects(objects, false);
}

// Touch and mouse transformations
let draggingObject = false;
let lastX = 0;
let lastY = 0;
let dragPlane = new THREE.Plane();
let dragOffset = new THREE.Vector3();
const dragPoint = new THREE.Vector3();
const dragNormal = new THREE.Vector3(0, 0, 1);

renderer.domElement.addEventListener("pointerdown", event => {
  if (event.button !== 0) return;

  const hits = getIntersections(event);

  if (hits.length === 0) {
    if (currentTool === "select") selectObject(null);
    return;
  }

  const clickedObject = hits[0].object;

  if (clickedObject !== selectedObject) {
    selectObject(clickedObject);
  }

  if (currentTool === "select") return;

  draggingObject = true;
  lastX = event.clientX;
  lastY = event.clientY;

  controls.enabled = false;
  renderer.domElement.setPointerCapture(event.pointerId);

  if (currentTool === "move") {
    camera.getWorldDirection(dragNormal);
    dragPlane.setFromNormalAndCoplanarPoint(
      dragNormal,
      selectedObject.position
    );

    raycaster.setFromCamera(pointer, camera);

    if (raycaster.ray.intersectPlane(dragPlane, dragPoint)) {
      dragOffset.copy(selectedObject.position).sub(dragPoint);
    }
  }
});

renderer.domElement.addEventListener("pointermove", event => {
  if (!draggingObject || !selectedObject) return;

  const dx = event.clientX - lastX;
  const dy = event.clientY - lastY;

  lastX = event.clientX;
  lastY = event.clientY;

  if (currentTool === "move") {
    const rect = renderer.domElement.getBoundingClientRect();

    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

    raycaster.setFromCamera(pointer, camera);

    if (raycaster.ray.intersectPlane(dragPlane, dragPoint)) {
      selectedObject.position.copy(dragPoint).add(dragOffset);
    }
  }

  if (currentTool === "rotate") {
    selectedObject.rotation.y += dx * 0.01;
    selectedObject.rotation.x += dy * 0.01;
  }

  if (currentTool === "scale") {
    const amount = Math.exp((dx - dy) * 0.005);
    selectedObject.scale.multiplyScalar(amount);
    selectedObject.scale.clampScalar(0.05, 20);
  }

  updateObjectInfo();
});

function stopDragging(event) {
  draggingObject = false;
  controls.enabled = true;

  if (renderer.domElement.hasPointerCapture(event.pointerId)) {
    renderer.domElement.releasePointerCapture(event.pointerId);
  }
}

renderer.domElement.addEventListener("pointerup", stopDragging);
renderer.domElement.addEventListener("pointercancel", stopDragging);

// Resize
function resize() {
  const width = viewport.clientWidth;
  const height = viewport.clientHeight;

  if (!width || !height) return;

  camera.aspect = width / height;
  camera.updateProjectionMatrix();

  renderer.setSize(width, height);
}

const resizeObserver = new ResizeObserver(resize);
resizeObserver.observe(viewport);
resize();

// Animation
function animate() {
  requestAnimationFrame(animate);
  controls.update();
  renderer.render(scene, camera);
}

animate();

updateStatus("Mobile 3D Studio ready");
