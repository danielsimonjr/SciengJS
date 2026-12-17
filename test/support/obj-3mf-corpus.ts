// The corpus of the OBJ reader and of the 3MF reader: each file of test/corpus/obj and test/corpus/3mf. The script
// test/corpus/regenerate-obj-3mf-files.ts writes the files. A test holds that the files in git are the files of this
// table, so a file cannot change without a change here. The OBJ files are written by hand. The 3MF files come from
// the 3MF writer of the engine and from the ZIP builder of zip-files.ts.
import type { CadMesh } from "../../src/mesh/read.ts";
import { write3mf } from "../../src/mesh/threemf.ts";
import { boxTriangles, bytesOf } from "./mesh-files.ts";
import { boxObj, objQuads, objTriangles, objVertices } from "./obj-files.ts";
import { BOX_MODEL, CONTENT_TYPES, MATERIAL_NAMESPACE, PRODUCTION_NAMESPACE, boxObject, modelOf, package3mf, relationships, type PackageOptions } from "./threemf-files.ts";
import { fixedDeflate, zipFile, type ZipPart } from "./zip-files.ts";

/** A file that a reader must reject: its bytes, the error code and a part of the message. */
export interface BadMeshFile {
  bytes: Uint8Array;
  code: "E_INPUT" | "E_LIMIT" | "E_UNSUPPORTED";
  message: string;
}

/** Two boxes in two solids, with faces of four corners, the three long forms of a reference, a material and CR LF. */
const quadsGroups =
  "# two boxes\r\nmtllib parts.mtl\r\no left\r\n" +
  objVertices([10, 20, 30], [0, 0, 0], "\r\n") +
  "vt 0 0\r\nvn 0 0 1\r\nusemtl red\r\ns 1\r\n" +
  objQuads(0, (i) => `${i}/1/1`, "\r\n") +
  "g right side\r\n" +
  objVertices([5, 5, 5], [40, 0, 0], "\r\n") +
  objQuads(8, (i) => `${i}//1`, "\r\n");

/** A box with negative indices, a statement on two lines, a vertex colour, a line and a statement of free-form geometry. */
const negativeContinued =
  objVertices([4, 5, 6]).replace(/\n/g, " 1 0.5 0.25 0.125\n") +
  "cstype bezier\nl 1 2\n" +
  objTriangles(-9)
    .replace(/^f (\S+) (\S+) /gm, "f $1 $2 \\\n  ")
    .replace(/\n$/, "");

/** A cube with two face groups, for the 3MF writer of the engine. */
function cube(size: [number, number, number], name: string): CadMesh {
  return {
    name,
    positions: Float32Array.from(boxTriangles(size).flat()),
    normals: undefined,
    indices: Uint32Array.from({ length: 36 }, (_, i) => i),
    faces: [
      { first: 0, last: 3, color: [1, 0, 0], name: "red side" },
      { first: 4, last: 11, color: null },
    ],
  };
}

/** A package whose parts are deflated with the fixed codes, so the bytes are the same on each platform. */
function deflated(model: string, options: PackageOptions = {}): Uint8Array {
  const encoder = new TextEncoder();
  const part = (name: string, text: string): ZipPart => ({ name, data: encoder.encode(text), method: 8, payload: fixedDeflate(encoder.encode(text)) });
  return zipFile([part("[Content_Types].xml", CONTENT_TYPES), part("_rels/.rels", options.rels ?? relationships()), { ...part("3D/3dmodel.model", model), ...options.modelPart }, ...(options.more ?? [])], options.zip);
}

/** An assembly in inches: a box, a second object that holds the box two times (one copy mirrored), colours and an element of an extension. */
const assembly = modelOf(
  ' <basematerials id="5">\n  <base name="steel" displaycolor="#8090A0"/>\n  <base name="brass" displaycolor="#C0A040FF"/>\n </basematerials>\n' +
    ' <m:colorgroup id="6">\n  <m:color color="#FF0000"/>\n </m:colorgroup>\n' +
    boxObject(1, 'type="model" name="block" pid="5" pindex="0"', [1, 2, 3], [0, 0, 0], (t) => (t < 2 ? ' pid="5" p1="1"' : "")) +
    ' <object id="2" type="model" name="pair">\n  <components>\n   <component objectid="1"/>\n   <component objectid="1" transform="-1 0 0 0 1 0 0 0 1 -2 0 0"/>\n  </components>\n </object>\n',
  ' <item objectid="2" transform="1 0 0 0 1 0 0 0 1 10 0 0"/>\n <item objectid="1" transform="0 1 0 -1 0 0 0 0 1 0 10 0"/>\n',
  `unit="inch" xmlns:m="${MATERIAL_NAMESPACE}"`,
);

