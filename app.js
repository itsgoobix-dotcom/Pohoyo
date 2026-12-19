
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { TransformControls } from "three/addons/controls/TransformControls.js";

const viewport = document.getElementById("viewport");
const status = document.getElementById("status");
const objectInfo = document.getElementById("objectInfo");

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x292a2d);

const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 1000);
camera.position.set(6, 5, 8);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.domElement.style.touchAction = "none";
viewport.appendChild(renderer.domElement);

const orbit = new OrbitControls(camera, renderer.domElement);
orbit.enableDamping = true;
orbit.dampingFactor = 0.07;
orbit.target.set(0, 0, 0);
orbit.minDistance = 2;
orbit.maxDistance = 50;
orbit.update();

scene.add(new THREE.HemisphereLight(0xffffff, 0x555566, 2));

const sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.position.set(5, 9, 7);
sun.castShadow = true;
scene.add(sun);

const grid = new THREE.GridHelper(40, 40, 0x777777, 0x454545);
grid.position.y = -0.76;
scene.add(grid);

const axes = new THREE.AxesHelper(5);
axes.position.y = -0.75;
scene.add(axes);

const objects = [];
let selectedObject = null;
let objectCount = 0;
let currentTool = "move";

const transform = new TransformControls(camera, renderer.domElement);
transform.setMode("translate");
transform.setSpace("world");
transform.setSize(0.9);
scene.add(transform.getHelper());

transform.addEventListener("dragging-changed", event => {
  orbit.enabled = !event.value;
});

transform.addEventListener("objectChange", updateObjectInfo);

function setStatus(message) {
  if (status) status.textContent = message;
}

function makeMaterial(color = 0x999da5) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.72,
    metalness: 0.04
  });
}

function addEdgeOutline(mesh) {
  const edgeGeometry = new THREE.EdgesGeometry(mesh.geometry);
  const edgeMaterial = new THREE.LineBasicMaterial({
    color: 0x292929,
    transparent: true,
    opacity: 0.8
  });

  const edges = new THREE.LineSegments(edgeGeometry, edgeMaterial);
  edges.name = "meshEdges";
  mesh.add(edges);
  mesh.userData.edgeLines = edges;
}

function addObject(type, initial = false) {
  let geometry;

  if (type === "Cube") {
    geometry = new THREE.BoxGeometry(1.5, 1.5, 1.5);
  } else if (type === "Sphere") {
    geometry = new THREE.SphereGeometry(0.85, 32, 24);
  } else if (type === "Cylinder") {
    geometry = new THREE.CylinderGeometry(0.7, 0.7, 1.5, 32);
  }

  if (!geometry) return;

  const mesh = new THREE.Mesh(geometry, makeMaterial());
  objectCount++;
  mesh.name = type + "_" + objectCount;
  mesh.position.set(0, 0, 0);
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  addEdgeOutline(mesh);
  scene.add(mesh);
  objects.push(mesh);

  selectObject(mesh);
  setStatus(initial ? "Erzu workspace ready" : type + " added");
}

function selectObject(mesh) {
  selectedObject = mesh;

  if (mesh) {
    transform.attach(mesh);
    setStatus("Selected: " + mesh.name);
  } else {
    transform.detach();
    setStatus("Nothing selected");
  }

  updateObjectInfo();
}

function updateObjectInfo() {
  if (!objectInfo) return;

  if (!selectedObject) {
    objectInfo.textContent = "No object selected";
    return;
  }

  const p = selectedObject.position;
  const r = selectedObject.rotation;
  const s = selectedObject.scale;

  objectInfo.innerHTML = `
    <strong>${selectedObject.name}</strong><br><br>
    <b>POSITION</b><br>
    X: ${p.x.toFixed(2)}<br>
    Y: ${p.y.toFixed(2)}<br>
    Z: ${p.z.toFixed(2)}<br><br>
    <b>ROTATION</b><br>
    X: ${THREE.MathUtils.radToDeg(r.x).toFixed(1)}°<br>
    Y: ${THREE.MathUtils.radToDeg(r.y).toFixed(1)}°<br>
    Z: ${THREE.MathUtils.radToDeg(r.z).toFixed(1)}°<br><br>
    <b>SCALE</b><br>
    X: ${s.x.toFixed(2)}<br>
    Y: ${s.y.toFixed(2)}<br>
    Z: ${s.z.toFixed(2)}
  `;
}

function setTool(tool) {
  currentTool = tool;

  const modes = {
    move: "translate",
    rotate: "rotate",
    scale: "scale"
  };

  if (modes[tool]) {
    transform.setMode(modes[tool]);
    transform.enabled = true;
  }

  document.querySelectorAll(".tools button").forEach(button => {
    button.classList.remove("active-tool");
    button.style.borderColor = "";
  });

  const button = document.getElementById(tool + "Tool");
  if (button) {
    button.classList.add("active-tool");
    button.style.borderColor = "#ff9d35";
  }

  setStatus(tool.toUpperCase() + " tool");
}

function deleteSelected() {
  if (!selectedObject) {
    setStatus("Select an object first");
    return;
  }

  transform.detach();
  scene.remove(selectedObject);

  selectedObject.traverse(child => {
    if (child.geometry) child.geometry.dispose();

    if (child.material) {
      if (Array.isArray(child.material)) {
        child.material.forEach(material => material.dispose());
      } else {
        child.material.dispose();
      }
    }
  });

  const index = objects.indexOf(selectedObject);
  if (index !== -1) objects.splice(index, 1);

  selectedObject = null;
  updateObjectInfo();
  setStatus("Object deleted");
}

document.getElementById("addCube")?.addEventListener("click", () => addObject("Cube"));
document.getElementById("addSphere")?.addEventListener("click", () => addObject("Sphere"));
document.getElementById("addCylinder")?.addEventListener("click", () => addObject("Cylinder"));

document.getElementById("moveTool")?.addEventListener("click", () => setTool("move"));
document.getElementById("rotateTool")?.addEventListener("click", () => setTool("rotate"));
document.getElementById("scaleTool")?.addEventListener("click", () => setTool("scale"));
document.getElementById("deleteObject")?.addEventListener("click", deleteSelected);

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();

function selectFromPointer(event) {
  const rect = renderer.domElement.getBoundingClientRect();

  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(objects, false);

  if (hits.length) {
    selectObject(hits[0].object);
  } else {
    selectObject(null);
  }
}

let pointerStart = null;

renderer.domElement.addEventListener("pointerdown", event => {
  if (event.button !== 0) return;

  pointerStart = {
    x: event.clientX,
    y: event.clientY
  };
});

renderer.domElement.addEventListener("pointerup", event => {
  if (!pointerStart) return;

  const distance = Math.hypot(
    event.clientX - pointerStart.x,
    event.clientY - pointerStart.y
  );

  pointerStart = null;

  if (distance < 7 && !transform.dragging) {
    selectFromPointer(event);
  }
});

renderer.domElement.addEventListener("pointercancel", () => {
  pointerStart = null;
});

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

addObject("Cube", true);
setTool("move");

function animate() {
  requestAnimationFrame(animate);
  orbit.update();
  renderer.render(scene, camera);
}

animate();
