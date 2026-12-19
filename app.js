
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
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.domElement.style.touchAction = "none";
viewport.appendChild(renderer.domElement);

const orbit = new OrbitControls(camera, renderer.domElement);
orbit.enableDamping = true;
orbit.target.set(0, 0, 0);
orbit.update();

scene.add(new THREE.HemisphereLight(0xffffff, 0x555566, 2));

const light = new THREE.DirectionalLight(0xffffff, 2);
light.position.set(5, 9, 7);
scene.add(light);

const grid = new THREE.GridHelper(40, 40, 0x777777, 0x454545);
grid.position.y = -0.76;
scene.add(grid);

scene.add(new THREE.AxesHelper(5));

const transform = new TransformControls(camera, renderer.domElement);
transform.setMode("translate");
scene.add(transform.getHelper());

transform.addEventListener("dragging-changed", e => {
  orbit.enabled = !e.value;
});

transform.addEventListener("objectChange", updateInfo);

const objects = [];
let selectedObject = null;
let selectedFace = null;
let editMode = false;
let selectionMode = "face";
let objectCount = 0;

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();

function setStatus(message) {
  if (status) status.textContent = message;
}

function updateInfo() {
  if (!objectInfo) return;

  if (!selectedObject) {
    objectInfo.textContent = "No object selected";
    return;
  }

  const p = selectedObject.position;
  const s = selectedObject.scale;

  objectInfo.innerHTML = `
    <strong>${selectedObject.name}</strong><br><br>
    <b>POSITION</b><br>
    X: ${p.x.toFixed(2)}<br>
    Y: ${p.y.toFixed(2)}<br>
    Z: ${p.z.toFixed(2)}<br><br>
    <b>SCALE</b><br>
    X: ${s.x.toFixed(2)}<br>
    Y: ${s.y.toFixed(2)}<br>
    Z: ${s.z.toFixed(2)}
  `;
}

function clearEdges(mesh) {
  if (mesh.userData.edges) {
    mesh.remove(mesh.userData.edges);
    mesh.userData.edges.geometry.dispose();
    mesh.userData.edges.material.dispose();
  }

  const edgeGeometry = new THREE.EdgesGeometry(mesh.geometry);
  const edgeMaterial = new THREE.LineBasicMaterial({
    color: editMode ? 0xdddddd : 0x292929
  });

  const edges = new THREE.LineSegments(edgeGeometry, edgeMaterial);
  mesh.add(edges);
  mesh.userData.edges = edges;
}

function makeMesh(type) {
  let geometry;

  if (type === "Cube") {
    geometry = new THREE.BoxGeometry(1.5, 1.5, 1.5);
  } else if (type === "Sphere") {
    geometry = new THREE.SphereGeometry(0.85, 32, 24);
  } else {
    geometry = new THREE.CylinderGeometry(0.7, 0.7, 1.5, 32);
  }

  const mesh = new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({
      color: 0x999da5,
      roughness: 0.7
    })
  );

  mesh.castShadow = true;
  mesh.name = type + "_" + (++objectCount);
  mesh.userData.type = type;
  scene.add(mesh);
  objects.push(mesh);

  clearEdges(mesh);
  selectObject(mesh);
  return mesh;
}

function selectObject(mesh) {
  selectedObject = mesh;
  selectedFace = null;

  if (mesh && !editMode) {
    transform.attach(mesh);
  } else {
    transform.detach();
  }

  updateInfo();
  setStatus(mesh ? "Selected: " + mesh.name : "Nothing selected");
}

function setTool(mode) {
  if (editMode) return;

  transform.enabled = true;
  transform.setMode(mode);

  document.querySelectorAll(".tools button").forEach(b =>
    b.classList.remove("active-tool")
  );

  document.getElementById(mode + "Tool")?.classList.add("active-tool");
  setStatus(mode.toUpperCase() + " tool");
}

function enterEditMode() {
  if (!selectedObject) {
    setStatus("Select an object first");
    return;
  }

  editMode = !editMode;
  selectedFace = null;

  transform.detach();
  transform.enabled = false;
  orbit.enabled = true;

  const button = document.getElementById("editModeButton");
  const tools = document.getElementById("editTools");

  if (button) {
    button.textContent = editMode ? "Exit Edit Mode" : "Enter Edit Mode";
  }

  if (tools) tools.hidden = !editMode;

  objects.forEach(clearEdges);

  setStatus(editMode ? "EDIT MODE — select a face" : "OBJECT MODE");
}

