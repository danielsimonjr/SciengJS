// The corpus of the USD readers: each file of test/corpus/usda and test/corpus/usdz, built by the builders of
// usd-files.ts and zip-files.ts. The script
// test/corpus/regenerate-usd-files.ts writes the files. A test holds that the files in git are the files of this
// table, so a file cannot change without a change here.
import { BOX_INDICES, boxVertices } from "./mesh-files.ts";
import { boxPrim, meshPrim, tuples, usdaFile, xformPrim } from "./usd-files.ts";
import { zipFile, type ZipFileEntry } from "./usdz-zip-files.ts";
import { zipFile as zipWithParts } from "./zip-files.ts";

/** A text that the reader must reject: the error code, a part of the message, and the line and the column of the error. */
export interface BadUsda {
  text: string;
  code: "E_INPUT" | "E_LIMIT" | "E_UNSUPPORTED";
  message: string;
  line?: number;
  column?: number;
}

const order = (...names: string[]): string => `uniform token[] xformOpOrder = [${names.map((n) => `"${n}"`).join(", ")}]`;

/** A box of six quads in the form of an export of a 3D program: metres, a root prim, normals, texture coordinates and a material. */
const boxQuads = usdaFile(
  [
    'def Xform "root" (',
    "    customData = {",
    "        dictionary exporter = {",
    "            bool generated = 1",
    "        }",
    "    }",
    ")",
    "{",
    '    def Xform "Cube"',
    "    {",
    '        custom string userProperties:object_name = "Cube"',
    "        matrix4d xformOp:transform = ( (1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 1, 0), (0, 0, 0, 1) )",
    '        uniform token[] xformOpOrder = ["xformOp:transform"]',
    "",
    '        def Mesh "Cube" (',
    "            active = true",
    '            prepend apiSchemas = ["MaterialBindingAPI"]',
    "        )",
    "        {",
    "            float3[] extent = [(0, 0, 0), (0.01, 0.02, 0.03)]",
    "            int[] faceVertexCounts = [4, 4, 4, 4, 4, 4]",
    "            int[] faceVertexIndices = [0, 2, 3, 1, 4, 5, 7, 6, 0, 1, 5, 4, 2, 6, 7, 3, 0, 4, 6, 2, 1, 3, 7, 5]",
    "            rel material:binding = </root/_materials/Material>",
    `            normal3f[] normals = ${tuples(new Array<number>(72).fill(0).map((_, i) => (i % 3 === 2 ? 1 : 0)))} (`,
    '                interpolation = "faceVarying"',
    "            )",
    `            point3f[] points = ${tuples(boxVertices([0.01, 0.02, 0.03]))}`,
    "            bool[] primvars:sharp_face = [1, 1, 1, 1, 1, 1] (",
    '                interpolation = "uniform"',
    "            )",
    `            texCoord2f[] primvars:st = [${new Array<string>(24).fill("(0.5, 0.25)").join(", ")}] (`,
    '                interpolation = "faceVarying"',
    "            )",
    '            uniform token subdivisionScheme = "none"',
    "        }",
    "    }",
    "",
    '    def Scope "_materials"',
    "    {",
    '        def Material "Material"',
    "        {",
    "            token outputs:surface.connect = </root/_materials/Material/Principled_BSDF.outputs:surface>",
    "",
    '            def Shader "Principled_BSDF"',
    "            {",
    '                uniform token info:id = "UsdPreviewSurface"',
    "                float inputs:clearcoat = 0",
    "                color3f inputs:diffuseColor = (0.8, 0.8, 0.8)",
    "                token outputs:surface",
    "            }",
    "        }",
    "    }",
    "}",
  ].join("\n"),
  '(\n    defaultPrim = "root"\n    doc = "a test file"\n    metersPerUnit = 1\n    upAxis = "Z"\n)\n',
);

