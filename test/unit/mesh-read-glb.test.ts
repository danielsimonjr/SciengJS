/**
 * The glTF binary reader (design section "STL and glTF binary"): the chunks, the refusal of each URI, the checks of each
 * count and offset, the node transforms and the limits. The files come from the builders of test/support/mesh-files.ts.
 */
import { describe, expect, test } from "bun:test";
import { writeGlb } from "../../src/mesh/glb.ts";
import { readGlb } from "../../src/mesh/read-glb.ts";
import { BOX_INDICES, bounds, boxGlb, boxGltf, boxVertices, bytesOf, concat, f32, glbFile, uints, volume6, type BoxGltf } from "../support/mesh-files.ts";
import { rejection, returned } from "../support/rejections.ts";

const LIMIT = 1000;
/** Reads a file that the reader must accept. A throw fails as an assertion. */
const readOk = (bytes: Uint8Array, limit: number) => returned(() => readGlb(bytes, limit))!;
const read = (change?: (box: BoxGltf) => void, limit = LIMIT) => readOk(boxGlb(change), limit);
/** The error of a box file after a change, as its code and message. */
const fault = (change: (box: BoxGltf) => void, limit = LIMIT): string => {
  const err = rejection(() => readGlb(boxGlb(change), limit));
  return `${err.code}: ${err.message}`;
};
const faultOf = (bytes: Uint8Array, limit = LIMIT): string => {
  const err = rejection(() => readGlb(bytes, limit));
  return `${err.code}: ${err.message}`;
};
const rounded = (values: Iterable<number>): number[] => [...values].map((v) => Math.round(v * 1e4) / 1e4 + 0);

