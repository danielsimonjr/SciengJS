import { RenderError } from "../errors.ts";
import { MAX_NESTING, nestingError } from "../nesting.ts";
import { MESH_NAME_MAX, type CadFace, type CadMesh } from "./read.ts";

const MAGIC = 0x46546c67; // "glTF"
const VERSION = 2;
const CHUNK_JSON = 0x4e4f534a; // "JSON"
const CHUNK_BIN = 0x004e4942; // "BIN" and a zero byte
/** The bytes of the file header. */
const HEADER_BYTES = 12;
/** The bytes of a chunk header: the length and the type. */
const CHUNK_HEADER_BYTES = 8;
const COMPONENT_FLOAT32 = 5126;
/** The bytes of each index component type: unsigned 8-bit, 16-bit and 32-bit. */
const INDEX_BYTES: Readonly<Record<number, number>> = { 5121: 1, 5123: 2, 5125: 4 };
const MODE_TRIANGLES = 4;
/** The largest stride of a buffer view, from the glTF specification. */
const MAX_STRIDE = 252;
/** The name of a mesh whose node and glTF mesh give no name. */
const DEFAULT_NAME = "model";
/** The asset version that the reader reads: 2 and a minor number. */
const ASSET_VERSION = /^2\.\d+$/;

/** A JSON object. */
type Json = Record<string, unknown>;

/** Throws the E_INPUT error of a file that the reader does not accept. The message starts with "the glb file". */
function fail(message: string): never {
  throw new RenderError("E_INPUT", `the glb file ${message}`);
}

/** Whether the value is a JSON object, not a list and not null. */
function isObject(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Reads a list of JSON objects of the document. A key that is not there gives an empty list. */
function listOf(json: Json, key: string): Json[] {
  const value = json[key];
  if (value === undefined) return [];
  if (!Array.isArray(value)) fail(`has ${key} that is not a list`);
  value.forEach((entry, i) => {
    if (!isObject(entry)) fail(`has an entry ${i} of ${key} that is not an object`);
  });
  return value as Json[];
}

/** Reads a whole number from 0 that a double holds exactly. A value that is not there is 0. */
function wholeNumber(value: unknown, what: string): number {
  if (value === undefined) return 0;
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) fail(`has a ${what} that is not a whole number from 0`);
  return value;
}

/** Reads an index into a list of the given length. */
function indexOf(value: unknown, what: string, length: number): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0 || value >= length) {
    fail(`names ${what} ${String(value)}, but it has ${length}`);
  }
  return value;
}

/** Reads a list of indices, for example the children of a node. A value that is not there gives an empty list. */
function indexList(value: unknown, what: string): unknown[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) fail(`has ${what} that is not a list`);
  return value;
}

/** Reads a list of the given number of finite numbers, or the fallback when the value is not there. */
function numbersOf(value: unknown, count: number, what: string, fallback: number[]): number[] {
  if (value === undefined) return fallback;
  if (!Array.isArray(value) || value.length !== count || !value.every((v) => typeof v === "number" && Number.isFinite(v))) {
    fail(`has a ${what} that is not ${count} finite numbers`);
  }
  return value as number[];
}

/** Reads a name: a string with one character or more, cut to MESH_NAME_MAX characters. Any other value is no name. */
function nameOf(value: unknown): string | undefined {
  return typeof value === "string" && value !== "" ? value.slice(0, MESH_NAME_MAX) : undefined;
}

/**
 * Rejects JSON text that nests deeper than MAX_NESTING with E_LIMIT, in one pass over the bytes, before the JSON parser
 * runs. A bracket in a string adds no level. The byte after a backslash in a string is not read.
 */
function checkJsonNesting(bytes: Uint8Array): void {
  let depth = 0;
  let inString = false;
  for (let i = 0; i < bytes.byteLength; i++) {
    const byte = bytes[i]!;
    if (inString) {
      if (byte === 0x5c) i++;
      else if (byte === 0x22) inString = false;
    } else if (byte === 0x22) {
      inString = true;
    } else if (byte === 0x5b || byte === 0x7b) {
      depth++;
      if (depth > MAX_NESTING) throw nestingError("JSON chunk of the glb file");
    } else if (byte === 0x5d || byte === 0x7d) {
      depth--;
    }
  }
}