/** Two boxes below transforms, in centimetres with the Y axis up (the defaults of USD). The second box is a mirror. */
const nestedTransforms = usdaFile(
  xformPrim(
    "assembly",
    ["double3 xformOp:translate = (0, 0, 10)", "float3 xformOp:rotateXYZ = (0, 0, 90)", order("xformOp:translate", "xformOp:rotateXYZ")],
    [
      xformPrim("plain", ["double3 xformOp:translate = (5, 0, 0)", "float3 xformOp:scale = (2, 2, 2)", order("xformOp:translate", "xformOp:scale")], [boxPrim("box", [1, 2, 3], [], "        ")], "    "),
      xformPrim(
        "mirror",
        ["matrix4d xformOp:transform = ( (-1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 1, 0), (-5, 0, 0, 1) )", "float xformOp:rotateY:unused = 45", order("xformOp:transform")],
        [boxPrim("box", [1, 2, 3], ["float xformOp:rotateX = 180", "double3 xformOp:translate:lift = (0, 2, 3)", order("xformOp:translate:lift", "xformOp:rotateX")], "        ")],
        "    ",
      ),
    ],
  ),
  "",
);

const SIX_COLOURS = [1, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 1, 1, 0, 1.5, -1, 0.5];

/** A box with one colour for each face, a box with one colour, and names from displayName. */
const colours = usdaFile(
  [
    xformPrim("Part_1", [], [boxPrim("mesh", [10, 20, 30], [`color3f[] primvars:displayColor = ${tuples(SIX_COLOURS)} (`, '    interpolation = "uniform"', ")"], "    ")]).replace('def Xform "Part_1"', 'def Xform "Part_1" (\n    displayName = "part \\"one\\""\n)'),
    boxPrim("plain", [5, 5, 5], ["color3f[] primvars:displayColor = [(0.2, 0.4, 0.6)]"], "", [40, 0, 0]).replace('def Mesh "plain"', 'def Mesh "plain" (\n    displayName = "the second box"\n)'),
  ].join("\n\n"),
);

/** Each prim kind: a Scope, a prim with no type, prims that the reader skips, and the warnings of the reader. */
const primKinds = usdaFile(
  [
    'def Scope "geometry"',
    "{",
    '    def "group"',
    "    {",
    meshPrim("triangles", boxVertices([4, 5, 6]), new Array<number>(12).fill(3), BOX_INDICES, ['uniform token subdivisionScheme = "catmullClark"'], "        "),
    meshPrim(
      "left_handed",
      boxVertices([1, 1, 1], [10, 0, 0]),
      new Array<number>(12).fill(3),
      BOX_INDICES.map((_, i) => BOX_INDICES[i - (i % 3) + [0, 2, 1][i % 3]!]!),
      ['uniform token subdivisionScheme = "none"', 'uniform token orientation = "leftHanded"'],
      "        ",
    ),
    "    }",
    boxPrim("hidden", [100, 100, 100], ['token visibility = "invisible"'], "    "),
    "}",
    'over Xform "not_composed"',
    "{",
    boxPrim("over_box", [100, 100, 100], [], "    "),
    "}",
    'class Mesh "_class_box"',
    "{",
    "}",
    'def Xform "inactive" (',
    "    active = false",
    ")",
    "{",
    boxPrim("inactive_box", [100, 100, 100], [], "    "),
    "}",
    'def Camera "camera"',
    "{",
    "    float focalLength = 50",
    "}",
    'def Sphere "ball"',
    "{",
    "    double radius = 2",
    "}",
    'def Material "skin"',
    "{",
    '    def Shader "image"',
    "    {",
    "        asset inputs:file = @./textures/skin.png@",
    "    }",
    "}",
  ].join("\n"),
);

/** The good files, by file name. */
export const GOOD_USDA: Record<string, string> = {
  "box-quads.usda": boxQuads,
  "nested-transforms.usda": nestedTransforms,
  "colours.usda": colours,
  "prim-kinds.usda": primKinds,
};

const TRI = [0, 0, 0, 1, 0, 0, 0, 1, 0];
const NO_COMPOSITION = "the reader reads one file with no composition";
/** A file with one triangle in a Mesh with extra lines. The Mesh starts at line 7. */
const triangle = (more: string[], counts = [3], indices = [0, 1, 2], points = TRI): string => usdaFile(meshPrim("t", points, counts, indices, more));
/** A file with one prim that has the given prim data, at line 8. */
const withData = (data: string): string => usdaFile(`def Xform "part" (\n    ${data}\n)\n{\n}`);
/** A triangle below an Xform with the given property lines, from line 9. */
const below = (lines: string[]): string => usdaFile(xformPrim("x", lines, [meshPrim("t", TRI, [3], [0, 1, 2], [], "    ")]));

