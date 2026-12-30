// All geometry in a page comes from writeGlb. Work relative to the model centre so that
// the camera and section planes retain precision for meshes far from the world origin.
const VERTEX = `#version 300 es
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 colour;
uniform mat4 viewProjection;
uniform vec3 centre, remainder, offset;
uniform float pointSize;
out vec3 worldPosition, surfaceNormal, vertexColour;
void main() {
  worldPosition = (position - centre) - remainder + offset;
  surfaceNormal = normal;
  vertexColour = colour;
  gl_Position = viewProjection * vec4(worldPosition, 1.0);
  gl_PointSize = pointSize;
}`;

const FRAGMENT = `#version 300 es
precision highp float;
in vec3 worldPosition, surfaceNormal, vertexColour;
uniform vec3 clippingPlanes, baseColour;
uniform float modelSize;
uniform bool points;
out vec4 pixel;
void main() {
  // Scale before the cross product to avoid overflow and underflow on unnormalised meshes.
  vec3 localPosition = worldPosition / modelSize;
  vec3 face = cross(dFdx(localPosition), dFdy(localPosition));
  if (any(greaterThan(worldPosition, clippingPlanes))) discard;
  vec3 light = vec3(1.0);
  if (!points) {
    vec3 n = dot(surfaceNormal, surfaceNormal) > 0.0
      ? normalize(gl_FrontFacing ? surfaceNormal : -surfaceNormal) : normalize(face);
    vec3 sky = mix(vec3(0.266, 0.292, 0.328), vec3(1.0), n.y * 0.5 + 0.5);
    float key = max(dot(n, normalize(vec3(1.0, 2.0, 1.5))), 0.0);
    float fill = max(dot(n, normalize(vec3(-1.5, 0.8, -1.2))), 0.0);
    light = (1.2 * sky + 2.0 * key + 0.7 * fill) / 3.14159265;
  }
  // glTF colours and the lights are linear. The canvas uses sRGB.
  vec3 rgb = max(baseColour * vertexColour * light, vec3(0.0));
  pixel = vec4(mix(12.92 * rgb, 1.055 * pow(rgb, vec3(1.0 / 2.4)) - 0.055,
                   greaterThan(rgb, vec3(0.0031308))), 1.0);
}`;

/**
 * The browser module for one embedded GLB. The page builder supplies its base64 bytes
 * and the panel flag. The browser stage waits for the first frame in window.__sciengDone.
 */
