
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { TransformControls } from "three/addons/controls/TransformControls.js";

/* ---------------------------------
   ERZU 3D STUDIO
---------------------------------- */

const viewport = document.getElementById("viewport");

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x303136);

const camera = new THREE.PerspectiveCamera(
  45,
  viewport.clientWidth / viewport.clientHeight,
  0.1,
  1000
);

camera.position.set(6, 5, 7);
camera.lookAt(0, 0, 0);

const renderer = new THREE.WebGLRenderer({
  antialias: true,
  alpha: false
});

renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(viewport.clientWidth, viewport.clientHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;

viewport.appendChild(renderer.domElement);

/* ---------------------------------
   LIGHTING AND WORLD
---------------------------------- */

scene.add(new THREE.HemisphereLight(0xffffff, 0x454550, 2));

const mainLight = new THREE.DirectionalLight(0xffffff, 2.2);
mainLight.position.set(5, 8, 6);
mainLight.castShadow = true;
scene.add(mainLight);

const grid = new THREE.GridHelper(40, 40, 0x666a75, 0x45474e);
grid.position.y = -0.01;
scene.add(grid);

const axes = new THREE.AxesHelper(2.5);
scene.add(axes);

/* ---------------------------------
   CAMERA CONTROLS
---------------------------------- */

const orbit = new OrbitControls(camera, renderer.domElement);
orbit.enableDamping = true;
orbit.dampingFactor = 0.07;
orbit.target.set(0, 0, 0);
orbit.enablePan = true;
orbit.minDistance = 2;
orbit.maxDistance = 60;

/* ---------------------------------
   TRANSFORM GIZMO
---------------------------------- */

const transform = new TransformControls(camera, renderer.domElement);
transform.setMode("translate");
transform.setSpace("world");
transform.setSize(0.85);
scene.add(transform.getHelper());

transform.addEventListener("dragging-changed", event => {
  orbit.enabled = !event.value;
});

transform.addEventListener("objectChange", () => {
  updateObjectInfo();
});

/* ---------------------------------
   EDITOR STATE
---------------------------------- */

const objects = [];
let selectedObject = null;
let selectedFace = null;
let editMode = false;
let selectionMode = "face";
let outline = null;
let faceHighlight = null;

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();

const undoStack = [];
const redoStack = [];

const material = new THREE.MeshStandardMaterial({
  color: 0x9ca5b5,
  roughness: 0.55,
  metalness: 0.08
});

const selectedMaterial = new THREE.MeshStandardMaterial({
  color: 0x9ca5b5,
  roughness: 0.5,
  metalness: 0.05
});

/* ---------------------------------
   HISTORY
---------------------------------- */

function saveHistory() {
  const snapshot = objects.map(object => ({
    name: object.name,
    geometry: object.geometry.clone(),
    position: object.position.clone(),
    rotation: object.rotation.clone(),
    scale: object.scale.clone(),
    color: object.material.color.clone(),
    type: object.userData.type
  }));

  undoStack.push(snapshot);

  if (undoStack.length > 30) {
    undoStack.shift();
  }

  redoStack.length = 0;
}

function restoreSnapshot(snapshot) {
  clearSelection();

  for (const object of [...objects]) {
    scene.remove(object);
    object.geometry.dispose();
    objects.splice(objects.indexOf(object), 1);
  }

  for (const data of snapshot) {
    const object = new THREE.Mesh(
      data.geometry.clone(),
      new THREE.MeshStandardMaterial({
        color: data.color.clone(),
        roughness: 0.55,
        metalness: 0.08
      })
    );

    object.name = data.name;
    object.position.copy(data.position);
    object.rotation.copy(data.rotation);
    object.scale.copy(data.scale);
    object.userData.type = data.type;

    scene.add(object);
    objects.push(object);
  }

  selectedObject = objects[0] || null;

  if (selectedObject) {
    selectObject(selectedObject);
  }

  updateOutliner();
  updateObjectInfo();
}

function undo() {
  if (!undoStack.length) return;

  const current = objects.map(object => ({
    name: object.name,
    geometry: object.geometry.clone(),
    position: object.position.clone(),
    rotation: object.rotation.clone(),
    scale: object.scale.clone(),
    color: object.material.color.clone(),
    type: object.userData.type
  }));

  redoStack.push(current);
  restoreSnapshot(undoStack.pop());
}

function redo() {
  if (!redoStack.length) return;

  const current = objects.map(object => ({
    name: object.name,
    geometry: object.geometry.clone(),
    position: object.position.clone(),
    rotation: object.rotation.clone(),
    scale: object.scale.clone(),
    color: object.material.color.clone(),
    type: object.userData.type
  }));

  undoStack.push(current);
  restoreSnapshot(redoStack.pop());
}

/* ---------------------------------
   OBJECT CREATION
---------------------------------- */

function addObject(type, initial = false) {
  if (!initial) saveHistory();

  let geometry;
  let name;

  if (type === "Cube") {
    geometry = new THREE.BoxGeometry(2, 2, 2);
    name = "Cube";
  } else if (type === "Sphere") {
    geometry = new THREE.SphereGeometry(1, 32, 24);
    name = "Sphere";
  } else if (type === "Cylinder") {
    geometry = new THREE.CylinderGeometry(1, 1, 2, 32);
    name = "Cylinder";
  } else {
    return;
  }

  const object = new THREE.Mesh(
    geometry,
    material.clone()
  );

  object.name = name;
  object.userData.type = type;
  object.position.set(
    initial ? 0 : (Math.random() - 0.5) * 2,
    initial ? 1 : 1,
    initial ? 0 : (Math.random() - 0.5) * 2
  );

  object.castShadow = true;
  object.receiveShadow = true;

  scene.add(object);
  objects.push(object);

  selectObject(object);
  updateOutliner();
}

/* ---------------------------------
   SELECTION AND OUTLINE
---------------------------------- */

function clearSelection() {
  transform.detach();

  if (outline) {
    scene.remove(outline);
    outline.geometry.dispose();
    outline.material.dispose();
    outline = null;
  }

  if (faceHighlight) {
    scene.remove(faceHighlight);
    faceHighlight.geometry.dispose();
    faceHighlight.material.dispose();
    faceHighlight = null;
  }

  selectedFace = null;
}

function createOutline(object) {
  if (outline) {
    scene.remove(outline);
    outline.geometry.dispose();
    outline.material.dispose();
  }

  const edgeGeometry = new THREE.EdgesGeometry(object.geometry);

  outline = new THREE.LineSegments(
    edgeGeometry,
    new THREE.LineBasicMaterial({
      color: 0xff9638,
      depthTest: false,
      transparent: true
    })
  );

  outline.renderOrder = 10;
  object.add(outline);
}

function selectObject(object) {
  if (!object) return;

  clearSelection();

  selectedObject = object;

  if (!editMode) {
    transform.attach(object);
    createOutline(object);
  }

  updateOutliner();
  updateObjectInfo();
}

function selectFace(faceIndex) {
  if (!selectedObject || faceIndex === undefined) return;

  selectedFace = faceIndex;

  if (faceHighlight) {
    scene.remove(faceHighlight);
    faceHighlight.geometry.dispose();
    faceHighlight.material.dispose();
  }

  const geometry = selectedObject.geometry;
  const position = geometry.getAttribute("position");

  const start = faceIndex * 3;

  if (start + 2 >= position.count) return;

  const points = [];

  for (let i = 0; i < 3; i++) {
    points.push(
      new THREE.Vector3(
        position.getX(start + i),
        position.getY(start + i),
        position.getZ(start + i)
      )
    );
  }

  const highlightGeometry = new THREE.BufferGeometry();
  highlightGeometry.setFromPoints(points);

  faceHighlight = new THREE.Mesh(
    highlightGeometry,
    new THREE.MeshBasicMaterial({
      color: 0xff9638,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.55,
      depthTest: false
    })
  );

  faceHighlight.position.copy(selectedObject.position);
  faceHighlight.rotation.copy(selectedObject.rotation);
  faceHighlight.scale.copy(selectedObject.scale);
  faceHighlight.renderOrder = 11;

  scene.add(faceHighlight);
}

/* ---------------------------------
   EDIT MODE
---------------------------------- */

function setEditMode(enabled) {
  editMode = enabled;
  selectedFace = null;

  transform.detach();

  if (outline) {
    scene.remove(outline);
    outline.geometry.dispose();
    outline.material.dispose();
    outline = null;
  }

  if (!editMode && selectedObject) {
    createOutline(selectedObject);
    transform.attach(selectedObject);
  }

  document.getElementById("status").textContent =
    editMode ? "EDIT MODE" : "OBJECT MODE";

  document.getElementById("modeLabel").textContent =
    editMode ? "EDIT MODE" : "OBJECT MODE";

  document.getElementById("objectModeButton").classList.toggle(
    "active", !editMode
  );

  document.getElementById("editModeFooter").classList.toggle(
    "active", editMode
  );

  document.getElementById("editModeButton").classList.toggle(
    "active", editMode
  );

  if (selectedObject && !editMode) {
    selectObject(selectedObject);
  }
}

/* ---------------------------------
   MESH EDITING
---------------------------------- */

// Rebuilds the selected triangular face and its connecting sides.
// This changes the object's actual geometry, not just its appearance.

function getSelectedTriangle() {
  if (!selectedObject || selectedFace === null) return null;

  const geometry = selectedObject.geometry;
  const position = geometry.getAttribute("position");
  const start = selectedFace * 3;

  if (start + 2 >= position.count) return null;

  return [
    new THREE.Vector3(
      position.getX(start),
      position.getY(start),
      position.getZ(start)
    ),
    new THREE.Vector3(
      position.getX(start + 1),
      position.getY(start + 1),
      position.getZ(start + 1)
    ),
    new THREE.Vector3(
      position.getX(start + 2),
      position.getY(start + 2),
      position.getZ(start + 2)
    )
  ];
}

function replaceSelectedTriangle(newTriangles) {
  if (!selectedObject || selectedFace === null) return;

  const oldGeometry = selectedObject.geometry;
  const oldPosition = oldGeometry.getAttribute("position");

  const newPositions = [];

  for (let i = 0; i < oldPosition.count; i += 3) {
    if (i / 3 === selectedFace) continue;

    for (let j = 0; j < 3; j++) {
      newPositions.push(
        oldPosition.getX(i + j),
        oldPosition.getY(i + j),
        oldPosition.getZ(i + j)
      );
    }
  }

  for (const triangle of newTriangles) {
    for (const vertex of triangle) {
      newPositions.push(vertex.x, vertex.y, vertex.z);
    }
  }

  const geometry = new THREE.BufferGeometry();

  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(newPositions, 3)
  );

  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();

  selectedObject.geometry = geometry;
  oldGeometry.dispose();

  if (outline) {
    scene.remove(outline);
    outline.geometry.dispose();
    outline.material.dispose();
    outline = null;
  }

  if (faceHighlight) {
    scene.remove(faceHighlight);
    faceHighlight.geometry.dispose();
    faceHighlight.material.dispose();
    faceHighlight = null;
  }

  selectedFace = null;
  updateObjectInfo();
}

