/**
 * The 3MF package reader (design section "OBJ and 3MF"): the parts of the package, the way to the model part, the
 * content type, the limits of the parts, and the round trip through the 3MF writer of the engine.
 */
import { describe, expect, test } from "bun:test";
import { THREEMF_LIMITS, read3mf } from "../../src/mesh/read-3mf.ts";
import type { CadMesh } from "../../src/mesh/read.ts";
import { THREEMF_PROPERTY_WARNING } from "../../src/mesh/threemf-model.ts";
import { write3mf } from "../../src/mesh/threemf.ts";
import { boxTriangles } from "../support/mesh-files.ts";
import { trianglesOf } from "../support/obj-files.ts";
import { rejection, returned } from "../support/rejections.ts";
import { BOX_MODEL, CONTENT_TYPES, MODEL_CONTENT_TYPE, MODEL_RELATIONSHIP, boxObject, modelOf, package3mf, relationships, type PackageOptions } from "../support/threemf-files.ts";

const read = (bytes: Uint8Array, maxFacets = 1000, limits = THREEMF_LIMITS) => returned(() => read3mf(bytes, maxFacets, limits))!;
const fault = (bytes: Uint8Array, maxFacets = 1000, limits = THREEMF_LIMITS): string => {
  const err = rejection(() => read3mf(bytes, maxFacets, limits));
  return `${err.code}: ${err.message}`;
};
const packed = (options: PackageOptions = {}, model = BOX_MODEL) => package3mf(model, options);
const BOX = boxTriangles([10, 20, 30]);
const FALLBACK = "the 3mf file names no 3D model part in _rels/.rels; the reader takes the part 3D/3dmodel.model";
const text = (value: string): Uint8Array => new TextEncoder().encode(value);