export const VIEWER_SCRIPT = `
import { Box3 } from "fourjs/box3.js";
import { Matrix4 } from "fourjs/matrix4.js";
import { Spherical } from "fourjs/spherical.js";
import { Vector3 } from "fourjs/vector3.js";

const GLB_BASE64 = "@@GLB@@";
const SHOW_CONTROLS = @@CONTROLS@@;
const FOV = 50 * Math.PI / 180;
const AXIS_KEYS = ["x", "y", "z"];

function createProgram(gl) {
  const program = gl.createProgram();
  function attach(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  attach(gl.VERTEX_SHADER, ${JSON.stringify(VERTEX)});
  attach(gl.FRAGMENT_SHADER, ${JSON.stringify(FRAGMENT)});
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  return program;
}

// The engine converts all inputs to its own packed GLB layout before it writes the page.
// There is one node per mesh. Its material groups share one set of vertex buffers.
function uploadScene(gl) {
  const binary = atob(GLB_BASE64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < bytes.length; i++) bytes[i] = binary.charCodeAt(i);
  const header = new DataView(bytes.buffer);
  const length = header.getUint32(12, true);
  const doc = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + length)));
  const start = 20 + length + 8;
  const bounds = new Box3();

  function upload(target, index, Type, width) {
    const a = doc.accessors[index];
    const view = doc.bufferViews[a.bufferView];
    const data = new Type(bytes.buffer, start + view.byteOffset + a.byteOffset, width * a.count);
    const buffer = gl.createBuffer();
    gl.bindBuffer(target, buffer);
    gl.bufferData(target, data, gl.STATIC_DRAW);
    return buffer;
  }

  const parts = doc.meshes.map(mesh => {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const attributes = mesh.primitives[0].attributes;
    const position = doc.accessors[attributes.POSITION];
    const box = new Box3(new Vector3(...position.min), new Vector3(...position.max));
    bounds.union(box);
    for (const [location, index] of [attributes.POSITION, attributes.NORMAL, attributes.COLOR_0].entries()) {
      if (index === undefined) continue;
      upload(gl.ARRAY_BUFFER, index, Float32Array, 3);
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, 3, gl.FLOAT, false, 0, 0);
    }
    const groups = mesh.primitives.map(primitive => {
      const points = primitive.mode === 0;
      const factor = doc.materials?.[primitive.material]?.pbrMetallicRoughness.baseColorFactor;
      const colour = factor ? factor.slice(0, 3) : [1, 1, 1];
      const indices = points ? null : upload(gl.ELEMENT_ARRAY_BUFFER, primitive.indices, Uint32Array, 1);
      const count = points ? position.count : doc.accessors[primitive.indices].count;
      return { points, colour, indices, count };
    });
    return { vao, groups, centre: box.getCenter(new Vector3()), offset: new Vector3() };
  });
  gl.bindVertexArray(null);
  return { bounds, parts };
}

function installOrbitControls(canvas, camera, size, render) {
  const pointers = new Map();
  const orbit = new Spherical().setFromVector3(camera.position.clone().sub(camera.target));
  const axis = new Vector3();

  function zoom(factor) {
    orbit.radius = Math.max(size / 200, Math.min(size * 80, orbit.radius * factor));
  }

  function pan(dx, dy) {
    const scale = 2 * orbit.radius * Math.tan(FOV / 2) / canvas.clientHeight;
    camera.target.addScaledVector(axis.setFromMatrixColumn(camera.world, 0), -dx * scale);
    camera.target.addScaledVector(axis.setFromMatrixColumn(camera.world, 1), dy * scale);
  }

  function update() {
    camera.position.setFromSpherical(orbit.makeSafe()).add(camera.target);
    render();
  }

  canvas.addEventListener("contextmenu", event => event.preventDefault());
  canvas.addEventListener("wheel", event => {
    event.preventDefault();
    const unit = event.deltaMode === 0 ? 1 : event.deltaMode === 1 ? 16 : canvas.clientHeight;
    zoom(Math.exp(event.deltaY * unit * 0.001));
    update();
  }, { passive: false });

  canvas.addEventListener("pointerdown", event => {
    if (pointers.size >= 2) return;
    canvas.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, event);
  });
  const release = event => pointers.delete(event.pointerId);
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);
  canvas.addEventListener("lostpointercapture", release);
  canvas.addEventListener("pointermove", event => {
    const prev = pointers.get(event.pointerId);
    if (!prev) return;
    const dx = event.clientX - prev.clientX;
    const dy = event.clientY - prev.clientY;
    const turn = 2 * Math.PI / canvas.clientHeight;
    if (pointers.size === 2) {
      const other = Array.from(pointers.values()).find(p => p.pointerId !== event.pointerId);
      const gap = p => Math.hypot(other.clientX - p.clientX, other.clientY - p.clientY);
      pan(dx / 2, dy / 2);
      zoom(Math.max(1, gap(prev)) / Math.max(1, gap(event)));
    } else if ((event.buttons & 2) || event.shiftKey || event.ctrlKey || event.metaKey) {
      pan(dx, dy);
    } else if (event.buttons & 4) {
      zoom(Math.exp(dy * 0.01));
    } else {
      orbit.theta -= dx * turn;
      orbit.phi -= dy * turn;
    }
    pointers.set(event.pointerId, event);
    update();
  });
}

try {
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "display:block;width:100%;height:100%;touch-action:none";
  document.body.appendChild(canvas);
  const gl = canvas.getContext("webgl2", { antialias: true });
  if (!gl) throw new Error("WebGL 2 is unavailable");
  const program = createProgram(gl);
  const uniform = name => gl.getUniformLocation(program, name);
  const matrix = uniform("viewProjection");
  const offset = uniform("offset");
  const planes = uniform("clippingPlanes");
  const colour = uniform("baseColour");
  const points = uniform("points");
  const pointSize = uniform("pointSize");
  gl.clearColor(242 / 255, 244 / 255, 247 / 255, 1);
  gl.enable(gl.DEPTH_TEST);
  // Vertices without a colour use only the base colour of their material.
  gl.vertexAttrib3f(2, 1, 1, 1);

  const scene = uploadScene(gl);
  const centre = scene.bounds.getCenter(new Vector3());
  const extent = scene.bounds.getSize(new Vector3());
  const size = Math.max(extent.x, extent.y, extent.z) || 1;
  gl.uniform1f(uniform("modelSize"), size);
  // A GLB position is float32 but a midpoint between two positions may need one extra bit.
  // Send the rounding error separately so even a narrow, distant mesh stays centred.
  const origin = new Float32Array(centre.toArray());
  gl.uniform3fv(uniform("centre"), origin);
  gl.uniform3fv(uniform("remainder"), centre.clone().sub(new Vector3(...origin)).toArray());
  const camera = {
    position: new Vector3(0.95, 0.7, 0.95).scale(size),
    target: new Vector3(),
    up: new Vector3(0, 1, 0),
    world: new Matrix4()
  };
  const view = new Matrix4();
  const projection = new Matrix4();
  const matrixData = new Float32Array(16);
  const noCut = 3.402823e38;
  const clippingPlanes = new Float32Array(3).fill(noCut);
  const renderer = { domElement: canvas, clippingPlanes };
  const sectionFraction = [0.5, 0.5, 0.5];

  function setSection(axis, enabled, fraction) {
    if (!Number.isInteger(axis) || axis < 0 || axis > 2) return;
    if (fraction != null && Number.isFinite(Number(fraction))) sectionFraction[axis] = Number(fraction);
    clippingPlanes[axis] = enabled ? extent[AXIS_KEYS[axis]] * (sectionFraction[axis] - 0.5) : noCut;
  }

  function setExplode(f) {
    const amount = Number(f);
    if (!Number.isFinite(amount)) return;
    for (const part of scene.parts) part.offset.subVectors(part.centre, centre).scale(amount * 1.5);
  }

  function render() {
    camera.world.lookAt(camera.position, camera.target, camera.up).setPosition(camera.position);
    view.copy(camera.world).invert();
    projection.setPerspective(FOV, canvas.width / canvas.height, size / 1000, size * 100).multiply(view);
    gl.uniformMatrix4fv(matrix, false, projection.toArray(matrixData));
    gl.uniform3fv(planes, clippingPlanes);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    for (const part of scene.parts) {
      gl.bindVertexArray(part.vao);
      gl.uniform3f(offset, part.offset.x, part.offset.y, part.offset.z);
      for (const group of part.groups) {
        gl.uniform3fv(colour, group.colour);
        gl.uniform1i(points, group.points);
        if (group.points) {
          gl.drawArrays(gl.POINTS, 0, group.count);
        } else {
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, group.indices);
          gl.drawElements(gl.TRIANGLES, group.count, gl.UNSIGNED_INT, 0);
        }
      }
    }
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.round(window.innerWidth * ratio));
    canvas.height = Math.max(1, Math.round(window.innerHeight * ratio));
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform1f(pointSize, 3 * ratio);
    render();
  }

  function buildControlsPanel() {
    const panel = document.createElement("div");
    panel.id = "sciengjs-controls";
    panel.style.cssText =
      "position:fixed;top:10px;left:10px;padding:10px;background:#fff;color:#222;font:12px system-ui,Arial,sans-serif;" +
      "border-radius:6px;box-shadow:0 1px 4px rgba(0,0,0,.25);z-index:1000";

    function range(value) {
      const input = document.createElement("input");
      input.type = "range";
      input.min = "0";
      input.max = "1";
      input.step = "0.01";
      input.value = value;
      input.style.width = "140px";
      return input;
    }

    const explodeRow = document.createElement("div");
    const explodeLabel = document.createElement("label");
    explodeLabel.textContent = "Exploded ";
    const explodeInput = range("0");
    explodeInput.id = "sciengjs-explode";
    explodeInput.addEventListener("input", function () {
      setExplode(parseFloat(explodeInput.value));
      render();
    });
    explodeLabel.appendChild(explodeInput);
    explodeRow.appendChild(explodeLabel);
    panel.appendChild(explodeRow);

    const axisNames = ["X", "Y", "Z"];
    for (let i = 0; i < axisNames.length; i++) {
      const row = document.createElement("div");
      const label = document.createElement("label");
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.id = "sciengjs-section-" + axisNames[i].toLowerCase();
      label.appendChild(checkbox);
      label.appendChild(document.createTextNode(" Section " + axisNames[i] + " "));
      const slider = range("0.5");
      slider.setAttribute("aria-label", "Section " + axisNames[i] + " position");
      const update = function () {
        setSection(i, checkbox.checked, parseFloat(slider.value));
        render();
      };
      checkbox.addEventListener("change", update);
      slider.addEventListener("input", update);
      row.appendChild(label);
      row.appendChild(slider);
      panel.appendChild(row);
    }
    document.body.appendChild(panel);
  }

  window.__sciengViewer = { setExplode, setSection, render, scene, camera, renderer };
  installOrbitControls(canvas, camera, size, render);
  window.addEventListener("resize", resize);
  if (SHOW_CONTROLS) buildControlsPanel();
  resize();
  if (gl.getError() !== gl.NO_ERROR) throw new Error("WebGL could not draw the model");
  window.__sciengDone = { ok: true, svg: "" };
} catch (err) {
  window.__sciengDone = { ok: false, internal: true, message: String((err && err.message) || err) };
}
`;