/** The bad files, by file name: one for each rejection of the reader. */
export const BAD_USDA: Record<string, BadUsda> = {
  "reference.usda": { text: withData("prepend references = @./part.usda@</part>"), code: "E_UNSUPPORTED", message: `line 8: the usda file has a reference; ${NO_COMPOSITION}`, line: 8, column: 13 },
  "payload.usda": { text: withData("payload = @https://example.invalid/part.usdc@"), code: "E_UNSUPPORTED", message: `line 8: the usda file has a payload; ${NO_COMPOSITION}`, line: 8, column: 5 },
  "inherits.usda": { text: withData("inherits = </_class_part>"), code: "E_UNSUPPORTED", message: `line 8: the usda file has an inherit arc; ${NO_COMPOSITION}`, line: 8, column: 5 },
  "specializes.usda": { text: withData("specializes = </base>"), code: "E_UNSUPPORTED", message: `line 8: the usda file has a specialize arc; ${NO_COMPOSITION}`, line: 8, column: 5 },
  "variant-selection.usda": { text: withData('variants = {\n        string size = "big"\n    }'), code: "E_UNSUPPORTED", message: `line 8: the usda file has a variant set; ${NO_COMPOSITION}`, line: 8, column: 5 },
  "variant-set.usda": {
    text: usdaFile('def Xform "part"\n{\n    variantSet "size" = {\n        "big" {\n            def Mesh "m" { }\n        }\n    }\n}'),
    code: "E_UNSUPPORTED",
    message: `line 9: the usda file has a variant set; ${NO_COMPOSITION}`,
    line: 9,
    column: 5,
  },
  "sublayer.usda": {
    text: usdaFile(meshPrim("t", TRI, [3], [0, 1, 2]), '(\n    subLayers = [\n        @./base.usda@,\n        @../../../etc/passwd@\n    ]\n    upAxis = "Z"\n)\n'),
    code: "E_UNSUPPORTED",
    message: "line 3: the usda file has a sublayer; the reader reads one file and opens no other file",
    line: 3,
    column: 5,
  },
  "time-samples.usda": {
    text: triangle(["point3f[] points.timeSamples = {", "    0: [(0, 0, 0), (1, 0, 0), (0, 1, 0)],", "    24: [(0, 0, 1), (1, 0, 1), (0, 1, 1)],", "}"]),
    code: "E_UNSUPPORTED",
    message: "line 12: the attribute points has time samples; the reader reads no animation",
    line: 12,
    column: 15,
  },
  "hole-indices.usda": { text: triangle(["int[] holeIndices = [0]"]), code: "E_UNSUPPORTED", message: "line 12: the mesh has holeIndices; the reader reads no hole of a face", line: 12, column: 11 },
  "orient-op.usda": { text: below(["quatf xformOp:orient = (1, 0, 0, 0)", order("xformOp:orient")]), code: "E_UNSUPPORTED", message: "line 9: the reader does not read the transform op xformOp:orient", line: 9, column: 11 },
  "invert-op.usda": {
    text: below(["double3 xformOp:translate:pivot = (1, 2, 3)", order("xformOp:translate:pivot", "!invert!xformOp:translate:pivot")]),
    code: "E_UNSUPPORTED",
    message: "line 10: xformOpOrder names !invert!xformOp:translate:pivot; the reader does not invert an op",
    line: 10,
    column: 21,
  },
  "reset-stack.usda": {
    text: below(["double3 xformOp:translate = (1, 2, 3)", order("!resetXformStack!", "xformOp:translate")]),
    code: "E_UNSUPPORTED",
    message: "line 10: xformOpOrder names !resetXformStack!; the reader does not reset the transform of the parents",
    line: 10,
    column: 21,
  },
  "missing-op.usda": { text: below([order("xformOp:translate")]), code: "E_INPUT", message: "line 9: xformOpOrder names xformOp:translate, and the prim has no value for that attribute", line: 9, column: 21 },
  "projective-matrix.usda": {
    text: below(["matrix4d xformOp:transform = ( (1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 1, 0.5), (0, 0, 0, 1) )", order("xformOp:transform")]),
    code: "E_INPUT",
    message: "line 9: the matrix of xformOp:transform is not an affine transform; its last column must be 0, 0, 0 and 1",
    line: 9,
    column: 14,
  },
  "index-past-points.usda": { text: triangle([], [3], [0, 1, 3]), code: "E_INPUT", message: "line 11: faceVertexIndices[2] is 3; the mesh has 3 points", line: 11, column: 11 },
  "negative-index.usda": { text: triangle([], [3], [0, -1, 2]), code: "E_INPUT", message: "line 11: the index -1 is less than 0", line: 11, column: 35 },
  "count-sum.usda": { text: triangle([], [3, 3], [0, 1, 2]), code: "E_INPUT", message: "line 11: faceVertexIndices has 3 indexes, and the sum of faceVertexCounts is 6", line: 11, column: 11 },
  "face-of-two-points.usda": { text: triangle([], [2], [0, 1]), code: "E_INPUT", message: "line 10: a face has 2 points; a face has 3 points or more", line: 10, column: 31 },
  "nan-point.usda": { text: triangle([]).replace("(0, 1, 0)", "(0, nan, 0)"), code: "E_INPUT", message: 'line 9: the usda file has "nan" where a finite number must be', line: 9, column: 51 },
  "huge-point.usda": { text: triangle([]).replace("(0, 1, 0)", "(0, 1e39, 0)"), code: "E_INPUT", message: 'line 9: point 2 of the mesh "t" is not a finite single-precision number after the transform', line: 9, column: 15 },
  "fraction-count.usda": { text: triangle([]).replace("[3]", "[3.0]"), code: "E_INPUT", message: 'line 10: the usda file has "3.0" where an integer must be', line: 10, column: 31 },
  "trailing-comma.usda": { text: triangle([]).replace("[0, 1, 2]", "[0, 1, 2,]"), code: "E_INPUT", message: 'line 11: the usda file has "]" where an integer must be', line: 11, column: 40 },
  "colour-count.usda": {
    text: triangle(["color3f[] primvars:displayColor = [(1, 0, 0), (0, 1, 0)] (", '    interpolation = "uniform"', ")"]),
    code: "E_INPUT",
    message: "line 12: primvars:displayColor has 2 values; a uniform colour has one value for each of the 1 faces",
    line: 12,
    column: 15,
  },
  "points-two-times.usda": { text: triangle(["point3f[] points = [(0, 0, 0)]"]), code: "E_INPUT", message: "line 12: the prim has the attribute points two times", line: 12, column: 15 },
  "up-axis-x.usda": { text: usdaFile(meshPrim("t", TRI, [3], [0, 1, 2]), '(\n    upAxis = "X"\n)\n'), code: "E_INPUT", message: 'line 3: upAxis is "X"; the value must be "Y" or "Z"', line: 3, column: 14 },
  "meters-per-unit-zero.usda": { text: usdaFile(meshPrim("t", TRI, [3], [0, 1, 2]), "(\n    metersPerUnit = 0\n)\n"), code: "E_INPUT", message: "line 3: metersPerUnit is 0; the value must be a finite number larger than 0", line: 3, column: 21 },
  "cut-file.usda": { text: triangle([]).slice(0, triangle([]).indexOf("(0, 1, 0)") + 5), code: "E_INPUT", message: 'line 9: the usda file ends where "," must be', line: 9, column: 52 },
  "open-string.usda": { text: usdaFile('def Mesh "t\n{\n}'), code: "E_INPUT", message: "line 7: the string does not end on its line", line: 7, column: 10 },
  "c-comment.usda": { text: usdaFile("/* a comment in the form of C */\ndef Mesh \"t\"\n{\n}"), code: "E_INPUT", message: 'line 7: the character "/" is not in the USD text subset', line: 7, column: 1 },
  "wrong-bracket.usda": { text: usdaFile('def Mesh "t"\n{\n    custom dictionary data = {\n        int[] a = [1, 2)\n    }\n}'), code: "E_INPUT", message: 'line 10: the usda file has ")" where "]" must be', line: 10, column: 24 },
  "binary-form.usda": { text: "PXR-USDC\u0000\u0008\u0000\u0000\u0000\u0000\u0000\u0000", code: "E_INPUT", message: 'line 1: the file must start with "#usda 1.0"', line: 1, column: 1 },
  "version-2.usda": { text: '#usda 2.0\ndef Mesh "t"\n{\n}\n', code: "E_INPUT", message: 'line 1: the file must start with "#usda 1.0"', line: 1, column: 1 },
  "deep-prims.usda": { text: usdaFile('def "a" {\n'.repeat(300) + "}\n".repeat(300)), code: "E_LIMIT", message: "the usda file nests deeper than 256 levels", line: 263, column: 1 },
  "deep-value.usda": { text: usdaFile(`def "a"\n{\n    custom int[] deep = ${"[".repeat(5000)}${"]".repeat(5000)}\n}`), code: "E_LIMIT", message: "the usda file nests deeper than 256 levels", line: 9, column: 280 },
  "no-triangles.usda": { text: usdaFile('def Xform "empty"\n{\n    def Mesh "nothing"\n    {\n    }\n}'), code: "E_INPUT", message: "the usda source holds no triangles" },
};

