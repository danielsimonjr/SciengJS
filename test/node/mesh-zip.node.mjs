// Runs under Node 22 against the BUILT package (dist/). It proves that the 3MF reader inflates with node:zlib in plain
// Node: a deflated package is read, and a deflated part cannot expand past its declared size.
import { test } from "node:test";
import assert from "node:assert/strict";
import { deflateRawSync, crc32 } from "node:zlib";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const dist = join(here, "..", "..", "dist");
const encoder = new TextEncoder();

const CONTENT_TYPES =
  '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
  '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
  '<Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>';
const RELS =
  '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
  '<Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>';
const MODEL =
  '<?xml version="1.0" encoding="UTF-8"?>\n<model unit="millimeter" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">\n<resources>\n<object id="1" type="model">\n<mesh>\n<vertices>\n' +
  '<vertex x="0" y="0" z="0"/>\n<vertex x="10" y="0" z="0"/>\n<vertex x="0" y="10" z="0"/>\n<vertex x="0" y="0" z="10"/>\n</vertices>\n<triangles>\n' +
  '<triangle v1="0" v2="2" v3="1"/>\n<triangle v1="0" v2="1" v3="3"/>\n<triangle v1="0" v2="3" v3="2"/>\n<triangle v1="1" v2="2" v3="3"/>\n</triangles>\n</mesh>\n</object>\n</resources>\n' +
  '<build>\n<item objectid="1"/>\n</build>\n</model>\n';

const u16 = (v) => [v & 0xff, (v >>> 8) & 0xff];
const u32 = (v) => [v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff];

/** A ZIP archive whose parts are deflated with node:zlib. A part can declare a size that is not its real size. */
function zip(parts) {
  const out = [];
  const central = [];
  for (const part of parts) {
    const name = encoder.encode(part.name);
    const data = encoder.encode(part.text);
    const packed = deflateRawSync(data);
    const numbers = [...u32(crc32(data)), ...u32(packed.length), ...u32(part.size ?? data.length)];
    const offset = out.length;
    out.push(...u32(0x04034b50), ...u16(20), ...u16(0), ...u16(8), ...u16(0), ...u16(0x21), ...numbers, ...u16(name.length), ...u16(0), ...name, ...packed);
    central.push(...u32(0x02014b50), ...u16(20), ...u16(20), ...u16(0), ...u16(8), ...u16(0), ...u16(0x21), ...numbers, ...u16(name.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(offset), ...name);
  }
  const start = out.length;
  out.push(...central, ...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(parts.length), ...u16(parts.length), ...u32(central.length), ...u32(start), ...u16(0));
  return Uint8Array.from(out);
}

const packageOf = (model) => zip([{ name: "[Content_Types].xml", text: CONTENT_TYPES }, { name: "_rels/.rels", text: RELS }, model]);

test("node reads a 3MF package with deflated parts through render()", async () => {
  const { render } = await import(pathToFileURL(join(dist, "index.js")).href);
  const result = await render({ type: "3mf", source: packageOf({ name: "3D/3dmodel.model", text: MODEL }), format: "stl" });
  assert.equal(result.backend, "mesh/3mf+stl");
  assert.equal(new DataView(result.bytes.buffer, result.bytes.byteOffset, result.bytes.byteLength).getUint32(80, true), 4);
  assert.deepEqual(result.warnings, []);
});

test("node rejects a deflated part that expands past its declared size, and a part with a wrong CRC-32", async () => {
  const { read3mf } = await import(pathToFileURL(join(dist, "mesh", "index.js")).href);
  const text = MODEL + " ".repeat(4000000);
  assert.throws(() => read3mf(packageOf({ name: "3D/3dmodel.model", text, size: 500 }), 100), (err) => err.code === "E_INPUT" && /expands to more than its declared size of 500 bytes/.test(err.message));
  const good = packageOf({ name: "3D/3dmodel.model", text: MODEL });
  assert.equal(read3mf(good, 100).meshes[0].indices.length, 12);
  const bad = Uint8Array.from(good);
  // The CRC-32 of the last central header is 16 bytes after its signature. The local header keeps the right value.
  let at = bad.length - 22;
  while (!(bad[at] === 0x50 && bad[at + 1] === 0x4b && bad[at + 2] === 0x01 && bad[at + 3] === 0x02)) at -= 1;
  bad[at + 16] ^= 0xff;
  assert.throws(() => read3mf(bad, 100), (err) => err.code === "E_INPUT" && /does not agree with the central directory/.test(err.message));
});

test("node reads an OBJ source through render()", async () => {
  const { render } = await import(pathToFileURL(join(dist, "index.js")).href);
  const result = await render({ type: "obj", source: "v 0 0 0\nv 1 0 0\nv 0 1 0\nv 0 0 1\nf 1 3 2\nf 1 2 4\nf 1 4 3\nf 2 3 4\n", format: "glb" });
  assert.equal(result.backend, "mesh/obj+glb");
  assert.equal(result.mime, "model/gltf-binary");
});