describe("a glTF binary file of one box", () => {
  test("gives one mesh with the shared vertices, the indices, the colour and the names", () => {
    const meshes = read();
    expect(meshes.length).toBe(1);
    const mesh = meshes[0]!;
    expect(mesh.name).toBe("box");
    expect(mesh.normals).toBeUndefined();
    expect([...mesh.positions]).toEqual(boxVertices([10, 20, 30]));
    expect([...mesh.indices]).toEqual(BOX_INDICES);
    expect(mesh.faces).toEqual([{ first: 0, last: 11, color: [1, 0, 0], name: "red" }]);
    expect(volume6(meshes)).toBe(36000);
  });

  test("index types of 1, 2 and 4 bytes give the same indices", () => {
    for (const size of [1, 2, 4] as const) {
      const box = boxGltf([1, 2, 3], size);
      expect([...readOk(glbFile(box.json, box.bin), LIMIT)[0]!.indices]).toEqual(BOX_INDICES);
    }
  });

  test("a 16-bit index is read little-endian, with both bytes", () => {
    const vertices = Array.from({ length: 300 * 3 }, (_, i) => i);
    const bin = concat(f32(vertices), uints([0, 1, 299], 2));
    const meshes = read((box) => {
      box.bin = bin;
      box.json.accessors[0]!.count = 300;
      box.json.accessors[1]!.count = 3;
      box.json.bufferViews = [
        { buffer: 0, byteLength: 3600 },
        { buffer: 0, byteOffset: 3600, byteLength: 6 },
      ];
      box.json.buffers = [{ byteLength: bin.byteLength }];
    });
    expect([...meshes[0]!.indices]).toEqual([0, 1, 299]);
    const small = concat(f32(vertices), uints([0, 1, 200], 1));
    const unsigned = read((box) => {
      box.bin = small;
      box.json.accessors[0]!.count = 300;
      box.json.accessors[1] = { bufferView: 1, componentType: 5121, count: 3, type: "SCALAR" };
      box.json.bufferViews = [
        { buffer: 0, byteLength: 3600 },
        { buffer: 0, byteOffset: 3600, byteLength: 3 },
      ];
      box.json.buffers = [{ byteLength: small.byteLength }];
    });
    expect([...unsigned[0]!.indices]).toEqual([0, 1, 200]);
  });

  test("a primitive with no index accessor takes its vertices in order", () => {
    const meshes = read((box) => {
      delete box.json.meshes[0]!.primitives[0]!.indices;
      box.json.accessors[0]!.count = 6;
    });
    expect([...meshes[0]!.indices]).toEqual([0, 1, 2, 3, 4, 5]);
    expect(meshes[0]!.positions.length).toBe(18);
    expect(meshes[0]!.faces[0]!.last).toBe(1);
  });

  test("the mode 4 is the default", () => {
    expect(read((box) => delete box.json.meshes[0]!.primitives[0]!.mode)[0]!.indices.length).toBe(36);
  });

  test("the name is that of the node, then of the glTF mesh, then model", () => {
    expect(read((box) => delete box.json.nodes[0]!.name)[0]!.name).toBe("box mesh");
    expect(read((box) => (box.json.nodes[0]!.name = ""))[0]!.name).toBe("box mesh");
    expect(read((box) => (box.json.nodes[0]!.name = 7))[0]!.name).toBe("box mesh");
    const none = read((box) => {
      delete box.json.nodes[0]!.name;
      delete box.json.meshes[0]!.name;
    });
    expect(none[0]!.name).toBe("model");
    expect(read((box) => (box.json.nodes[0]!.name = "n".repeat(300)))[0]!.name).toBe("n".repeat(256));
  });

  test("a primitive with no material has no colour and no name", () => {
    expect(read((box) => delete box.json.meshes[0]!.primitives[0]!.material)[0]!.faces).toEqual([{ first: 0, last: 11, color: null }]);
  });

  test("a material with no colour factor is white, and a material with no name gives no face name", () => {
    expect(read((box) => (box.json.materials[0] = { name: "plain" }))[0]!.faces).toEqual([{ first: 0, last: 11, color: [1, 1, 1], name: "plain" }]);
    expect(read((box) => (box.json.materials[0] = { pbrMetallicRoughness: {} }))[0]!.faces).toEqual([{ first: 0, last: 11, color: [1, 1, 1] }]);
    expect(read((box) => (box.json.materials[0] = { name: "", pbrMetallicRoughness: { baseColorFactor: [0, 0.5, 1, 0.25] } }))[0]!.faces).toEqual([
      { first: 0, last: 11, color: [0, 0.5, 1] },
    ]);
    expect(read((box) => (box.json.materials[0]!.name = "m".repeat(257)))[0]!.faces[0]!.name).toBe("m".repeat(256));
  });

  test("a wrong colour factor rejects with E_INPUT", () => {
    for (const bad of [[1, 0, 0], [1, 0, 0, 1, 1], [1, 0, 2, 1], [-0.1, 0, 0, 1], [1, 0, 0, 1.5], [1, "0", 0, 1], [NaN, 0, 0, 1], "red"]) {
      expect(fault((box) => (box.json.materials[0]!.pbrMetallicRoughness = { baseColorFactor: bad }))).toBe(
        "E_INPUT: the glb file has a baseColorFactor of material 0 that is not four numbers from 0 to 1",
      );
    }
    expect(fault((box) => (box.json.meshes[0]!.primitives[0]!.material = 1))).toBe("E_INPUT: the glb file names material 1, but it has 1");
    expect(fault((box) => (box.json.materials[0]!.pbrMetallicRoughness = 5))).toBe("E_INPUT: the glb file has a pbrMetallicRoughness of material 0 that is not an object");
  });

  test("two primitives of one mesh give one mesh with two face groups", () => {
    const meshes = read((box) => {
      box.json.materials.push({ name: "blue", pbrMetallicRoughness: { baseColorFactor: [0, 0, 1, 1] } });
      box.json.accessors.push({ bufferView: 1, byteOffset: 36, componentType: 5123, count: 18, type: "SCALAR" });
      box.json.accessors[1]!.count = 18;
      box.json.meshes[0]!.primitives.push({ attributes: { POSITION: 0 }, indices: 2, material: 1 });
    });
    expect(meshes.length).toBe(1);
    expect(meshes[0]!.positions.length).toBe(48);
    expect([...meshes[0]!.indices.slice(0, 18)]).toEqual(BOX_INDICES.slice(0, 18));
    expect([...meshes[0]!.indices.slice(18)]).toEqual(BOX_INDICES.slice(18).map((i) => i + 8));
    expect(meshes[0]!.faces).toEqual([
      { first: 0, last: 5, color: [1, 0, 0], name: "red" },
      { first: 6, last: 11, color: [0, 0, 1], name: "blue" },
    ]);
    expect(volume6(meshes)).toBe(36000);
  });

  test("an interleaved buffer view with a stride is read at each stride", () => {
    const vertices = boxVertices([1, 2, 3]);
    const rows: number[] = [];
    for (let v = 0; v < 8; v++) rows.push(99, vertices[v * 3]!, vertices[v * 3 + 1]!, vertices[v * 3 + 2]!, 98);
    const bin = concat(f32(rows), uints(BOX_INDICES, 2));
    const file = boxGlb((box) => {
      box.bin = bin;
      box.json.accessors[0]!.byteOffset = 4;
      box.json.bufferViews = [
        { buffer: 0, byteOffset: 0, byteLength: 160, byteStride: 20 },
        { buffer: 0, byteOffset: 160, byteLength: 72 },
      ];
      box.json.buffers = [{ byteLength: bin.byteLength }];
    });
    expect([...readOk(file, LIMIT)[0]!.positions]).toEqual(vertices);
  });

  test("the last element of a strided accessor needs its own bytes only, not a full stride", () => {
    const bin = concat(f32([0, 0, 0, 9, 1, 0, 0, 9, 0, 1, 0]), uints([0, 1, 2], 2));
    const change = (viewLength: number) => (box: BoxGltf) => {
      box.bin = bin;
      box.json.accessors[0]!.count = 3;
      box.json.accessors[1]!.count = 3;
      box.json.bufferViews = [
        { buffer: 0, byteLength: viewLength, byteStride: 16 },
        { buffer: 0, byteOffset: 44, byteLength: 6 },
      ];
      box.json.buffers = [{ byteLength: bin.byteLength }];
    };
    expect([...read(change(44))[0]!.positions]).toEqual([0, 0, 0, 1, 0, 0, 0, 1, 0]);
    expect(fault(change(43))).toBe("E_INPUT: the glb file has accessor 0 that needs 44 bytes at offset 0, but its buffer view has 43 bytes");
  });

  test("the reader reads a file that is a view at an offset of a larger buffer", () => {
    const file = boxGlb();
    const room = new Uint8Array(file.byteLength + 9);
    room.set(file, 3);
    expect([...readOk(room.subarray(3, 3 + file.byteLength), LIMIT)[0]!.positions]).toEqual(boxVertices([10, 20, 30]));
  });

  test("the reader reads the output of the glb writer of the engine", () => {
    const first = read();
    const again = readOk(writeGlb(first), LIMIT);
    expect(again.length).toBe(1);
    expect(again[0]!.name).toBe("box");
    expect([...again[0]!.positions]).toEqual([...first[0]!.positions]);
    expect([...again[0]!.indices]).toEqual([...first[0]!.indices]);
    expect(again[0]!.faces).toEqual(first[0]!.faces);
  });
});