/** A package that the reader must reject: the bytes, the error code, a part of the message, and the position of an error of the text. */
export interface BadUsdz {
  bytes: Uint8Array;
  code: "E_INPUT" | "E_LIMIT" | "E_UNSUPPORTED";
  message: string;
  line?: number;
  column?: number;
}

const bytesOfText = (text: string): Uint8Array => new TextEncoder().encode(text);
const LAYER: ZipFileEntry = { name: "model.usda", data: bytesOfText(boxQuads) };
/** A layer with one triangle, for the bad packages. */
const SMALL: ZipFileEntry = { name: "model.usda", data: bytesOfText(triangle([])) };
/** Bytes that start as a PNG file. The reader does not read them. */
const PNG: ZipFileEntry = { name: "textures/skin.png", data: Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 1, 2, 3]) };
const USDC: ZipFileEntry = { name: "scene.usdc", data: Uint8Array.from([...bytesOfText("PXR-USDC"), 0, 8, 0, 0, 0, 0, 0, 0, 0x58, 0, 0, 0, 0, 0, 0, 0]) };

/** The good packages, by file name. */
export const GOOD_USDZ: Record<string, Uint8Array> = {
  "box.usdz": zipFile([LAYER], { align: true }),
  "with-texture.usdz": zipFile([{ name: "scene.usd", data: bytesOfText(colours) }, PNG, { name: "notes/readme.txt", data: bytesOfText("The reader does not read this entry.\n") }], { align: true }),
};