function setSelectionMode(mode) {
  if (!editMode) {
    setStatus("Enter Edit Mode first");
    return;
  }

  selectionMode = mode;

  document.querySelectorAll(".selection-modes button").forEach(b =>
    b.classList.remove("active-tool")
  );

  document.getElementById(mode + "Mode")?.classList.add("active-tool");

  selectedFace = null;
  setStatus(mode.toUpperCase() + " selection mode");
}

function removeFaceHighlight() {
  if (!selectedObject?.userData.faceHighlight) return;

  const highlight = selectedObject.userData.faceHighlight;
  selectedObject.remove(highlight);
  highlight.geometry.dispose();
  highlight.material.dispose();
  selectedObject.userData.faceHighlight = null;
}

function highlightFace(faceIndex) {
  removeFaceHighlight();

  if (!selectedObject || faceIndex === null) return;

  const geometry = selectedObject.geometry;
  const position = geometry.getAttribute("position");
  const start = Math.floor(faceIndex / 2) * 6;

  if (start + 5 >= position.count) return;

  const points = [];

  for (let i = start; i < start + 6; i++) {
    points.push(
      position.getX(i),
      position.getY(i),
      position.getZ(i)
    );
  }

  const highlightGeometry = new THREE.BufferGeometry();
  highlightGeometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(points, 3)
  );
  highlightGeometry.computeVertexNormals();

  const highlight = new THREE.Mesh(
    highlightGeometry,
    new THREE.MeshBasicMaterial({
      color: 0xff9d35,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.42,
      depthWrite: false
    })
  );

  selectedObject.add(highlight);
  selectedObject.userData.faceHighlight = highlight;
}

function getFaceVertices(faceIndex) {
  const position = selectedObject.geometry.getAttribute("position");
  const start = Math.floor(faceIndex / 2) * 6;
  const unique = [];

  for (let i = start; i < start + 6; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(position, i);

    if (!unique.some(p => p.distanceTo(v) < 0.0001)) {
      unique.push(v);
    }
  }

  if (unique.length !== 4) return null;

  const center = new THREE.Vector3();
  unique.forEach(v => center.add(v));
  center.divideScalar(4);

  const normal = new THREE.Vector3()
    .subVectors(unique[1], unique[0])
    .cross(new THREE.Vector3().subVectors(unique[2], unique[0]))
    .normalize();

  const u = new THREE.Vector3()
    .subVectors(unique[0], center)
    .normalize();

  const vAxis = new THREE.Vector3()
    .crossVectors(normal, u)
    .normalize();

  unique.sort((a, b) => {
    const aa = Math.atan2(
      new THREE.Vector3().subVectors(a, center).dot(vAxis),
      new THREE.Vector3().subVectors(a, center).dot(u)
    );

    const bb = Math.atan2(
      new THREE.Vector3().subVectors(b, center).dot(vAxis),
      new THREE.Vector3().subVectors(b, center).dot(u)
    );

    return aa - bb;
  });

  return { vertices: unique, normal, center };
}

function addTriangle(output, a, b, c) {
  output.push(
    a.x, a.y, a.z,
    b.x, b.y, b.z,
    c.x, c.y, c.z
  );
}

function addQuad(output, a, b, c, d) {
  addTriangle(output, a, b, c);
  addTriangle(output, a, c, d);
}