describe("the parts of a 3MF package", () => {
  test("a package with stored parts and a package with deflated parts give the same meshes", () => {
    const stored = read(packed());
    expect(stored.warnings).toEqual([]);
    expect(trianglesOf(stored.meshes)).toEqual(BOX);
    expect(stored.meshes[0]!.name).toBe("box");
    expect(read(packed({ method: 8 }))).toEqual(stored);
  });

  test("the limits are those of the ZIP reader, 256 MiB of the model part, 1 MiB of each small part and 65536 copies", () => {
    expect(THREEMF_LIMITS).toEqual({ maxEntries: 1024, maxNameBytes: 512, maxTotalBytes: 1073741824, maxModelBytes: 268435456, maxSmallPartBytes: 1048576, maxCopies: 65536 });
  });

  test("a file that is not a ZIP archive rejects", () => {
    expect(fault(text("solid box\nendsolid box\n" + " ".repeat(40)))).toBe("E_INPUT: the ZIP archive has no end record in its last 65557 bytes");
    expect(fault(new Uint8Array(0))).toBe("E_INPUT: the ZIP archive has 0 bytes; an archive has 22 bytes or more");
  });

  test("a package with no [Content_Types].xml rejects", () => {
    expect(fault(packed({ contentTypes: null }))).toBe("E_INPUT: the 3mf file has no part [Content_Types].xml; the file is not a 3MF package");
  });

  test("the model part is the target of the first 3D model relationship", () => {
    const other = ' <Relationship Target="/Metadata/thumbnail.png" Id="rel9" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/thumbnail"/>\n';
    const second = ` <Relationship Target="/3D/second.model" Id="rel8" Type="${MODEL_RELATIONSHIP}"/>\n`;
    for (const [target, name] of [["/3D/3dmodel.model", "3D/3dmodel.model"], ["/part/main.model", "part/main.model"], ["3D/relative.model", "3D/relative.model"]] as const) {
      expect(trianglesOf(read(packed({ rels: relationships(target, other), modelName: name })).meshes)).toEqual(BOX);
    }
    // The first model relationship wins: the part of the second one is not in the package.
    expect(read(packed({ rels: relationships("/3D/second.model", ` <Relationship Target="/3D/3dmodel.model" Id="rel7" Type="${MODEL_RELATIONSHIP}"/>\n`) })).warnings).toEqual([]);
    expect(fault(packed({ rels: relationships("/3D/3dmodel.model", second) }))).toBe('E_INPUT: the 3mf file has no part "3D/second.model", which _rels/.rels names as the 3D model part');
  });

  test("a relationship with no target, or with a target outside the package, rejects", () => {
    expect(fault(packed({ rels: relationships("/3D/3dmodel.model").replace('Target="/3D/3dmodel.model" ', "") }))).toBe("E_INPUT: the 3D model relationship of the part _rels/.rels of the 3mf file has no Target");
    expect(fault(packed({ rels: relationships("/3D/3dmodel.model").replace("/>", ' TargetMode="External"/>') }))).toBe(
      "E_INPUT: the 3D model relationship of the part _rels/.rels of the 3mf file has an external target; the reader reads no file outside the package",
    );
    expect(read(packed({ rels: relationships("/3D/3dmodel.model").replace("/>", ' TargetMode="Internal"/>') })).meshes.length).toBe(1);
    expect(fault(packed({ rels: relationships("https://example.com/a.model") }))).toBe('E_INPUT: the 3mf file has no part "https://example.com/a.model", which _rels/.rels names as the 3D model part');
    expect(fault(packed({ rels: relationships("/../3D/3dmodel.model") }))).toContain("E_INPUT: the 3mf file has no part");
    expect(fault(packed({ rels: relationships("//3D/3dmodel.model") }))).toContain('has no part "/3D/3dmodel.model"');
  });

  test("a package with no _rels/.rels, or with no model relationship, takes 3D/3dmodel.model with a warning", () => {
    const none = read(packed({ rels: null }));
    expect(none.warnings).toEqual([FALLBACK]);
    expect(trianglesOf(none.meshes)).toEqual(BOX);
    const empty = relationships().replace(MODEL_RELATIONSHIP, "urn:other");
    expect(read(packed({ rels: empty })).warnings).toEqual([FALLBACK]);
    expect(fault(packed({ rels: null, modelName: "3D/other.model" }))).toBe('E_INPUT: the 3mf file has no part "3D/3dmodel.model"; the file has no 3D model part');
  });

  test("the warnings of the package come before the warnings of the model", () => {
    const model = BOX_MODEL.replace('name="box"', 'name="box" pid="9" pindex="0"');
    expect(read(packed({ rels: null }, model)).warnings).toEqual([FALLBACK, THREEMF_PROPERTY_WARNING]);
    expect(read(packed({}, model)).warnings).toEqual([THREEMF_PROPERTY_WARNING]);
  });

  test("the root of _rels/.rels is Relationships in its namespace, and a relationship of another namespace is not read", () => {
    expect(fault(packed({ rels: relationships().replace(/Relationships/g, "Relations") }))).toBe('E_INPUT: the root of the part _rels/.rels of the 3mf file is "Relations"; the root is Relationships of the package namespace');
    expect(fault(packed({ rels: relationships().replace("http://schemas.openxmlformats.org/package/2006/relationships", "urn:other") }))).toContain("the root is Relationships of the package namespace");
    const foreign = relationships().replace("<Relationship ", '<q:Relationship xmlns:q="urn:q" ');
    expect(read(packed({ rels: foreign })).warnings).toEqual([FALLBACK]);
  });

  test("the content type of the model part comes from an Override or from the Default of its extension", () => {
    const override = CONTENT_TYPES.replace(' <Default Extension="model"', ' <Override PartName="/3D/3dmodel.model"').replace("</Types>", ' <Default Extension="model" ContentType="text/plain"/>\n</Types>');
    expect(read(packed({ contentTypes: override })).meshes.length).toBe(1);
    expect(read(packed({ contentTypes: CONTENT_TYPES.replace('Extension="model"', 'Extension="MODEL"').replace(MODEL_CONTENT_TYPE, MODEL_CONTENT_TYPE.toUpperCase()) })).meshes.length).toBe(1);
    expect(read(packed({ rels: relationships("/3D/3dmodel.MODEL"), modelName: "3D/3dmodel.MODEL" })).meshes.length).toBe(1);
    const wrong = 'E_INPUT: the part "3D/3dmodel.model" of the 3mf file has the content type "text/plain"; a 3D model part has ' + MODEL_CONTENT_TYPE;
    expect(fault(packed({ contentTypes: CONTENT_TYPES.replace(MODEL_CONTENT_TYPE, "text/plain") }))).toBe(wrong);
    // An Override of the part wins over the Default of the extension.
    expect(fault(packed({ contentTypes: CONTENT_TYPES.replace("</Types>", ' <Override PartName="/3D/3dmodel.model" ContentType="text/plain"/>\n</Types>') }))).toBe(wrong);
    expect(read(packed({ contentTypes: CONTENT_TYPES.replace("</Types>", ' <Override PartName="/3D/other.model" ContentType="text/plain"/>\n</Types>') })).meshes.length).toBe(1);
    expect(fault(packed({ contentTypes: CONTENT_TYPES.replace(/ <Default Extension="model"[^\n]*\n/, "") }))).toBe(
      'E_INPUT: the part "3D/3dmodel.model" of the 3mf file has no content type; a 3D model part has ' + MODEL_CONTENT_TYPE,
    );
    expect(fault(packed({ contentTypes: CONTENT_TYPES.replace(/Types/g, "Kinds") }))).toBe('E_INPUT: the root of the part [Content_Types].xml of the 3mf file is "Kinds"; the root is Types of the package namespace');
  });

  test("a model part with no extension takes an Override only", () => {
    const options: PackageOptions = { rels: relationships("/model"), modelName: "model" };
    expect(fault(packed(options))).toContain('the part "model" of the 3mf file has no content type');
    // The extension comes from the last segment of the name. A dot in a folder name is not the start of an extension.
    const folder = CONTENT_TYPES.replace('Extension="model"', 'Extension="b/model"');
    expect(fault(packed({ contentTypes: folder, rels: relationships("/3D/a.b/model"), modelName: "3D/a.b/model" }))).toContain("has no content type");
    const override = CONTENT_TYPES.replace("</Types>", ` <Override PartName="/model" ContentType="${MODEL_CONTENT_TYPE}"/>\n</Types>`);
    expect(read(packed({ ...options, contentTypes: override })).meshes.length).toBe(1);
  });

  test("an error in a small part names the part, and an error in the model part has its line", () => {
    expect(fault(packed({ rels: "<!DOCTYPE a><Relationships/>" }))).toBe(
      "E_INPUT: the part _rels/.rels of the 3mf file: line 1: a DOCTYPE declaration is not permitted; the reader reads no DTD and expands no entity",
    );
    expect(fault(packed({ contentTypes: "<Types>&ent;</Types>" }))).toContain("E_INPUT: the part [Content_Types].xml of the 3mf file: line 1: ");
    const err = rejection(() => read3mf(packed({}, BOX_MODEL.replace('v2="7" v3="5"', 'v2="7" v3="8"')), 1000));
    expect({ code: err.code, line: err.line, message: err.message }).toEqual({ code: "E_INPUT", line: 28, message: "line 28: the triangle of the 3mf model names the vertex 8; its mesh has 8 vertices" });
    const small = rejection(() => read3mf(packed({ rels: "<a>\n<b>\n</a>" }), 1000));
    expect(small.line).toBeUndefined();
  });

  test("a part that is not UTF-8 text rejects", () => {
    const bad = new Uint8Array([...text(BOX_MODEL)]);
    bad[bad.indexOf(0x62)] = 0xff;
    expect(fault(package3mf(bad))).toBe('E_INPUT: the part "3D/3dmodel.model" of the 3mf file is not UTF-8 text');
    const withMark = new Uint8Array([0xef, 0xbb, 0xbf, ...text(BOX_MODEL)]);
    expect(read(package3mf(withMark)).meshes.length).toBe(1);
  });

  test("a part that the reader does not need is not inflated and not checked", () => {
    const more = [
      { name: "Metadata/thumbnail.png", data: new Uint8Array(100), method: 8, central: { crc: 1 }, local: { crc: 1 } },
      { name: "3D/Textures/big.png", data: new Uint8Array(10), payload: Uint8Array.from([1, 2, 3]), method: 8 },
    ];
    expect(trianglesOf(read(packed({ more })).meshes)).toEqual(BOX);
  });
});