const cutPackage = zipFile([SMALL], { align: true });

/** The bad packages, by file name: one for each rejection of the package reader, and three with a fault of the text. */
export const BAD_USDZ: Record<string, BadUsdz> = {
  "binary-first.usdz": { bytes: zipFile([USDC, PNG], { align: true }), code: "E_UNSUPPORTED", message: 'the usdz file has the first entry "scene.usdc", which is a usdc file; the reader does not read the binary form of USD' },
  "binary-in-usd.usdz": { bytes: zipFile([{ ...USDC, name: "scene.usd" }], { align: true }), code: "E_UNSUPPORTED", message: 'the usdz file has the first entry "scene.usd", which is a usdc file' },
  "picture-first.usdz": { bytes: zipFile([PNG, SMALL], { align: true }), code: "E_INPUT", message: 'the usdz file has the first entry "textures/skin.png", which is not a USD file; the first entry must be a usda file' },
  "compressed.usdz": { bytes: zipFile([{ ...SMALL, method: 8 }]), code: "E_UNSUPPORTED", message: 'the usdz file has the entry "model.usda" with the compression method 8; a USD package holds stored entries only' },
  "compressed-second.usdz": { bytes: zipFile([SMALL, { ...PNG, method: 8 }]), code: "E_UNSUPPORTED", message: 'the usdz file has the entry "textures/skin.png" with the compression method 8' },
  "encrypted.usdz": { bytes: zipFile([{ ...SMALL, flags: 1 }]), code: "E_UNSUPPORTED", message: 'the entry "model.usda" of the ZIP archive is encrypted' },
  "data-descriptor.usdz": { bytes: zipWithParts([{ name: "model.usda", data: SMALL.data, descriptor: {} }]), code: "E_UNSUPPORTED", message: 'the usdz file has the entry "model.usda" with a data descriptor' },
  "zip64.usdz": { bytes: zipFile([SMALL], { zip64Locator: true }), code: "E_UNSUPPORTED", message: "the ZIP archive uses ZIP64; the reader reads no ZIP64 archive" },
  "zip64-size.usdz": { bytes: zipFile([{ ...SMALL, size: 0xffffffff, packedSize: 0xffffffff }]), code: "E_UNSUPPORTED", message: "the ZIP archive uses ZIP64" },
  "two-parts.usdz": { bytes: zipFile([SMALL], { disk: 1, directoryDisk: 1 }), code: "E_UNSUPPORTED", message: "the ZIP archive has more than one disk; the reader reads one file only" },
  "path-traversal.usdz": { bytes: zipFile([SMALL, { name: "../../outside.usda", data: SMALL.data }]), code: "E_INPUT", message: 'the entry name "../../outside.usda" of the ZIP archive has a .. segment' },
  "absolute-path.usdz": { bytes: zipFile([SMALL, { name: "/etc/passwd", data: new Uint8Array(0) }]), code: "E_INPUT", message: 'the entry name "/etc/passwd" of the ZIP archive starts with a slash' },
  "backslash-path.usdz": { bytes: zipFile([{ name: "..\\model.usda", data: SMALL.data }]), code: "E_INPUT", message: 'the entry name "..\\\\model.usda" of the ZIP archive has a backslash' },
  "name-not-utf8.usdz": { bytes: zipFile([{ name: Uint8Array.from([0x6d, 0xff, 0xfe, 0x2e, 0x75, 0x73, 0x64, 0x61]), data: SMALL.data }]), code: "E_INPUT", message: "the name of the entry 1 of the ZIP archive is not UTF-8 text" },
  "overlap.usdz": { bytes: zipFile([SMALL, { ...SMALL, name: "other.usda", localOffset: 0 }]), code: "E_INPUT", message: 'the entry "other.usda" of the ZIP archive starts at the offset 0, before the end of the entry before it at the offset' },
  "size-past-directory.usdz": {
    bytes: zipFile([{ ...PNG, name: "a.usda", size: 4000, packedSize: 4000, local: { size: 4000, packedSize: 4000 } }]),
    code: "E_INPUT",
    message: 'the data of the entry "a.usda" of the ZIP archive is outside the data of the archive',
  },
  "offset-past-file.usdz": { bytes: zipFile([{ ...SMALL, localOffset: 4000000000 }]), code: "E_INPUT", message: 'the entry "model.usda" of the ZIP archive has no local header at the offset 4000000000' },
  "directory-past-file.usdz": { bytes: zipFile([SMALL], { directoryOffset: 4000000000 }), code: "E_INPUT", message: "the central directory of the ZIP archive (56 bytes at the offset 4000000000)" },
  "local-name.usdz": { bytes: zipFile([{ ...SMALL, local: { name: "other.usda" } }]), code: "E_INPUT", message: 'the local header of the entry "model.usda" of the ZIP archive has another name' },
  "wrong-crc.usdz": { bytes: zipFile([{ ...SMALL, crc: 0x12345678 }]), code: "E_INPUT", message: ", but the directory gives 12345678" },
  "too-many-entries.usdz": { bytes: zipFile([SMALL], { count: 5000 }), code: "E_LIMIT", message: "the ZIP archive has 5000 entries; the limit is 1024" },
  "no-entry.usdz": { bytes: zipFile([]), code: "E_INPUT", message: "the ZIP archive has no entry" },
  "cut-file.usdz": { bytes: cutPackage.slice(0, cutPackage.length - 10), code: "E_INPUT", message: "the ZIP archive has no end record in its last 65557 bytes" },
  "usda-text.usdz": { bytes: bytesOfText(boxQuads), code: "E_INPUT", message: "the ZIP archive has no end record in its last 65557 bytes" },
  "text-not-utf8.usdz": { bytes: zipFile([{ name: "model.usda", data: Uint8Array.from([...bytesOfText("#usda 1.0\n# "), 0xc3, 0x28, 0x0a]) }]), code: "E_INPUT", message: 'the usdz file has the first entry "model.usda" with text that is not valid UTF-8' },
  "payload-in-text.usdz": {
    bytes: zipFile([{ name: "model.usda", data: bytesOfText(BAD_USDA["payload.usda"]!.text) }, USDC], { align: true }),
    code: "E_UNSUPPORTED",
    message: BAD_USDA["payload.usda"]!.message,
    line: 8,
    column: 5,
  },
  "fault-in-text.usdz": { bytes: zipFile([{ name: "model.usda", data: bytesOfText(BAD_USDA["index-past-points.usda"]!.text) }], { align: true }), code: "E_INPUT", message: BAD_USDA["index-past-points.usda"]!.message, line: 11, column: 11 },
  "no-triangles.usdz": { bytes: zipFile([{ name: "model.usda", data: bytesOfText("#usda 1.0\n") }], { align: true }), code: "E_INPUT", message: "the usdz source holds no triangles" },
};