/** The two chunks of a file: the JSON object and the binary chunk, as a view of the file bytes. */
interface Container {
  json: Json;
  bin: Uint8Array | undefined;
}

/**
 * Reads the header and the chunks. Each length is checked against the length of the file before a byte of a chunk is
 * read. The binary chunk is a view of the file, so the reader allocates nothing for it. Chunks after the second are ignored.
 */
function readContainer(bytes: Uint8Array): Container {
  const total = bytes.byteLength;
  const firstChunk = HEADER_BYTES + CHUNK_HEADER_BYTES;
  if (total < firstChunk) fail(`has ${total} bytes; the header and the JSON chunk need ${firstChunk} bytes or more`);
  const view = new DataView(bytes.buffer, bytes.byteOffset, total);
  if (view.getUint32(0, true) !== MAGIC) fail('does not start with the magic "glTF"');
  const version = view.getUint32(4, true);
  if (version !== VERSION) fail(`has the container version ${version}; the reader reads the version ${VERSION}`);
  const length = view.getUint32(8, true);
  if (length !== total) fail(`says a length of ${length} bytes, but it has ${total} bytes`);

  if (view.getUint32(HEADER_BYTES + 4, true) !== CHUNK_JSON) throw new RenderError("E_INPUT", "the first chunk of the glb file is not the JSON chunk");
  const jsonLength = view.getUint32(HEADER_BYTES, true);
  if (jsonLength > total - firstChunk) {
    throw new RenderError("E_INPUT", `the JSON chunk of the glb file says ${jsonLength} bytes, but ${total - firstChunk} bytes follow its header`);
  }
  const jsonBytes = bytes.subarray(firstChunk, firstChunk + jsonLength);
  checkJsonNesting(jsonBytes);
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(jsonBytes);
  } catch {
    throw new RenderError("E_INPUT", "the JSON chunk of the glb file is not valid UTF-8 text");
  }
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch (error) {
    throw new RenderError("E_INPUT", `the JSON chunk of the glb file is not valid JSON: ${error instanceof Error ? error.message : String(error)}`);
  }
  if (!isObject(json)) throw new RenderError("E_INPUT", "the JSON chunk of the glb file is not a JSON object");

  const second = firstChunk + jsonLength;
  if (second === total) return { json, bin: undefined };
  const room = total - second;
  if (room < CHUNK_HEADER_BYTES) {
    throw new RenderError("E_INPUT", `the second chunk of the glb file has a header of ${room} bytes; a chunk header has ${CHUNK_HEADER_BYTES} bytes`);
  }
  const binLength = view.getUint32(second, true);
  if (binLength > room - CHUNK_HEADER_BYTES) {
    throw new RenderError("E_INPUT", `the second chunk of the glb file says ${binLength} bytes, but ${room - CHUNK_HEADER_BYTES} bytes follow its header`);
  }
  if (view.getUint32(second + 4, true) !== CHUNK_BIN) return { json, bin: undefined };
  const start = second + CHUNK_HEADER_BYTES;
  return { json, bin: bytes.subarray(start, start + binLength) };
}

/** The lists of the document that the reader reads, and the bytes of the one buffer. */
interface Document {
  accessors: Json[];
  views: Json[];
  materials: Json[];
  meshes: Json[];
  nodes: Json[];
  /** The number of buffers: 0 or 1. */
  buffers: number;
  /** The bytes of the buffer: the binary chunk, cut to the length that the JSON gives. */
  data: DataView;
}

/**
 * Checks the parts of the document that apply to the whole file: the version, the required extensions, and the rule
 * that the file names no other file. A buffer or an image with a uri rejects, and so does a second buffer.
 */