describe("the container of a glTF binary file", () => {
  test("a wrong magic, version or length rejects with E_INPUT", () => {
    expect(faultOf(boxGlb(undefined, { magic: 0x46546c68 }))).toBe('E_INPUT: the glb file does not start with the magic "glTF"');
    expect(faultOf(boxGlb(undefined, { version: 1 }))).toBe("E_INPUT: the glb file has the container version 1; the reader reads the version 2");
    const file = boxGlb();
    expect(faultOf(boxGlb(undefined, { length: file.byteLength + 1 }))).toBe(`E_INPUT: the glb file says a length of ${file.byteLength + 1} bytes, but it has ${file.byteLength} bytes`);
    expect(faultOf(file.subarray(0, file.byteLength - 1))).toBe(`E_INPUT: the glb file says a length of ${file.byteLength} bytes, but it has ${file.byteLength - 1} bytes`);
    expect(faultOf(boxGlb(undefined, { length: file.byteLength - 4 }))).toBe(`E_INPUT: the glb file says a length of ${file.byteLength - 4} bytes, but it has ${file.byteLength} bytes`);
  });

  test("a file shorter than the header and one chunk header rejects with E_INPUT", () => {
    for (const length of [0, 11, 12, 19]) {
      const bytes = boxGlb().slice(0, length);
      if (length >= 12) new DataView(bytes.buffer).setUint32(8, length, true);
      expect(faultOf(bytes)).toBe(`E_INPUT: the glb file has ${length} bytes; the header and the JSON chunk need 20 bytes or more`);
    }
  });

  test("a file of 20 bytes has an empty JSON chunk, which is not valid JSON", () => {
    const bytes = boxGlb().slice(0, 20);
    new DataView(bytes.buffer).setUint32(8, 20, true);
    new DataView(bytes.buffer).setUint32(12, 0, true);
    expect(faultOf(bytes)).toStartWith("E_INPUT: the JSON chunk of the glb file is not valid JSON: ");
  });

  test("a first chunk that is not JSON, or that is longer than the file, rejects with E_INPUT", () => {
    expect(faultOf(boxGlb(undefined, { jsonType: 0x004e4942 }))).toBe("E_INPUT: the first chunk of the glb file is not the JSON chunk");
    const file = glbFile({ asset: { version: "2.0" } });
    new DataView(file.buffer).setUint32(12, file.byteLength - 19, true);
    expect(faultOf(file)).toBe(`E_INPUT: the JSON chunk of the glb file says ${file.byteLength - 19} bytes, but ${file.byteLength - 20} bytes follow its header`);
  });

  test("a JSON chunk that ends at the end of the file is read", () => {
    expect(faultOf(glbFile({ asset: { version: "2.0" } }))).toBe("E_INPUT: the glb file has no scene");
  });

  test("a second chunk that is cut or longer than the file rejects with E_INPUT", () => {
    const box = boxGltf();
    const whole = glbFile(box.json, box.bin);
    expect(faultOf(glbFile(box.json, box.bin, { binLength: box.bin.byteLength + 1 }))).toBe(
      `E_INPUT: the second chunk of the glb file says ${box.bin.byteLength + 1} bytes, but ${box.bin.byteLength} bytes follow its header`,
    );
    const cut = whole.slice(0, whole.byteLength - box.bin.byteLength - 1);
    new DataView(cut.buffer).setUint32(8, cut.byteLength, true);
    expect(faultOf(cut)).toBe("E_INPUT: the second chunk of the glb file has a header of 7 bytes; a chunk header has 8 bytes");
  });

  test("a second chunk of another type is not the binary chunk, and a later chunk is ignored", () => {
    expect(faultOf(boxGlb(undefined, { binType: 0x12345678 }))).toBe("E_INPUT: the glb file has a buffer but no binary chunk");
    expect(readOk(boxGlb(undefined, { tail: new Uint8Array([4, 0, 0, 0, 1, 2, 3, 4, 9, 9, 9, 9]) }), LIMIT).length).toBe(1);
    expect(readOk(boxGlb(undefined, { tail: new Uint8Array([255, 255, 255]) }), LIMIT).length).toBe(1);
  });

  test("a JSON chunk that is not UTF-8 text of a JSON object rejects with E_INPUT", () => {
    expect(faultOf(glbFile(null, undefined, { jsonBytes: new Uint8Array([0x7b, 0x22, 0xff, 0x22, 0x3a, 0x31, 0x7d, 0x20]) }))).toBe(
      "E_INPUT: the JSON chunk of the glb file is not valid UTF-8 text",
    );
    expect(faultOf(glbFile(null, undefined, { jsonText: "{asset}" }))).toStartWith("E_INPUT: the JSON chunk of the glb file is not valid JSON: ");
    for (const text of ["[1]", "null", '"text"', "5"]) {
      expect(faultOf(glbFile(null, undefined, { jsonText: text }))).toBe("E_INPUT: the JSON chunk of the glb file is not a JSON object");
    }
  });

  test("JSON text that nests deeper than 256 levels rejects with E_LIMIT, and 256 levels pass the check", () => {
    const nested = (depth: number) => `{"asset":{"version":"2.0"},"extras":${"[".repeat(depth - 1)}${"]".repeat(depth - 1)}}`;
    expect(faultOf(glbFile(null, undefined, { jsonText: nested(257) }))).toBe("E_LIMIT: the JSON chunk of the glb file nests deeper than 256 levels");
    expect(faultOf(glbFile(null, undefined, { jsonText: nested(256) }))).toBe("E_INPUT: the glb file has no scene");
    const objects = `{"asset":{"version":"2.0"},"extras":${'{"a":'.repeat(256)}1${"}".repeat(256)}}`;
    expect(faultOf(glbFile(null, undefined, { jsonText: objects }))).toBe("E_LIMIT: the JSON chunk of the glb file nests deeper than 256 levels");
  });

  test("a bracket in a JSON string adds no level, and an escaped quote does not end the string", () => {
    const text = (value: string) => JSON.stringify({ asset: { version: "2.0", generator: value } });
    expect(faultOf(glbFile(null, undefined, { jsonText: text("[".repeat(300)) }))).toBe("E_INPUT: the glb file has no scene");
    expect(faultOf(glbFile(null, undefined, { jsonText: text('\\"' + "{".repeat(300)) }))).toBe("E_INPUT: the glb file has no scene");
    expect(faultOf(glbFile(null, undefined, { jsonText: text('a"' + "[".repeat(300)) }))).toBe("E_INPUT: the glb file has no scene");
    // A closing bracket lowers the level: 300 arrays side by side nest one level only.
    expect(faultOf(glbFile(null, undefined, { jsonText: `{"asset":{"version":"2.0"},"extras":[${"[],".repeat(300)}{}]}` }))).toBe("E_INPUT: the glb file has no scene");
    expect(faultOf(glbFile(null, undefined, { jsonText: `{"asset":{"version":"2.0"},"extras":[${"{},".repeat(300)}[]]}` }))).toBe("E_INPUT: the glb file has no scene");
    // The string ends at its quote: the brackets after it are counted.
    expect(faultOf(glbFile(null, undefined, { jsonText: `{"asset":{"version":"2.0"},"a":"x\\\\","extras":${"[".repeat(257)}${"]".repeat(257)}}` }))).toStartWith("E_LIMIT");
  });

  test("the asset version is 2 and a minor number", () => {
    expect(read((box) => (box.json.asset = { version: "2.1" })).length).toBe(1);
    for (const bad of ["1.0", "3.0", "2", "12.0", "2.0x", "2x0", 2]) {
      expect(fault((box) => (box.json.asset = { version: bad }))).toBe(`E_INPUT: the glb file has the asset version ${JSON.stringify(bad)}; the reader reads the version 2`);
    }
    expect(fault((box) => (box.json.asset = 5 as never))).toBe("E_INPUT: the glb file has the asset version undefined; the reader reads the version 2");
  });

  test("a required extension rejects with E_INPUT and its name", () => {
    expect(fault((box) => (box.json.extensionsRequired = ["KHR_draco_mesh_compression", "X"]))).toBe(
      'E_INPUT: the glb file needs the extension "KHR_draco_mesh_compression"; the reader reads no extension',
    );
    expect(fault((box) => (box.json.extensionsRequired = ["KHR_mesh_quantization"]))).toBe(
      'E_INPUT: the glb file needs the extension "KHR_mesh_quantization"; the reader reads no extension',
    );
    expect(fault((box) => (box.json.extensionsRequired = { KHR_x: true }))).toBe("E_INPUT: the glb file has extensionsRequired that is not a list");
    expect(fault((box) => (box.json.extensionsRequired = "KHR_x"))).toBe("E_INPUT: the glb file has extensionsRequired that is not a list");
    expect(read((box) => (box.json.extensionsRequired = [])).length).toBe(1);
    expect(read((box) => (box.json.extensionsUsed = ["KHR_materials_unlit"])).length).toBe(1);
  });
});