function extrudeFace() {
  const triangle = getSelectedTriangle();
  if (!triangle) return;

  saveHistory();

  const [a, b, c] = triangle;

  const normal = new THREE.Triangle(a, b, c)
    .getNormal(new THREE.Vector3())
    .normalize();

  const distance = 0.65;

  const na = a.clone().addScaledVector(normal, distance);
  const nb = b.clone().addScaledVector(normal, distance);
  const nc = c.clone().addScaledVector(normal, distance);

  replaceSelectedTriangle([
    [na, nb, nc],
    [a, b, nb],
    [a, nb, na],
    [b, c, nc],
    [b, nc, nb],
    [c, a, na],
    [c, na, nc]
  ]);

  createOutline(selectedObject);
}

function insetFace(amount = 0.22) {
  const triangle = getSelectedTriangle();
  if (!triangle) return;

  saveHistory();

  const [a, b, c] = triangle;

  const center = new THREE.Vector3()
    .add(a)
    .add(b)
    .add(c)
    .multiplyScalar(1 / 3);

  const na = a.clone().lerp(center, amount);
  const nb = b.clone().lerp(center, amount);
  const nc = c.clone().lerp(center, amount);

  replaceSelectedTriangle([
    [na, nb, nc],
    [a, b, nb],
    [a, nb, na],
    [b, c, nc],
    [b, nc, nb],
    [c, a, na],
    [c, na, nc]
  ]);

  createOutline(selectedObject);
}