function readDocument(json: Json, bin: Uint8Array | undefined): Document {
  const version = isObject(json.asset) ? json.asset.version : undefined;
  if (typeof version !== "string" || !ASSET_VERSION.test(version)) {
    fail(`has the asset version ${JSON.stringify(version)}; the reader reads the version ${VERSION}`);
  }
  const required = json.extensionsRequired;
  if (required !== undefined) {
    if (!Array.isArray(required)) fail("has extensionsRequired that is not a list");
    if (required.length > 0) fail(`needs the extension ${JSON.stringify(required[0])}; the reader reads no extension`);
  }
  const buffers = listOf(json, "buffers");
  buffers.forEach((buffer, i) => {
    if (Object.hasOwn(buffer, "uri")) fail(`has a uri in buffer ${i}; the reader reads the binary chunk only`);
  });
  if (buffers.length > 1) fail(`has ${buffers.length} buffers; the reader reads the one buffer of the binary chunk`);
  listOf(json, "images").forEach((image, i) => {
    if (Object.hasOwn(image, "uri")) fail(`has a uri in image ${i}; the reader reads no other file`);
  });
  let data: DataView = new DataView(new ArrayBuffer(0));
  if (buffers.length === 1) {
    if (bin === undefined) fail("has a buffer but no binary chunk");
    const byteLength = wholeNumber(buffers[0]!.byteLength, "byteLength of buffer 0");
    if (byteLength > bin.byteLength) fail(`has a buffer of ${byteLength} bytes, but its binary chunk has ${bin.byteLength} bytes`);
    data = new DataView(bin.buffer, bin.byteOffset, byteLength);
  }
  return {
    accessors: listOf(json, "accessors"),
    views: listOf(json, "bufferViews"),
    materials: listOf(json, "materials"),
    meshes: listOf(json, "meshes"),
    nodes: listOf(json, "nodes"),
    buffers: buffers.length,
    data,
  };
}

/** The elements of one accessor in the buffer: the offset of the first, the bytes between two, and the count. */
interface Span {
  /** The index of the accessor in the document. */
  accessor: number;
  at: number;
  stride: number;
  count: number;
  /** The bytes of one component. */
  componentBytes: number;
}

/**
 * Checks one accessor and gives the place of its elements. The buffer view is in the buffer, and the accessor is in
 * its buffer view: the reader checks the offset, the count and the stride before it reads a value. A POSITION accessor
 * is VEC3 of FLOAT. An index accessor is SCALAR of an unsigned type. A sparse accessor rejects.
 */
function spanOf(doc: Document, value: unknown, kind: "position" | "index"): Span {
  const i = indexOf(value, "accessor", doc.accessors.length);
  const accessor = doc.accessors[i]!;
  if (Object.hasOwn(accessor, "sparse")) fail(`has the sparse accessor ${i}; the reader reads no sparse accessor`);
  const { type, componentType } = accessor;
  const componentBytes = kind === "position" ? (componentType === COMPONENT_FLOAT32 ? 4 : undefined) : INDEX_BYTES[componentType as number];
  if (componentBytes === undefined || type !== (kind === "position" ? "VEC3" : "SCALAR")) {
    const rule = kind === "position" ? "POSITION is VEC3 of FLOAT" : "an index is SCALAR of an unsigned type";
    fail(`has accessor ${i} of the type ${JSON.stringify(type)} and the component type ${String(componentType)}; ${rule}`);
  }
  if (accessor.bufferView === undefined) fail(`has accessor ${i} with no buffer view`);
  const v = indexOf(accessor.bufferView, "buffer view", doc.views.length);
  const view = doc.views[v]!;
  indexOf(view.buffer, "buffer", doc.buffers);
  const viewOffset = wholeNumber(view.byteOffset, `byteOffset of buffer view ${v}`);
  const viewLength = wholeNumber(view.byteLength, `byteLength of buffer view ${v}`);
  if (viewOffset + viewLength > doc.data.byteLength) {
    fail(`has buffer view ${v} of ${viewLength} bytes at offset ${viewOffset}, but the buffer has ${doc.data.byteLength} bytes`);
  }
  const elementBytes = componentBytes * (kind === "position" ? 3 : 1);
  let stride = elementBytes;
  if (view.byteStride !== undefined) {
    const given = view.byteStride;
    if (typeof given !== "number" || !Number.isInteger(given) || given % 4 !== 0 || given < elementBytes || given > MAX_STRIDE) {
      fail(`has a byteStride of buffer view ${v} that is not a multiple of 4 from ${elementBytes} to ${MAX_STRIDE}`);
    }
    stride = given;
  }
  const offset = wholeNumber(accessor.byteOffset, `byteOffset of accessor ${i}`);
  const count = wholeNumber(accessor.count, `count of accessor ${i}`);
  if (count === 0) fail(`has accessor ${i} with a count of 0`);
  const needed = (count - 1) * stride + elementBytes;
  if (offset + needed > viewLength) fail(`has accessor ${i} that needs ${needed} bytes at offset ${offset}, but its buffer view has ${viewLength} bytes`);
  return { accessor: i, at: viewOffset + offset, stride, count, componentBytes };
}