/** The good files, by input type and file name. */
export const GOOD_MESH_FILES: Record<"obj" | "3mf", Record<string, Uint8Array>> = {
  obj: {
    "box.obj": bytesOf(boxObj()),
    "quads-groups.obj": bytesOf(quadsGroups),
    "negative-continued.obj": bytesOf(negativeContinued),
  },
  "3mf": {
    "box-engine.3mf": write3mf([cube([10, 20, 30], "box"), cube([1, 1, 1], "small")]),
    "box-deflated.3mf": deflated(BOX_MODEL),
    "assembly-inch.3mf": deflated(assembly),
    "box-descriptor.3mf": package3mf(BOX_MODEL, { rels: null, modelPart: { descriptor: {} }, more: [{ name: "Metadata/thumbnail.png", data: Uint8Array.from([0x89, 0x50, 0x4e, 0x47]) }] }),
  },
};

const TRIANGLE = "v 0 0 0\nv 1 0 0\nv 0 1 0\n";
const tiny = new Uint8Array(16);
const cycle = modelOf(
  ' <object id="1">\n  <components>\n   <component objectid="2"/>\n  </components>\n </object>\n <object id="2">\n  <components>\n   <component objectid="1"/>\n  </components>\n </object>\n',
  ' <item objectid="1"/>\n',
);