/* ---------------------------------
   POINTER SELECTION
---------------------------------- */

function getPointerPosition(event) {
  const rect = renderer.domElement.getBoundingClientRect();

  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
}

renderer.domElement.addEventListener("pointerdown", event => {
  if (transform.dragging) return;

  getPointerPosition(event);
  raycaster.setFromCamera(pointer, camera);

  const hits = raycaster.intersectObjects(objects, false);

  if (!hits.length) {
    if (!editMode) {
      clearSelection();
      selectedObject = null;
      updateOutliner();
      updateObjectInfo();
    }
    return;
  }

  const hit = hits[0];

  if (editMode) {
    if (selectedObject !== hit.object) {
      selectObject(hit.object);
      setEditMode(true);
    }

    if (selectionMode === "face") {
      selectFace(hit.faceIndex);
    }

    return;
  }

  selectObject(hit.object);
});

/* ---------------------------------
   TOOL BUTTONS
---------------------------------- */

function setToolMode(mode, buttonId) {
  transform.setMode(mode);

  document.querySelectorAll(".tool").forEach(button => {
    button.classList.remove("active");
  });

  document.getElementById(buttonId)?.classList.add("active");
}

document.getElementById("selectTool").addEventListener("click", () => {
  transform.detach();

  if (selectedObject && !editMode) {
    createOutline(selectedObject);
  }

  document.querySelectorAll(".tool").forEach(button => {
    button.classList.remove("active");
  });

  document.getElementById("selectTool").classList.add("active");
});