/** One primitive of a glTF mesh, checked: the place of its positions and of its indices, and its face style. */
interface Primitive {
  positions: Span;
  /** The index accessor, or undefined when the primitive takes its vertices in order. */
  indices: Span | undefined;
  triangles: number;
  color: [number, number, number] | null;
  name: string | undefined;
}

/** One glTF mesh, checked, with the sums of its primitives. */
interface MeshInfo {
  name: string | undefined;
  primitives: Primitive[];
  vertices: number;
  triangles: number;
}

/** Reads the colour and the name of a material. A material with no colour factor is white, the default of glTF. */
function styleOf(doc: Document, value: unknown): Pick<Primitive, "color" | "name"> {
  if (value === undefined) return { color: null, name: undefined };
  const m = indexOf(value, "material", doc.materials.length);
  const material = doc.materials[m]!;
  const pbr = material.pbrMetallicRoughness ?? {};
  if (!isObject(pbr)) fail(`has a pbrMetallicRoughness of material ${m} that is not an object`);
  const factor = pbr.baseColorFactor ?? [1, 1, 1, 1];
  if (!Array.isArray(factor) || factor.length !== 4 || !factor.every((c) => typeof c === "number" && c >= 0 && c <= 1)) {
    fail(`has a baseColorFactor of material ${m} that is not four numbers from 0 to 1`);
  }
  return { color: [factor[0] as number, factor[1] as number, factor[2] as number], name: nameOf(material.name) };
}

/** Checks one glTF mesh: each primitive has the mode 4, a POSITION accessor and an index count that is a multiple of 3. */
function meshInfoOf(doc: Document, m: number): MeshInfo {
  const mesh = doc.meshes[m]!;
  const list = mesh.primitives;
  if (!Array.isArray(list) || list.length === 0) fail(`has mesh ${m} with no primitive`);
  const info: MeshInfo = { name: nameOf(mesh.name), primitives: [], vertices: 0, triangles: 0 };
  for (const primitive of list as unknown[]) {
    if (!isObject(primitive) || !isObject(primitive.attributes)) fail(`has a primitive of mesh ${m} with no attributes`);
    const mode = primitive.mode ?? MODE_TRIANGLES;
    if (mode !== MODE_TRIANGLES) fail(`has a primitive of mesh ${m} with the mode ${JSON.stringify(mode)}; the reader reads the mode ${MODE_TRIANGLES} (triangles)`);
    const positions = spanOf(doc, primitive.attributes.POSITION, "position");
    const indices = primitive.indices === undefined ? undefined : spanOf(doc, primitive.indices, "index");
    const corners = indices === undefined ? positions.count : indices.count;
    if (corners % 3 !== 0) fail(`has a primitive of mesh ${m} with ${corners} indices; a triangle takes 3`);
    info.primitives.push({ positions, indices, triangles: corners / 3, ...styleOf(doc, primitive.material) });
    info.vertices += positions.count;
    info.triangles += corners / 3;
  }
  return info;
}

/** A transform as a 4 by 4 matrix in column-major order. The reader uses the first three rows. */
type Matrix = number[];

const IDENTITY: Matrix = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