describe("the reader reads no other file and makes no request", () => {
  test("a buffer with a uri rejects with E_INPUT, for each kind of address", () => {
    for (const uri of ["https://example.com/a.bin", "a.bin", "data:application/octet-stream;base64,AAAA", "file:///etc/passwd", ""]) {
      expect(fault((box) => (box.json.buffers[0]!.uri = uri))).toBe("E_INPUT: the glb file has a uri in buffer 0; the reader reads the binary chunk only");
    }
    expect(fault((box) => (box.json.buffers[0]!.uri = null))).toBe("E_INPUT: the glb file has a uri in buffer 0; the reader reads the binary chunk only");
  });

  test("a second buffer rejects with E_INPUT, with or without a uri", () => {
    expect(fault((box) => box.json.buffers.push({ byteLength: 4 }))).toBe("E_INPUT: the glb file has 2 buffers; the reader reads the one buffer of the binary chunk");
    expect(fault((box) => box.json.buffers.push({ byteLength: 4, uri: "b.bin" }))).toBe("E_INPUT: the glb file has a uri in buffer 1; the reader reads the binary chunk only");
  });

  test("an image with a uri rejects with E_INPUT, and an image in a buffer view passes", () => {
    for (const uri of ["https://example.com/a.png", "a.png", "data:image/png;base64,AAAA"]) {
      expect(fault((box) => (box.json.images = [{ bufferView: 0, mimeType: "image/png" }, { uri }]))).toBe(
        "E_INPUT: the glb file has a uri in image 1; the reader reads no other file",
      );
    }
    expect(read((box) => (box.json.images = [{ bufferView: 0, mimeType: "image/png" }])).length).toBe(1);
    expect(fault((box) => (box.json.images = { uri: "a.png" }))).toBe("E_INPUT: the glb file has images that is not a list");
    expect(fault((box) => (box.json.images = [5]))).toBe("E_INPUT: the glb file has an entry 0 of images that is not an object");
  });

  test("a file with a buffer and no binary chunk rejects with E_INPUT", () => {
    const box = boxGltf();
    expect(faultOf(glbFile(box.json))).toBe("E_INPUT: the glb file has a buffer but no binary chunk");
  });

  test("a buffer longer than the binary chunk rejects, and a chunk with padding passes", () => {
    const length = boxGltf().bin.byteLength;
    expect(fault((box) => (box.json.buffers[0]!.byteLength = length + 1))).toBe(`E_INPUT: the glb file has a buffer of ${length + 1} bytes, but its binary chunk has ${length} bytes`);
    expect(fault((box) => (box.json.buffers[0]!.byteLength = -1))).toBe("E_INPUT: the glb file has a byteLength of buffer 0 that is not a whole number from 0");
    const padded = read((box) => (box.bin = concat(box.bin, new Uint8Array(4))));
    expect(padded[0]!.indices.length).toBe(36);
  });
});