document.getElementById("moveTool").addEventListener("click", () => {
  setToolMode("translate", "moveTool");
});

document.getElementById("rotateTool").addEventListener("click", () => {
  setToolMode("rotate", "rotateTool");
});

document.getElementById("scaleTool").addEventListener("click", () => {
  setToolMode("scale", "scaleTool");
});

document.getElementById("addCube").addEventListener("click", () => {
  addObject("Cube");
});

document.getElementById("addSphere").addEventListener("click", () => {
  addObject("Sphere");
});

document.getElementById("addCylinder").addEventListener("click", () => {
  addObject("Cylinder");
});

document.getElementById("deleteObject").addEventListener("click", () => {
  if (!selectedObject) return;

  saveHistory();

  clearSelection();
  scene.remove(selectedObject);

  const index = objects.indexOf(selectedObject);

  if (index !== -1) {
    objects.splice(index, 1);
  }

  selectedObject.geometry.dispose();
  selectedObject.material.dispose();

  selectedObject = null;

  updateOutliner();
  updateObjectInfo();
});

document.getElementById("editModeButton").addEventListener("click", () => {
  setEditMode(!editMode);
});

document.getElementById("objectModeButton").addEventListener("click", () => {
  setEditMode(false);
});

document.getElementById("editModeFooter").addEventListener("click", () => {
  setEditMode(true);
});

/* ---------------------------------
   EDIT SELECTION BUTTONS
---------------------------------- */

function setSelectionMode(mode, buttonId) {
  selectionMode = mode;

  document.querySelectorAll(".mode-button").forEach(button => {
    button.classList.remove("active");
  });

  document.getElementById(buttonId).classList.add("active");
}

document.getElementById("vertexMode").addEventListener("click", () => {
  setSelectionMode("vertex", "vertexMode");
});

