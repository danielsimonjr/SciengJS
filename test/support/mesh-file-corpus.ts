// The corpus of the mesh file readers: each file of test/corpus/stl and test/corpus/glb, built by the builders of
// mesh-files.ts. The script test/corpus/regenerate-mesh-files.ts writes the files. A test holds that the files in git
// are the files of this table, so a file cannot change without a change here.
import { asciiSolid, binaryStl, BOX_INDICES, boxGlb, boxGltf, boxTriangles, boxVertices, bytesOf, concat, f32, glbFile, uints } from "./mesh-files.ts";

/** A file that a reader must reject: its bytes, the error code and a part of the message. */
export interface BadFile {
  bytes: Uint8Array;
  code: "E_INPUT" | "E_LIMIT";
  message: string;
}

const BOX = boxTriangles([10, 20, 30]);

/** Two boxes with a gap, as ASCII text with CR LF and key words in capitals. */
const twoSolids = (asciiSolid("left", BOX, "\r\n") + asciiSolid("right", boxTriangles([5, 5, 5], [40, 0, 0]), "\r\n")).replace(
  /facet|normal|outer|loop|vertex|endloop|endfacet|endsolid|solid/g,
  (word) => word.toUpperCase(),
);

/** A box that two nodes use, below a parent with a matrix. The second node mirrors the box. */
const twoNodes = boxGlb((box) => {
  box.json.nodes = [
    { name: "assembly", matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 100, 1], children: [1, 2] },
    { name: "plain", mesh: 0, translation: [50, 0, 0] },
    { name: "mirror", mesh: 0, translation: [-5, 0, 0], scale: [-1, 1, 1] },
  ];
});

/** A box with interleaved vertices (a stride of 16 bytes), 32-bit indices, an image in a buffer view and a material with no colour. */
function strided(): Uint8Array {
  const vertices = boxVertices([4, 5, 6]);
  const rows: number[] = [];
  for (let v = 0; v < 8; v++) rows.push(vertices[v * 3]!, vertices[v * 3 + 1]!, vertices[v * 3 + 2]!, 0.5);
  const bin = concat(f32(rows), uints(BOX_INDICES, 4), new Uint8Array([0x89, 0x50, 0x4e, 0x47]));
  const box = boxGltf();
  box.json.accessors = [
    { bufferView: 0, componentType: 5126, count: 8, type: "VEC3" },
    { bufferView: 1, componentType: 5125, count: 36, type: "SCALAR" },
  ];
  box.json.bufferViews = [
    { buffer: 0, byteLength: 128, byteStride: 16 },
    { buffer: 0, byteOffset: 128, byteLength: 144 },
    { buffer: 0, byteOffset: 272, byteLength: 4 },
  ];
  box.json.buffers = [{ byteLength: 276 }];
  box.json.images = [{ bufferView: 2, mimeType: "image/png" }];
  box.json.materials = [{ name: "plain" }];
  box.json.nodes = [{ mesh: 0, rotation: [0, 0, Math.SQRT1_2, Math.SQRT1_2] }];
  return glbFile(box.json, bin);
}

/** The good files, by input type and file name. */
export const GOOD_FILES: Record<"stl" | "glb", Record<string, Uint8Array>> = {
  stl: {
    "box-binary.stl": binaryStl(BOX),
    "box-ascii.stl": bytesOf(asciiSolid("box", BOX)),
    "solid-header.stl": binaryStl(BOX, { header: "solid box, a binary file with the first word of an ASCII file" }),
    "two-solids.stl": bytesOf(twoSolids),
  },
  glb: {
    "box.glb": boxGlb(),
    "two-nodes.glb": twoNodes,
    "strided.glb": strided(),
  },
};

const nanTriangle = [...BOX[11]!.slice(0, 8), NaN];
const asciiBox = asciiSolid("box", BOX);
const cutGlb = boxGlb().slice(0, 150);