describe("the limits of a 3MF package", () => {
  const limits = { ...THREEMF_LIMITS, maxModelBytes: text(BOX_MODEL).length, maxSmallPartBytes: text(CONTENT_TYPES).length };

  test("a model part over its limit rejects with E_LIMIT before the reader inflates it", () => {
    expect(read(packed({ method: 8 }), 1000, limits).meshes.length).toBe(1);
    expect(fault(packed({ method: 8 }, BOX_MODEL + " "), 1000, limits)).toBe(`E_LIMIT: the entry "3D/3dmodel.model" of the ZIP archive expands to ${limits.maxModelBytes + 1} bytes; the limit is ${limits.maxModelBytes}`);
  });

  test("a small part over its limit rejects with E_LIMIT", () => {
    expect(read(packed({ rels: relationships() + " ".repeat(limits.maxSmallPartBytes - relationships().length) }), 1000, limits).meshes.length).toBe(1);
    expect(fault(packed({ rels: relationships() + " ".repeat(limits.maxSmallPartBytes - relationships().length + 1) }), 1000, limits)).toBe(`E_LIMIT: the entry "_rels/.rels" of the ZIP archive expands to ${limits.maxSmallPartBytes + 1} bytes; the limit is ${limits.maxSmallPartBytes}`);
    expect(fault(packed({ contentTypes: CONTENT_TYPES + " " }), 1000, limits)).toContain('E_LIMIT: the entry "[Content_Types].xml" of the ZIP archive expands to');
  });

  test("the limits of the ZIP reader and of the model reader come from the limits of the package", () => {
    expect(fault(packed(), 1000, { ...limits, maxEntries: 2 })).toBe("E_LIMIT: the ZIP archive has 3 entries; the limit is 2");
    expect(fault(packed(), 1000, { ...limits, maxNameBytes: 15 })).toContain("E_LIMIT: the name of the entry 1 of the ZIP archive has 19 bytes");
    expect(fault(packed(), 1000, { ...limits, maxTotalBytes: 100 })).toContain("E_LIMIT: the entries of the ZIP archive expand to more than 100 bytes");
    const two = modelOf(boxObject(1), ' <item objectid="1"/>\n <item objectid="1"/>\n');
    expect(fault(packed({}, two), 1000, { ...THREEMF_LIMITS, maxCopies: 1 })).toBe("E_LIMIT: the build of the 3mf model gives more than 1 copies of objects; the limit is 1");
    expect(fault(packed(), 11)).toContain("E_LIMIT: line 28: the 3mf model has more than 11 triangles");
  });

  test("a deflated model part that expands to more than its declared size rejects", () => {
    const big = text(BOX_MODEL + " ".repeat(5000000));
    const part = { central: { size: 1000 }, local: { size: 1000 } };
    expect(fault(package3mf(big, { method: 8, modelPart: part }))).toBe('E_INPUT: the deflated entry "3D/3dmodel.model" of the ZIP archive expands to more than its declared size of 1000 bytes');
  });

  test("a model part with a wrong CRC-32 rejects", () => {
    expect(fault(packed({ modelPart: { central: { crc: 7 }, local: { crc: 7 } } }))).toContain('E_INPUT: the data of the entry "3D/3dmodel.model" of the ZIP archive has the CRC-32');
  });
});