function extrudeSelectedFace() {
  if (!editMode || !selectedObject || selectedFace === null) {
    setStatus("Select a face first");
    return;
  }

  const mesh = selectedObject;

  if (mesh.userData.type !== "Cube") {
    setStatus("Extrusion currently supports cubes");
    return;
  }

  const face = getFaceVertices(selectedFace);

  if (!face) {
    setStatus("Could not read selected face");
    return;
  }

  const oldPosition = mesh.geometry.getAttribute("position");
  const faceStart = Math.floor(selectedFace / 2) * 6;
  const output = [];

  for (let i = 0; i < oldPosition.count; i += 3) {
    if (i === faceStart) continue;

    const a = new THREE.Vector3().fromBufferAttribute(oldPosition, i);
    const b = new THREE.Vector3().fromBufferAttribute(oldPosition, i + 1);
    const c = new THREE.Vector3().fromBufferAttribute(oldPosition, i + 2);

    addTriangle(output, a, b, c);
  }

  const distance = 0.65;
  const moved = face.vertices.map(v =>
    v.clone().addScaledVector(face.normal, distance)
  );

  addQuad(output, moved[0], moved[1], moved[2], moved[3]);

  for (let i = 0; i < 4; i++) {
    const next = (i + 1) % 4;

    addQuad(
      output,
      face.vertices[i],
      face.vertices[next],
      moved[next],
      moved[i]
    );
  }

  const newGeometry = new THREE.BufferGeometry();
  newGeometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(output, 3)
  );
  newGeometry.computeVertexNormals();

  mesh.geometry.dispose();
  mesh.geometry = newGeometry;

  selectedFace = null;
  removeFaceHighlight();
  clearEdges(mesh);

  setStatus("Face extruded — new geometry created");
}

function deleteSelected() {
  if (!selectedObject) return;

  transform.detach();
  removeFaceHighlight();
  scene.remove(selectedObject);

  selectedObject.geometry.dispose();
  selectedObject.material.dispose();

  if (selectedObject.userData.edges) {
    selectedObject.userData.edges.geometry.dispose();
    selectedObject.userData.edges.material.dispose();
  }

  const index = objects.indexOf(selectedObject);
  if (index >= 0) objects.splice(index, 1);

  selectedObject = null;
  updateInfo();
  setStatus("Object deleted");
}

function pointerPosition(event) {
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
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

  if (distance > 7 || transform.dragging) return;

  pointerPosition(event);
  raycaster.setFromCamera(pointer, camera);

  if (editMode && selectedObject) {
    const hits = raycaster.intersectObject(selectedObject, false);

    if (hits.length && hits[0].faceIndex !== undefined) {
      if (selectionMode === "face") {
        selectedFace = hits[0].faceIndex;
        highlightFace(selectedFace);
        setStatus("Face selected — tap Extrude to extend it");
      } else {
        setStatus("Vertex and edge selection are coming next");
      }
    } else {
      selectedFace = null;
      removeFaceHighlight();
      setStatus("No face selected");
    }

    return;
  }

  const hits = raycaster.intersectObjects(objects, false);
  selectObject(hits.length ? hits[0].object : null);
});

renderer.domElement.addEventListener("pointercancel", () => {
  pointerStart = null;
});

document.getElementById("addCube")?.addEventListener("click", () => makeMesh("Cube"));
document.getElementById("addSphere")?.addEventListener("click", () => makeMesh("Sphere"));
document.getElementById("addCylinder")?.addEventListener("click", () => makeMesh("Cylinder"));

document.getElementById("moveTool")?.addEventListener("click", () => setTool("translate"));
document.getElementById("rotateTool")?.addEventListener("click", () => setTool("rotate"));
document.getElementById("scaleTool")?.addEventListener("click", () => setTool("scale"));
document.getElementById("deleteObject")?.addEventListener("click", deleteSelected);

document.getElementById("selectTool")?.addEventListener("click", () => {
  transform.enabled = false;
  setStatus("Select tool");
});

document.getElementById("editModeButton")?.addEventListener("click", enterEditMode);
document.getElementById("vertexMode")?.addEventListener("click", () => setSelectionMode("vertex"));
document.getElementById("edgeMode")?.addEventListener("click", () => setSelectionMode("edge"));
document.getElementById("faceMode")?.addEventListener("click", () => setSelectionMode("face"));
document.getElementById("extrudeTool")?.addEventListener("click", extrudeSelectedFace);

for (const id of ["insetTool", "bevelTool", "subdivideTool"]) {
  document.getElementById(id)?.addEventListener("click", () => {
    setStatus("This modeling tool is not implemented yet");
  });
}

function resize() {
  const width = viewport.clientWidth;
  const height = viewport.clientHeight;

  if (!width || !height) return;

  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height);
}

new ResizeObserver(resize).observe(viewport);
resize();

makeMesh("Cube");
setStatus("Erzu ready — default cube loaded");

function animate() {
  requestAnimationFrame(animate);
  orbit.update();
  renderer.render(scene, camera);
}

animate();