/** The bad files, by input type and file name. */
export const BAD_FILES: Record<"stl" | "glb", Record<string, BadFile>> = {
  stl: {
    "cut-binary.stl": { bytes: binaryStl(BOX).slice(0, 683), code: "E_INPUT", message: "the stl file has 683 bytes, but a binary file of its 12 facets has 684 bytes" },
    "wrong-count.stl": { bytes: binaryStl(BOX, { count: 13 }), code: "E_INPUT", message: "a binary file of its 13 facets has 734 bytes" },
    "huge-count.stl": { bytes: binaryStl([], { count: 0xffffffff }), code: "E_INPUT", message: "a binary file of its 4294967295 facets has 214748364834 bytes" },
    "nan-coordinate.stl": { bytes: binaryStl([...BOX.slice(0, 11), nanTriangle]), code: "E_INPUT", message: "facet 12 of the stl file has the coordinate NaN" },
    "cut-ascii.stl": { bytes: bytesOf(asciiBox.slice(0, asciiBox.lastIndexOf("endloop"))), code: "E_INPUT", message: 'line 84: the stl file ends where "endloop" must be' },
    "nan-word.stl": { bytes: bytesOf(asciiBox.replace("vertex 10 20 0", "vertex 10 nan 0")), code: "E_INPUT", message: 'the stl file has "nan" where a finite number must be' },
    "missing-vertex.stl": { bytes: bytesOf(asciiBox.replace("      vertex 10 20 0\n", "")), code: "E_INPUT", message: 'the stl file has "endloop" where "vertex" must be' },
    "not-stl.stl": { bytes: bytesOf("This text is not an STL file. ".repeat(4)), code: "E_INPUT", message: 'an ASCII file starts with "solid"' },
  },
  glb: {
    "remote-buffer.glb": {
      bytes: boxGlb((box) => (box.json.buffers[0]!.uri = "https://example.invalid/box.bin")),
      code: "E_INPUT",
      message: "the glb file has a uri in buffer 0; the reader reads the binary chunk only",
    },
    "data-uri-buffer.glb": {
      bytes: boxGlb((box) => (box.json.buffers[0]!.uri = "data:application/octet-stream;base64,AAAA")),
      code: "E_INPUT",
      message: "the glb file has a uri in buffer 0",
    },
    "remote-image.glb": {
      bytes: boxGlb((box) => (box.json.images = [{ uri: "https://example.invalid/skin.png" }])),
      code: "E_INPUT",
      message: "the glb file has a uri in image 0; the reader reads no other file",
    },
    "two-buffers.glb": { bytes: boxGlb((box) => box.json.buffers.push({ byteLength: 8 })), code: "E_INPUT", message: "the glb file has 2 buffers" },
    "sparse-accessor.glb": {
      bytes: boxGlb((box) => (box.json.accessors[0]!.sparse = { count: 1, indices: { bufferView: 1, componentType: 5123 }, values: { bufferView: 0 } })),
      code: "E_INPUT",
      message: "the glb file has the sparse accessor 0",
    },
    "required-extension.glb": {
      bytes: boxGlb((box) => (box.json.extensionsRequired = ["KHR_draco_mesh_compression"])),
      code: "E_INPUT",
      message: 'the glb file needs the extension "KHR_draco_mesh_compression"',
    },
    "cut-file.glb": { bytes: cutGlb, code: "E_INPUT", message: "but it has 150 bytes" },
    "wrong-magic.glb": { bytes: boxGlb(undefined, { magic: 0x676c5446 }), code: "E_INPUT", message: 'the glb file does not start with the magic "glTF"' },
    "accessor-past-view.glb": {
      bytes: boxGlb((box) => (box.json.accessors[0]!.count = 4000000000)),
      code: "E_INPUT",
      message: "the glb file has accessor 0 that needs 48000000000 bytes at offset 0, but its buffer view has 96 bytes",
    },
    "view-past-buffer.glb": {
      bytes: boxGlb((box) => (box.json.bufferViews[1]!.byteLength = 4096)),
      code: "E_INPUT",
      message: "the glb file has buffer view 1 of 4096 bytes at offset 96, but the buffer has 168 bytes",
    },
    "index-past-vertices.glb": {
      bytes: boxGlb((box) => (box.json.accessors[0]!.count = 6)),
      code: "E_INPUT",
      message: "the glb file has the index 7 at place 8 of accessor 1, but the primitive has 6 vertices",
    },
    "node-cycle.glb": {
      bytes: boxGlb((box) => (box.json.nodes = [{ children: [1] }, { mesh: 0, children: [0] }])),
      code: "E_INPUT",
      message: "the glb file has node 0 two times in the node tree",
    },
    "lines-mode.glb": { bytes: boxGlb((box) => (box.json.meshes[0]!.primitives[0]!.mode = 1)), code: "E_INPUT", message: "with the mode 1; the reader reads the mode 4 (triangles)" },
    "deep-json.glb": {
      bytes: glbFile(null, undefined, { jsonText: `{"asset":{"version":"2.0"},"extras":${"[".repeat(5000)}${"]".repeat(5000)}}` }),
      code: "E_LIMIT",
      message: "the JSON chunk of the glb file nests deeper than 256 levels",
    },
  },
};

/** The facts of a binary STL file that the tests compare: the facet count and the bounds. */
export function stlSummary(bytes: Uint8Array): { triangles: number; min: number[]; max: number[] } {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const triangles = view.getUint32(80, true);
  if (bytes.byteLength !== 84 + 50 * triangles) throw new Error("the stl output has a wrong length");
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let t = 0; t < triangles; t++) {
    for (let k = 0; k < 9; k++) {
      const value = Math.round(view.getFloat32(84 + 50 * t + 12 + 4 * k, true) * 1000) / 1000 + 0;
      min[k % 3] = Math.min(min[k % 3]!, value);
      max[k % 3] = Math.max(max[k % 3]!, value);
    }
  }
  return { triangles, min, max };
}