/** The bad files, by input type and file name. */
export const BAD_MESH_FILES: Record<"obj" | "3mf", Record<string, BadMeshFile>> = {
  obj: {
    "index-zero.obj": { bytes: bytesOf(TRIANGLE + "f 1 0 3\n"), code: "E_INPUT", message: 'line 4: the face names the vertex "0"' },
    "index-past-vertices.obj": { bytes: bytesOf(TRIANGLE + "f 1 2 4\n"), code: "E_INPUT", message: 'line 4: the face names the vertex "4"; the file has 3 vertices before this line' },
    "nan-coordinate.obj": { bytes: bytesOf("v 0 0 0\nv 1 nan 0\nv 0 1 0\nf 1 2 3\n"), code: "E_INPUT", message: 'line 2: the obj file has "nan" where a finite number must be' },
    "two-vertex-face.obj": { bytes: bytesOf(TRIANGLE + "f 1 2\n"), code: "E_INPUT", message: "line 4: the face has 2 vertices; a face has 3 or more" },
    "unknown-statement.obj": { bytes: bytesOf("solid box\nfacet normal 0 0 1\n"), code: "E_INPUT", message: 'line 1: the obj file has the statement "solid", which the reader does not know' },
    "long-statement.obj": { bytes: bytesOf(TRIANGLE + "f 1 2 3" + " ".repeat(65530) + "\n"), code: "E_LIMIT", message: "line 4: a statement of the obj file is longer than 65536 characters" },
    "no-face.obj": { bytes: bytesOf(TRIANGLE + "# no face\n"), code: "E_INPUT", message: "the obj source holds no triangles" },
  },
  "3mf": {
    "not-a-zip.3mf": { bytes: bytesOf("solid box\nendsolid box\n" + "#".repeat(40)), code: "E_INPUT", message: "the ZIP archive has no end record" },
    "bad-crc.3mf": { bytes: deflated(BOX_MODEL, { modelPart: { central: { crc: 0x12345678 }, local: { crc: 0x12345678 } } }), code: "E_INPUT", message: "the central directory gives 12345678" },
    "wrong-size.3mf": {
      bytes: deflated(BOX_MODEL, { modelPart: { central: { size: 100 }, local: { size: 100 } } }),
      code: "E_INPUT",
      message: 'the deflated entry "3D/3dmodel.model" of the ZIP archive expands to more than its declared size of 100 bytes',
    },
    "local-size-differs.3mf": {
      bytes: deflated(BOX_MODEL, { modelPart: { local: { size: 100 } } }),
      code: "E_INPUT",
      message: 'the local header of the entry "3D/3dmodel.model" of the ZIP archive does not agree with the central directory',
    },
    "dot-dot-path.3mf": {
      bytes: deflated(BOX_MODEL, { more: [{ name: "../../outside.txt", data: tiny }] }),
      code: "E_INPUT",
      message: 'the entry name "../../outside.txt" of the ZIP archive has a .. segment',
    },
    "absolute-path.3mf": { bytes: deflated(BOX_MODEL, { more: [{ name: "/etc/outside.txt", data: tiny }] }), code: "E_INPUT", message: "starts with a slash" },
    "zip64-marker.3mf": { bytes: deflated(BOX_MODEL, { more: [{ name: "big.bin", data: tiny, central: { size: 0xffffffff } }] }), code: "E_UNSUPPORTED", message: "the ZIP archive uses ZIP64" },
    "zip64-locator.3mf": {
      bytes: deflated(BOX_MODEL, { zip: { beforeEnd: Uint8Array.from([0x50, 0x4b, 0x06, 0x07, ...new Uint8Array(16)]) } }),
      code: "E_UNSUPPORTED",
      message: "the ZIP archive uses ZIP64",
    },
    "encrypted.3mf": { bytes: deflated(BOX_MODEL, { modelPart: { flags: 1 } }), code: "E_UNSUPPORTED", message: 'the entry "3D/3dmodel.model" of the ZIP archive is encrypted' },
    "method-bzip2.3mf": { bytes: deflated(BOX_MODEL, { more: [{ name: "a.bz2", data: tiny, method: 12 }] }), code: "E_UNSUPPORTED", message: "has the compression method 12" },
    "model-over-limit.3mf": {
      bytes: deflated(BOX_MODEL, { modelPart: { central: { size: 300000000 }, local: { size: 300000000 } } }),
      code: "E_LIMIT",
      message: 'the entry "3D/3dmodel.model" of the ZIP archive expands to 300000000 bytes; the limit is 268435456',
    },
    "total-over-limit.3mf": {
      bytes: deflated(BOX_MODEL, { more: [{ name: "a.bin", data: tiny, method: 8, payload: fixedDeflate(tiny), central: { size: 0x7fffffff } }] }),
      code: "E_LIMIT",
      message: "the entries of the ZIP archive expand to more than 1073741824 bytes",
    },
    "no-content-types.3mf": { bytes: package3mf(BOX_MODEL, { contentTypes: null }), code: "E_INPUT", message: "the 3mf file has no part [Content_Types].xml" },
    "external-target.3mf": {
      bytes: deflated(BOX_MODEL, { rels: relationships("https://example.com/3dmodel.model").replace("/>", ' TargetMode="External"/>') }),
      code: "E_INPUT",
      message: "has an external target; the reader reads no file outside the package",
    },
    "doctype.3mf": {
      bytes: deflated(BOX_MODEL.replace("<model ", '<!DOCTYPE model [<!ENTITY a "aaaaaaaaaa">]>\n<model ')),
      code: "E_INPUT",
      message: "line 2: a DOCTYPE declaration is not permitted",
    },
    "index-past-vertices.3mf": {
      bytes: deflated(BOX_MODEL.replace('v2="7" v3="5"', 'v2="7" v3="8"')),
      code: "E_INPUT",
      message: "line 28: the triangle of the 3mf model names the vertex 8; its mesh has 8 vertices",
    },
    "required-extension.3mf": {
      bytes: deflated(modelOf(boxObject(1), ' <item objectid="1"/>\n', `unit="millimeter" xmlns:p="${PRODUCTION_NAMESPACE}" requiredextensions="p"`)),
      code: "E_UNSUPPORTED",
      message: 'line 2: the 3mf model requires the extensions "p"',
    },
    "component-cycle.3mf": { bytes: deflated(cycle), code: "E_INPUT", message: "the components make a cycle" },
    "no-triangle.3mf": { bytes: deflated(modelOf(boxObject(1), "")), code: "E_INPUT", message: "the 3mf source holds no triangles" },
  },
};