describe("each count and each offset is checked against the bytes", () => {
  test("a buffer view outside the buffer rejects with E_INPUT", () => {
    expect(fault((box) => (box.json.bufferViews[1]!.byteLength = 73))).toBe("E_INPUT: the glb file has buffer view 1 of 73 bytes at offset 96, but the buffer has 168 bytes");
    expect(fault((box) => (box.json.bufferViews[1]!.byteOffset = 97))).toBe("E_INPUT: the glb file has buffer view 1 of 72 bytes at offset 97, but the buffer has 168 bytes");
    expect(fault((box) => (box.json.bufferViews[0]!.byteLength = 2 ** 40))).toStartWith("E_INPUT: the glb file has buffer view 0 of 1099511627776 bytes");
    expect(fault((box) => (box.json.bufferViews[0]!.buffer = 1))).toBe("E_INPUT: the glb file names buffer 1, but it has 1");
    expect(fault((box) => delete box.json.bufferViews[0]!.buffer)).toBe("E_INPUT: the glb file names buffer undefined, but it has 1");
  });

  test("the buffer view is in the buffer of the JSON, not in the padding of the chunk", () => {
    const err = fault((box) => {
      box.json.buffers[0]!.byteLength = 166;
    });
    expect(err).toBe("E_INPUT: the glb file has buffer view 1 of 72 bytes at offset 96, but the buffer has 166 bytes");
  });

  test("a number that is not a whole number from 0 rejects with E_INPUT", () => {
    for (const bad of [-1, 1.5, "8", 2 ** 53, null, NaN]) {
      expect(fault((box) => (box.json.accessors[0]!.count = bad))).toBe("E_INPUT: the glb file has a count of accessor 0 that is not a whole number from 0");
    }
    expect(fault((box) => (box.json.bufferViews[0]!.byteOffset = -4))).toBe("E_INPUT: the glb file has a byteOffset of buffer view 0 that is not a whole number from 0");
    expect(fault((box) => (box.json.bufferViews[0]!.byteLength = "96"))).toBe("E_INPUT: the glb file has a byteLength of buffer view 0 that is not a whole number from 0");
    expect(fault((box) => (box.json.accessors[1]!.byteOffset = 0.5))).toBe("E_INPUT: the glb file has a byteOffset of accessor 1 that is not a whole number from 0");
  });

  test("an accessor that ends after its buffer view rejects with E_INPUT before a value is read", () => {
    expect(fault((box) => (box.json.accessors[0]!.count = 9))).toBe("E_INPUT: the glb file has accessor 0 that needs 108 bytes at offset 0, but its buffer view has 96 bytes");
    expect(fault((box) => (box.json.accessors[0]!.byteOffset = 1))).toBe("E_INPUT: the glb file has accessor 0 that needs 96 bytes at offset 1, but its buffer view has 96 bytes");
    expect(fault((box) => (box.json.accessors[1]!.count = 39))).toBe("E_INPUT: the glb file has accessor 1 that needs 78 bytes at offset 0, but its buffer view has 72 bytes");
    expect(fault((box) => (box.json.accessors[0]!.count = 9007199254740991))).toStartWith("E_INPUT: the glb file has accessor 0 that needs ");
  });

  test("a huge count in a small file rejects with E_INPUT, not with a memory error", () => {
    expect(fault((box) => (box.json.accessors[1]!.count = 3e9), 1e12)).toStartWith("E_INPUT: the glb file has accessor 1 that needs 6000000000 bytes");
  });

  test("an accessor with a count of 0 needs no byte", () => {
    const err = fault((box) => {
      box.json.accessors[1]!.count = 0;
      box.json.accessors[1]!.byteOffset = 72;
    });
    expect(err).toBe("E_INPUT: the glb file has accessor 1 with a count of 0");
  });

  test("a wrong stride rejects with E_INPUT", () => {
    for (const bad of [8, 3, 256, 14, "12"]) {
      expect(fault((box) => (box.json.bufferViews[0]!.byteStride = bad))).toBe(
        "E_INPUT: the glb file has a byteStride of buffer view 0 that is not a multiple of 4 from 12 to 252",
      );
    }
    expect(read((box) => (box.json.bufferViews[0]!.byteStride = 12)).length).toBe(1);
    const wide = fault((box) => (box.json.bufferViews[0]!.byteStride = 252));
    expect(wide).toBe("E_INPUT: the glb file has accessor 0 that needs 1776 bytes at offset 0, but its buffer view has 96 bytes");
  });

  test("a sparse accessor and an accessor with no buffer view reject with E_INPUT", () => {
    const sparse = { count: 1, indices: { bufferView: 1, componentType: 5123 }, values: { bufferView: 0 } };
    expect(fault((box) => (box.json.accessors[0]!.sparse = sparse))).toBe("E_INPUT: the glb file has the sparse accessor 0; the reader reads no sparse accessor");
    expect(fault((box) => (box.json.accessors[1]!.sparse = null))).toBe("E_INPUT: the glb file has the sparse accessor 1; the reader reads no sparse accessor");
    expect(fault((box) => delete box.json.accessors[0]!.bufferView)).toBe("E_INPUT: the glb file has accessor 0 with no buffer view");
    expect(fault((box) => (box.json.accessors[0]!.bufferView = 2))).toBe("E_INPUT: the glb file names buffer view 2, but it has 2");
  });

  test("a wrong accessor type or component type rejects with E_INPUT", () => {
    expect(fault((box) => (box.json.accessors[0]!.type = "VEC2"))).toBe('E_INPUT: the glb file has accessor 0 of the type "VEC2" and the component type 5126; POSITION is VEC3 of FLOAT');
    expect(fault((box) => (box.json.accessors[0]!.componentType = 5123))).toBe('E_INPUT: the glb file has accessor 0 of the type "VEC3" and the component type 5123; POSITION is VEC3 of FLOAT');
    for (const bad of [5126, 5120, 5122, 5124]) {
      expect(fault((box) => (box.json.accessors[1]!.componentType = bad))).toBe(
        `E_INPUT: the glb file has accessor 1 of the type "SCALAR" and the component type ${bad}; an index is SCALAR of an unsigned type`,
      );
    }
    expect(fault((box) => (box.json.accessors[1]!.type = "VEC3"))).toStartWith('E_INPUT: the glb file has accessor 1 of the type "VEC3"');
  });

  test("an index that is not less than the vertex count rejects with E_INPUT", () => {
    const err = fault((box) => {
      box.bin = box.bin.slice();
      new DataView(box.bin.buffer).setUint16(96 + 2 * 5, 8, true);
    });
    expect(err).toBe("E_INPUT: the glb file has the index 8 at place 5 of accessor 1, but the primitive has 8 vertices");
    expect(fault((box) => (box.json.accessors[0]!.count = 7))).toBe("E_INPUT: the glb file has the index 7 at place 8 of accessor 1, but the primitive has 7 vertices");
  });

  test("an index count that is not a multiple of 3 rejects with E_INPUT", () => {
    expect(fault((box) => (box.json.accessors[1]!.count = 35))).toBe("E_INPUT: the glb file has a primitive of mesh 0 with 35 indices; a triangle takes 3");
    const noIndex = fault((box) => {
      delete box.json.meshes[0]!.primitives[0]!.indices;
      box.json.accessors[0]!.count = 7;
    });
    expect(noIndex).toBe("E_INPUT: the glb file has a primitive of mesh 0 with 7 indices; a triangle takes 3");
  });

  test("a coordinate that is not finite rejects with E_INPUT", () => {
    for (const bad of [NaN, Infinity]) {
      const err = fault((box) => {
        box.bin = box.bin.slice();
        new DataView(box.bin.buffer).setFloat32(4 * 7, bad, true);
      });
      expect(err).toBe(`E_INPUT: the glb file gives the coordinate ${bad} to vertex 2 of mesh "box"; a coordinate is a finite single-precision number`);
    }
    expect(fault((box) => (box.json.nodes[0]!.scale = [1e38, 1, 1]))).toBe('E_INPUT: the glb file gives the coordinate Infinity to vertex 1 of mesh "box"; a coordinate is a finite single-precision number');
  });

  test("a primitive of another mode, or with no POSITION, rejects with E_INPUT", () => {
    for (const mode of [0, 1, 2, 3, 5, 6, "4"]) {
      expect(fault((box) => (box.json.meshes[0]!.primitives[0]!.mode = mode))).toBe(
        `E_INPUT: the glb file has a primitive of mesh 0 with the mode ${JSON.stringify(mode)}; the reader reads the mode 4 (triangles)`,
      );
    }
    expect(fault((box) => (box.json.meshes[0]!.primitives[0]!.attributes = {}))).toBe("E_INPUT: the glb file names accessor undefined, but it has 2");
    expect(fault((box) => delete box.json.meshes[0]!.primitives[0]!.attributes)).toBe("E_INPUT: the glb file has a primitive of mesh 0 with no attributes");
    expect(fault((box) => (box.json.meshes[0]!.primitives[0]!.indices = 2))).toBe("E_INPUT: the glb file names accessor 2, but it has 2");
    expect(fault((box) => (box.json.meshes[0]!.primitives = []))).toBe("E_INPUT: the glb file has mesh 0 with no primitive");
    expect(fault((box) => delete (box.json.meshes[0] as { primitives?: unknown }).primitives)).toBe("E_INPUT: the glb file has mesh 0 with no primitive");
  });

  test("a list of the JSON that is not a list of objects rejects with E_INPUT", () => {
    expect(fault((box) => (box.json.accessors = {} as never))).toBe("E_INPUT: the glb file has accessors that is not a list");
    expect(fault((box) => (box.json.nodes = [null as never]))).toBe("E_INPUT: the glb file has an entry 0 of nodes that is not an object");
    expect(fault((box) => (box.json.meshes = [[] as never]))).toBe("E_INPUT: the glb file has an entry 0 of meshes that is not an object");
  });
});