document.getElementById("edgeMode").addEventListener("click", () => {
  setSelectionMode("edge", "edgeMode");
});

document.getElementById("faceMode").addEventListener("click", () => {
  setSelectionMode("face", "faceMode");
});

document.getElementById("extrudeTool").addEventListener("click", () => {
  if (editMode) extrudeFace();
});

document.getElementById("insetTool").addEventListener("click", () => {
  if (editMode) insetFace();
});

document.getElementById("bevelTool").addEventListener("click", () => {
  if (editMode) insetFace(0.12);
});

/* ---------------------------------
   OUTLINER
---------------------------------- */

function updateOutliner() {
  const list = document.getElementById("objectList");
  list.innerHTML = "";

  for (const object of objects) {
    const row = document.createElement("button");

    row.className =
      "object-row" +
      (object === selectedObject ? " selected" : "");

    row.innerHTML =
      `<span class="object-symbol">◈</span>` +
      `<span>${object.name}</span>`;

    row.addEventListener("click", () => {
      if (editMode) setEditMode(false);
      selectObject(object);
    });

    list.appendChild(row);
  }
}

/* ---------------------------------
   PROPERTIES
---------------------------------- */

function updateObjectInfo() {
  const info = document.getElementById("objectInfo");

  if (!selectedObject) {
    info.textContent = "Select an object";
    return;
  }

  const p = selectedObject.position;
  const r = selectedObject.rotation;
  const s = selectedObject.scale;

  info.innerHTML = `
    <b>${selectedObject.name}</b><br>
    LOCATION<br>
    X: ${p.x.toFixed(2)}<br>
    Y: ${p.y.toFixed(2)}<br>
    Z: ${p.z.toFixed(2)}<br>
    <br>
    ROTATION<br>
    X: ${(THREE.MathUtils.radToDeg(r.x)).toFixed(1)}°<br>
    Y: ${(THREE.MathUtils.radToDeg(r.y)).toFixed(1)}°<br>
    Z: ${(THREE.MathUtils.radToDeg(r.z)).toFixed(1)}°<br>
    <br>
    SCALE<br>
    X: ${s.x.toFixed(2)}<br>
    Y: ${s.y.toFixed(2)}<br>
    Z: ${s.z.toFixed(2)}
  `;
}

/* ---------------------------------
   PANEL TABS
---------------------------------- */

const outlinerTab = document.getElementById("outlinerTab");
const propertiesTab = document.getElementById("propertiesTab");
const outlinerPanel = document.getElementById("outlinerPanel");
const propertiesPanel = document.getElementById("propertiesPanel");

outlinerTab.addEventListener("click", () => {
  outlinerTab.classList.add("active");
  propertiesTab.classList.remove("active");
  outlinerPanel.hidden = false;
  propertiesPanel.hidden = true;
});

propertiesTab.addEventListener("click", () => {
  propertiesTab.classList.add("active");
  outlinerTab.classList.remove("active");
  propertiesPanel.hidden = false;
  outlinerPanel.hidden = true;
});

/* ---------------------------------
   PANEL COLLAPSE
---------------------------------- */

document.getElementById("collapsePanel").addEventListener("click", () => {
  const panel = document.getElementById("sidePanel");
  panel.hidden = !panel.hidden;

  setTimeout(resizeRenderer, 50);
});

/* ---------------------------------
   UNDO / REDO
---------------------------------- */

document.getElementById("undoButton").addEventListener("click", undo);
document.getElementById("redoButton").addEventListener("click", redo);

/* ---------------------------------
   RESIZE
---------------------------------- */

function resizeRenderer() {
  const width = viewport.clientWidth;
  const height = viewport.clientHeight;

  if (!width || !height) return;

  camera.aspect = width / height;
  camera.updateProjectionMatrix();

  renderer.setSize(width, height);
}

const resizeObserver = new ResizeObserver(resizeRenderer);
resizeObserver.observe(viewport);

window.addEventListener("resize", resizeRend