/** The product a times b of two affine transforms: b applies first. */
function multiply(a: Matrix, b: Matrix): Matrix {
  const out = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1];
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 3; r++) {
      out[c * 4 + r] = a[r]! * b[c * 4]! + a[4 + r]! * b[c * 4 + 1]! + a[8 + r]! * b[c * 4 + 2]! + (c === 3 ? a[12 + r]! : 0);
    }
  }
  return out;
}

/** The transform of a node: its matrix, or its scale, then its rotation (a quaternion x, y, z, w), then its translation. */
function localMatrix(node: Json, n: number): Matrix {
  if (node.matrix !== undefined) return numbersOf(node.matrix, 16, `matrix of node ${n}`, IDENTITY);
  const t = numbersOf(node.translation, 3, `translation of node ${n}`, [0, 0, 0]);
  const [x, y, z, w] = numbersOf(node.rotation, 4, `rotation of node ${n}`, [0, 0, 0, 1]) as [number, number, number, number];
  const s = numbersOf(node.scale, 3, `scale of node ${n}`, [1, 1, 1]);
  const rows = [
    [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
    [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
    [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
  ];
  const out = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, t[0]!, t[1]!, t[2]!, 1];
  for (let c = 0; c < 3; c++) {
    for (let r = 0; r < 3; r++) out[c * 4 + r] = rows[r]![c]! * s[c]!;
  }
  return out;
}

/** The determinant of the first three rows and columns. A negative value means that the transform mirrors. */
function determinant(m: Matrix): number {
  return m[0]! * (m[5]! * m[10]! - m[9]! * m[6]!) - m[4]! * (m[1]! * m[10]! - m[9]! * m[2]!) + m[8]! * (m[1]! * m[6]! - m[5]! * m[2]!);
}

/** One use of a glTF mesh by a node of the scene, with the transform of the node and of its parents. */
interface Instance {
  name: string;
  info: MeshInfo;
  matrix: Matrix;
}

/**
 * Walks the nodes of the scene with an explicit stack, parents before children, and lists each use of a mesh. The walk
 * adds the triangles and the vertices of each use and rejects with E_LIMIT over the limit, before a mesh is allocated.
 * A tree deeper than MAX_NESTING rejects with E_LIMIT. A node that the walk reaches two times rejects with E_INPUT.
 */
function instancesOf(json: Json, doc: Document, maxFacets: number): Instance[] {
  const scenes = listOf(json, "scenes");
  if (scenes.length === 0) fail("has no scene");
  const s = json.scene === undefined ? 0 : indexOf(json.scene, "scene", scenes.length);
  const roots = indexList(scenes[s]!.nodes, `nodes of scene ${s}`);
  const stack: { node: unknown; parent: Matrix; depth: number }[] = [];
  for (let i = roots.length - 1; i >= 0; i--) stack.push({ node: roots[i], parent: IDENTITY, depth: 1 });
  const seen = new Uint8Array(doc.nodes.length);
  const infos = new Map<number, MeshInfo>();
  const instances: Instance[] = [];
  let triangles = 0;
  let vertices = 0;
  for (let top = stack.pop(); top !== undefined; top = stack.pop()) {
    const n = indexOf(top.node, "node", doc.nodes.length);
    if (seen[n] === 1) fail(`has node ${n} two times in the node tree`);
    seen[n] = 1;
    if (top.depth > MAX_NESTING) throw nestingError("node tree of the glb file");
    const node = doc.nodes[n]!;
    const matrix = multiply(top.parent, localMatrix(node, n));
    if (node.mesh !== undefined) {
      const m = indexOf(node.mesh, "mesh", doc.meshes.length);
      let info = infos.get(m);
      if (info === undefined) infos.set(m, (info = meshInfoOf(doc, m)));
      triangles += info.triangles;
      vertices += info.vertices;
      if (triangles > maxFacets) throw new RenderError("E_LIMIT", `the glb file has more than ${maxFacets} triangles; the limit is ${maxFacets}`, { limit: "maxCadFacets" });
      if (vertices > 3 * maxFacets) {
        throw new RenderError("E_LIMIT", `the glb file has more than ${3 * maxFacets} vertices; the limit is three for each of ${maxFacets} triangles`, { limit: "maxCadFacets" });
      }
      instances.push({ name: nameOf(node.name) ?? info.name ?? DEFAULT_NAME, info, matrix });
    }
    const children = indexList(node.children, `children of node ${n}`);
    for (let i = children.length - 1; i >= 0; i--) stack.push({ node: children[i], parent: matrix, depth: top.depth + 1 });
  }
  return instances;
}

/** Reads one unsigned integer of 1, 2 or 4 bytes, little-endian. */
function readIndex(data: DataView, at: number, bytes: number): number {
  return bytes === 1 ? data.getUint8(at) : bytes === 2 ? data.getUint16(at, true) : data.getUint32(at, true);
}

/**
 * Builds the mesh of one use: the positions of each primitive with the transform applied, and the indices with the
 * offset of the primitive. A mirror transform changes the order of each triangle, so the triangles stay turned outward.
 */
function buildMesh(doc: Document, { name, info, matrix: m }: Instance): CadMesh {
  const positions = new Float32Array(info.vertices * 3);
  const indices = new Uint32Array(info.triangles * 3);
  const faces: CadFace[] = [];
  const mirrored = determinant(m) < 0;
  let vertexBase = 0;
  let corner = 0;
  for (const primitive of info.primitives) {
    const span = primitive.positions;
    for (let v = 0; v < span.count; v++) {
      const at = span.at + v * span.stride;
      const source = [doc.data.getFloat32(at, true), doc.data.getFloat32(at + 4, true), doc.data.getFloat32(at + 8, true)];
      // The values of the file are checked first, so that the message gives a value of the file and not a product with it.
      const bad = source.find((value) => !Number.isFinite(value));
      for (let r = 0; r < 3; r++) {
        const value = bad ?? Math.fround(m[r]! * source[0]! + m[4 + r]! * source[1]! + m[8 + r]! * source[2]! + m[12 + r]!);
        if (!Number.isFinite(value)) {
          fail(`gives the coordinate ${value} to vertex ${vertexBase + v} of mesh ${JSON.stringify(name)}; a coordinate is a finite single-precision number`);
        }
        positions[(vertexBase + v) * 3 + r] = value;
      }
    }
    const first = corner / 3;
    const order = primitive.indices;
    for (let i = 0; i < primitive.triangles * 3; i++) {
      const value = order === undefined ? i : readIndex(doc.data, order.at + i * order.stride, order.componentBytes);
      if (order !== undefined && value >= span.count) {
        fail(`has the index ${value} at place ${i} of accessor ${order.accessor}, but the primitive has ${span.count} vertices`);
      }
      // A mirror transform changes the second corner and the third corner of each triangle.
      const place = mirrored && i % 3 !== 0 ? i + (i % 3 === 1 ? 1 : -1) : i;
      indices[corner + place] = vertexBase + value;
    }
    corner += primitive.triangles * 3;
    faces.push({ first, last: corner / 3 - 1, color: primitive.color, ...(primitive.name === undefined ? {} : { name: primitive.name }) });
    vertexBase += span.count;
  }
  return { name, positions, normals: undefined, indices, faces };
}

/**
 * Reads a glTF 2.0 binary file to meshes. The reader reads the one buffer of the binary chunk. It makes no request and
 * reads no other file: a buffer or an image with a uri rejects with E_INPUT. Each count and each offset is checked
 * against the bytes before a value is read, and the sums of the triangles and of the vertices are checked against
 * maxFacets before a mesh is allocated. Each node with a mesh gives one mesh, with the transforms of the node tree
 * applied. Each primitive is one face group with the colour and the name of its material. The reader reads no normal.
 * A node with no triangle gives no mesh.
 */
export function readGlb(bytes: Uint8Array, maxFacets: number): CadMesh[] {
  const { json, bin } = readContainer(bytes);
  const doc = readDocument(json, bin);
  return instancesOf(json, doc, maxFacets).map((instance) => buildMesh(doc, instance));
}