describe("the round trip through the 3MF writer of the engine", () => {
  const cube = (): CadMesh => {
    const positions = Float32Array.from(BOX.flat());
    return {
      name: 'two "colours" & <more>',
      positions,
      normals: undefined,
      indices: Uint32Array.from({ length: 36 }, (_, i) => i),
      faces: [
        { first: 0, last: 3, color: [1, 0, 0], name: "red side" },
        { first: 4, last: 11, color: [0, 128 / 255, 1] },
      ],
    };
  };

  test("the reader gives the triangles, the name and the colours that the writer wrote", () => {
    const { meshes, warnings } = read(write3mf([cube()]));
    expect(warnings).toEqual([]);
    expect(meshes.length).toBe(1);
    expect(meshes[0]!.name).toBe('two "colours" & <more>');
    expect(trianglesOf(meshes)).toEqual(BOX);
    // The writer joins the vertices of one position: 36 vertices become 8.
    expect(meshes[0]!.positions.length).toBe(24);
    expect(meshes[0]!.faces).toEqual([
      { first: 0, last: 3, color: [1, 0, 0], name: "red side" },
      { first: 4, last: 11, color: [0, 128 / 255, 1], name: "face 0,0.5019607843137255,1" },
    ]);
  });

  test("a second trip gives the same package", () => {
    const first = write3mf([cube(), { ...cube(), name: "second", faces: [{ first: 0, last: 11, color: null }] }]);
    const again = write3mf(read(first).meshes);
    expect(Buffer.from(write3mf(read(again).meshes)).equals(Buffer.from(again))).toBe(true);
    expect(read(again).meshes.map((m) => m.name)).toEqual(['two "colours" & <more>', "second"]);
  });
});