describe("the scene and the node tree", () => {
  test("the reader reads the scene that scene names, or the first scene", () => {
    const two = (box: BoxGltf) => {
      box.json.nodes.push({ mesh: 0, name: "other", translation: [100, 0, 0] });
      box.json.scenes = [{ nodes: [0] }, { nodes: [1] }];
    };
    expect(read(two).map((m) => m.name)).toEqual(["box"]);
    const second = read((box) => {
      two(box);
      box.json.scene = 1;
    });
    expect(second.map((m) => m.name)).toEqual(["other"]);
    const first = read((box) => {
      two(box);
      delete box.json.scene;
    });
    expect(first.map((m) => m.name)).toEqual(["box"]);
  });

  test("a file with no scene, or with a scene index outside the list, rejects with E_INPUT", () => {
    expect(fault((box) => (box.json.scenes = []))).toBe("E_INPUT: the glb file has no scene");
    expect(fault((box) => (box.json.scene = 1))).toBe("E_INPUT: the glb file names scene 1, but it has 1");
    expect(fault((box) => (box.json.scene = -1))).toBe("E_INPUT: the glb file names scene -1, but it has 1");
    expect(fault((box) => (box.json.scene = 0.5))).toBe("E_INPUT: the glb file names scene 0.5, but it has 1");
    expect(fault((box) => (box.json.scenes = [{ nodes: [1] }]))).toBe("E_INPUT: the glb file names node 1, but it has 1");
    expect(fault((box) => (box.json.scenes = [{ nodes: 0 } as never]))).toBe("E_INPUT: the glb file has nodes of scene 0 that is not a list");
  });

  test("a scene with no node, and a node with no mesh, give no mesh", () => {
    expect(read((box) => (box.json.scenes = [{} as never]))).toEqual([]);
    expect(read((box) => delete box.json.nodes[0]!.mesh)).toEqual([]);
  });

  test("a translation, a scale and a matrix move the positions", () => {
    expect(bounds(read((box) => (box.json.nodes[0]!.translation = [1, 2, 3])))).toEqual({ min: [1, 2, 3], max: [11, 22, 33] });
    expect(bounds(read((box) => (box.json.nodes[0]!.scale = [2, 0.5, 0.1])))).toEqual({ min: [0, 0, 0], max: [20, 10, 3] });
    // Column-major: x' = 2x + 5, y' = 3z + 6, z' = 4y + 7. The order of y and z changes, so the matrix mirrors.
    const matrix = [2, 0, 0, 0, 0, 0, 4, 0, 0, 3, 0, 0, 5, 6, 7, 1];
    const meshes = read((box) => (box.json.nodes[0]!.matrix = matrix));
    expect(bounds(meshes)).toEqual({ min: [5, 6, 7], max: [25, 96, 87] });
    expect(volume6(meshes)).toBe(6 * 6000 * 24);
  });

  test("the order is scale, then rotation, then translation", () => {
    const half = Math.SQRT1_2;
    // A turn of 90 degrees about z: x goes to y, y goes to -x.
    const meshes = read((box) => Object.assign(box.json.nodes[0]!, { scale: [2, 1, 1], rotation: [0, 0, half, half], translation: [100, 0, 0] }));
    const { min, max } = bounds(meshes);
    expect(rounded(min)).toEqual([80, 0, 0]);
    expect(rounded(max)).toEqual([100, 20, 30]);
    expect(Math.round(volume6(meshes))).toBe(72000);
  });

  test("a rotation about x and a rotation about y turn the right axes", () => {
    const half = Math.SQRT1_2;
    for (const rotation of [[half, 0, 0, half], [0, half, 0, half], [0.5, 0.5, 0.5, 0.5]]) {
      const turned = read((box) => (box.json.nodes[0]!.rotation = rotation));
      // A rotation does not mirror: the triangles keep their order and the volume stays positive.
      expect([...turned[0]!.indices]).toEqual(BOX_INDICES);
      expect(Math.round(volume6(turned))).toBe(36000);
    }
    const aboutX = bounds(read((box) => (box.json.nodes[0]!.rotation = [half, 0, 0, half])));
    expect(rounded(aboutX.min)).toEqual([0, -30, 0]);
    expect(rounded(aboutX.max)).toEqual([10, 0, 20]);
    const aboutY = bounds(read((box) => (box.json.nodes[0]!.rotation = [0, half, 0, half])));
    expect(rounded(aboutY.min)).toEqual([0, 0, -10]);
    expect(rounded(aboutY.max)).toEqual([30, 20, 0]);
    // A turn of 120 degrees about the axis (1, 1, 1): x goes to y, y goes to z and z goes to x.
    const diagonal = bounds(read((box) => (box.json.nodes[0]!.rotation = [0.5, 0.5, 0.5, 0.5])));
    expect(rounded(diagonal.max)).toEqual([30, 10, 20]);
    expect(rounded(diagonal.min)).toEqual([0, 0, 0]);
  });

  test("a mirror transform turns the order of each triangle, so the volume stays positive", () => {
    const meshes = read((box) => (box.json.nodes[0]!.scale = [-1, 1, 1]));
    expect(bounds(meshes)).toEqual({ min: [-10, 0, 0], max: [0, 20, 30] });
    expect(volume6(meshes)).toBe(36000);
    expect([...meshes[0]!.indices.slice(0, 6)]).toEqual([0, 3, 2, 0, 1, 3]);
    const twice = read((box) => (box.json.nodes[0]!.scale = [-1, -1, 1]));
    expect([...twice[0]!.indices]).toEqual(BOX_INDICES);
    expect(volume6(twice)).toBe(36000);
  });

  test("the transform of a parent applies after the transform of its child", () => {
    const meshes = read((box) => {
      box.json.nodes = [
        { name: "root", translation: [100, 0, 0], scale: [2, 2, 2], children: [1] },
        { name: "child", mesh: 0, translation: [1, 0, 0] },
      ];
    });
    expect(meshes.map((m) => m.name)).toEqual(["child"]);
    expect(bounds(meshes)).toEqual({ min: [102, 0, 0], max: [122, 40, 60] });
  });

  test("a glTF mesh that two nodes use gives two meshes, in the order of the nodes", () => {
    const meshes = read((box) => {
      box.json.nodes = [{ name: "group", children: [1, 2] }, { name: "a", mesh: 0 }, { name: "b", mesh: 0, translation: [50, 0, 0] }, { name: "c", mesh: 0, translation: [0, 0, 90] }];
      box.json.scenes = [{ nodes: [0, 3] }];
    });
    expect(meshes.map((m) => m.name)).toEqual(["a", "b", "c"]);
    expect(bounds([meshes[1]!]).min).toEqual([50, 0, 0]);
    expect(bounds([meshes[2]!]).min).toEqual([0, 0, 90]);
  });

  test("a wrong transform rejects with E_INPUT", () => {
    expect(fault((box) => (box.json.nodes[0]!.matrix = [1, 0, 0, 0]))).toBe("E_INPUT: the glb file has a matrix of node 0 that is not 16 finite numbers");
    expect(fault((box) => (box.json.nodes[0]!.matrix = Array.from({ length: 16 }, () => "1")))).toBe("E_INPUT: the glb file has a matrix of node 0 that is not 16 finite numbers");
    expect(fault((box) => (box.json.nodes[0]!.translation = [1, 2]))).toBe("E_INPUT: the glb file has a translation of node 0 that is not 3 finite numbers");
    expect(fault((box) => (box.json.nodes[0]!.scale = [1, 2, null]))).toBe("E_INPUT: the glb file has a scale of node 0 that is not 3 finite numbers");
    expect(fault((box) => (box.json.nodes[0]!.rotation = [0, 0, 0]))).toBe("E_INPUT: the glb file has a rotation of node 0 that is not 4 finite numbers");
    expect(fault((box) => (box.json.nodes[0]!.rotation = "x"))).toBe("E_INPUT: the glb file has a rotation of node 0 that is not 4 finite numbers");
  });

  test("a number of a transform that JSON reads as Infinity rejects with E_INPUT", () => {
    const box = boxGltf();
    box.json.nodes[0]!.scale = "SCALE";
    const text = JSON.stringify(box.json).replace('"SCALE"', "[1e999,1,1]");
    expect(faultOf(glbFile(null, box.bin, { jsonText: text }))).toBe("E_INPUT: the glb file has a scale of node 0 that is not 3 finite numbers");
  });

  test("a node that the walk reaches two times rejects with E_INPUT, so a cycle cannot loop", () => {
    expect(fault((box) => (box.json.nodes[0]!.children = [0]))).toBe("E_INPUT: the glb file has node 0 two times in the node tree");
    const diamond = fault((box) => {
      box.json.nodes = [{ children: [1, 2] }, { children: [3] }, { children: [3] }, { mesh: 0 }];
    });
    expect(diamond).toBe("E_INPUT: the glb file has node 3 two times in the node tree");
    expect(fault((box) => (box.json.scenes = [{ nodes: [0, 0] }]))).toBe("E_INPUT: the glb file has node 0 two times in the node tree");
    expect(fault((box) => (box.json.nodes[0]!.children = [4]))).toBe("E_INPUT: the glb file names node 4, but it has 1");
    expect(fault((box) => (box.json.nodes[0]!.children = 0))).toBe("E_INPUT: the glb file has children of node 0 that is not a list");
  });

  test("a node tree of 256 levels is read, and a deeper tree rejects with E_LIMIT", () => {
    const chain = (levels: number) => (box: BoxGltf) => {
      box.json.nodes = Array.from({ length: levels }, (_, i) => (i === levels - 1 ? { mesh: 0, name: "leaf" } : { children: [i + 1], translation: [1, 0, 0] }));
    };
    const meshes = read(chain(256));
    expect(meshes[0]!.name).toBe("leaf");
    expect(bounds(meshes).min).toEqual([255, 0, 0]);
    expect(fault(chain(257))).toBe("E_LIMIT: the node tree of the glb file nests deeper than 256 levels");
  });
});

describe("the triangle limit and the vertex limit", () => {
  test("a triangle count at the limit passes, and one more rejects with E_LIMIT", () => {
    expect(read(undefined, 12).length).toBe(1);
    expect(fault(() => {}, 11)).toBe("E_LIMIT: the glb file has more than 11 triangles; the limit is 11");
  });

  test("the limit counts each node that uses a mesh, before a mesh is allocated", () => {
    const many = (count: number) => (box: BoxGltf) => {
      box.json.nodes = Array.from({ length: count }, () => ({ mesh: 0 }));
      box.json.scenes = [{ nodes: box.json.nodes.map((_, i) => i) }];
    };
    expect(read(many(3), 36).length).toBe(3);
    expect(fault(many(3), 35)).toBe("E_LIMIT: the glb file has more than 35 triangles; the limit is 35");
    expect(fault(many(50000), 500000)).toBe("E_LIMIT: the glb file has more than 500000 triangles; the limit is 500000");
  });

  test("a vertex sum over three times the limit rejects with E_LIMIT", () => {
    // 8 vertices and 2 triangles: the limit 2 permits 6 vertices.
    const few = (box: BoxGltf) => {
      box.json.accessors[1]!.count = 6;
    };
    expect(fault(few, 2)).toBe("E_LIMIT: the glb file has more than 6 vertices; the limit is three for each of 2 triangles");
    expect(read(few, 3).length).toBe(1);
    const nine = (box: BoxGltf) => {
      few(box);
      box.bin = concat(f32([...boxVertices([1, 1, 1]), 5, 5, 5]), new Uint8Array(12), uints(BOX_INDICES, 2));
      box.json.accessors[0]!.count = 9;
      box.json.bufferViews = [
        { buffer: 0, byteLength: 108 },
        { buffer: 0, byteOffset: 120, byteLength: 72 },
      ];
      box.json.buffers = [{ byteLength: 192 }];
    };
    expect(read(nine, 3)[0]!.positions.length).toBe(27);
  });
});

describe("the bytes of the JSON chunk", () => {
  test("a byte order mark or a NUL in the chunk is not valid JSON", () => {
    expect(faultOf(glbFile(null, undefined, { jsonBytes: concat(new Uint8Array([0xef, 0xbb, 0xbf]), bytesOf('{"asset":{"version":"2.0"}} ')) }))).toStartWith("E_INPUT: the JSON chunk of the glb file is not valid JSON");
  });
});
