// Compare the report of the pinned Asymptote reader to the source meshes before PRC serialization.
// This is a check of the corpus. Do not open arbitrary files with the external reader.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { loadConfig } from "../../dist/config.js";
import { readMeshes } from "../../dist/mesh/backend-glb.js";
import { triangleGroups, DEFAULT_COLOUR } from "../../dist/mesh/glb.js";
import { readCad } from "../../dist/mesh/read.js";
import { cases, input } from "./cases.mjs";

const [folder, reader] = process.argv.slice(2);
const settings = await loadConfig({ allowNetwork: "none" });

function field(lines, label) {
  const key = label + " ";
  const index = lines.findIndex(line => line.startsWith(key) && (label !== "Unit is" || line.endsWith(" mm")));
  assert.ok(index >= 0, "Missing PRCTools field " + label);
  return { value: lines[index].slice(key.length), index };
}

function list(lines, label) {
  const { value, index } = field(lines, label);
  const result = lines.slice(index + 1, index + 1 + Number(value)).map(Number);
  assert.equal(result.length, Number(value));
  assert.ok(result.every(Number.isFinite), label);
  return result;
}

function sections(lines, name) {
  const offsets = lines.flatMap((line, i) => line === "--" + name + "--" ? [i] : []);
  return offsets.map((start, i) => lines.slice(start, offsets[i + 1]));
}

// PRCTools prints six significant digits.
function compare(values, expected, what) {
  assert.equal(values.length, expected.length, what);
  for (let i = 0; i < values.length; i++) {
    const x = expected[i], y = values[i];
    assert.ok(Math.abs(x - y) <= Math.abs(x) * 0.0000051, what + " at " + i + ": " + y + " vs " + x);
  }
}

// Use child links from the independent reader to recover the ordered product tree.
function checkTree(lines, meshes, root) {
  const tree = lines.slice(lines.indexOf("--Tree--"), lines.indexOf("--Tessellation--"));
  const parts = sections(tree.slice(0, tree.indexOf("--Product Occurrence--")), "Part Definition");
  assert.equal(parts.length, meshes.length);
  for (const [i, part] of parts.entries()) {
    assert.equal(field(part, "Name").value, '"' + meshes[i].name + '"');
    assert.equal(Number(field(part, "index_tessellation").value), i);
  }
  const nodes = sections(tree, "Product Occurrence");
  assert.equal(Number(field(lines, "index_position + 1 =").value), nodes.length);
  assert.equal(Number(field(lines, "index_product_occurence").value), nodes.length);
  assert.equal(field(lines, "active?").value, "yes");
  assert.equal(field(sections(lines, "Model File")[0], "Unit is").value, "1 mm");
  const visited = new Set();
  function recover(index) {
    assert.ok(nodes[index] && !visited.has(index), "bad occurrence reference");
    visited.add(index);
    assert.equal(field(nodes[index], "Unit is").value, "1 mm");
    return {
      name: field(nodes[index], "Name").value.slice(1, -1),
      part: Number(field(nodes[index], "index_part").value),
      children: list(nodes[index], "number_of_son_product_occurences").map(recover),
    };
  }
  const leaf = part => ({ name: meshes[part].name, part, children: [] });
  const product = node => ({
    name: node.name, part: -1,
    children: [...node.children.map(product), ...node.meshes.map(leaf)],
  });
  const expected = root ? product(root) : meshes.length === 1 ? leaf(0)
    : { name: "model", part: -1, children: meshes.map((_, i) => leaf(i)) };
  assert.deepEqual(recover(nodes.length - 1), expected);
  assert.equal(visited.size, nodes.length);
  return nodes.length;
}

// The first box in colours.usda has six quads. Each quad gives two triangles.
const boxColours = [[1, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1], [1, 1, 0], [1, 0, 0.5]];

function checkTess(lines, mesh, styles, checkBox) {
  compare(list(lines, "number_of_coordinates"), mesh.positions, "positions");
  const normals = list(lines, "number_of_normal_coordinates");
  if (mesh.normals) compare(normals, mesh.normals, "normals");
  else {
    const expected = [];
    for (let t = 0; t < mesh.indices.length; t += 3) {
      const [a, b, c] = [...mesh.indices.slice(t, t + 3)].map(i => 3 * i);
      const delta = i => [0, 1, 2].map(axis => mesh.positions[i + axis] - mesh.positions[a + axis]);
      const [u, v, w] = delta(b), [x, y, z] = delta(c);
      const cross = [v*z - w*y, w*x - u*z, u*y - v*x];
      const length = Math.hypot(...cross) || 1;
      expected.push(...cross.map(n => Math.fround(n / length)));
    }
    compare(normals, expected, "calculated normals");
  }

  const groups = triangleGroups(mesh);
  const faces = sections(lines, "Tessellation Face");
  const indices = list(lines, "number_of_triangulated_indices");
  assert.equal(faces.length, groups.length);
  let at = 0;
  for (const [i, face] of faces.entries()) {
    const group = groups[i];
    assert.equal(field(face, "size_of_line_attributes").value, "1");
    assert.equal(field(face, "used_entities_flag").value, "2");
    assert.equal(field(face, "behaviour").value, "1");
    const style = Number(field(face, "index_of_line_style").value);
    compare(styles[style], group.colour ?? DEFAULT_COLOUR, "face colour");
    assert.equal(Number(field(face, "start_triangulated").value), at);
    assert.deepEqual(list(face, "size_of_sizes_triangulated"), [group.triangles.length]);
    for (const t of group.triangles) {
      if (checkBox) compare(styles[style], boxColours[Math.floor(t / 2)], "box face colour");
      for (const v of mesh.indices.subarray(t * 3, t * 3 + 3)) {
        assert.equal(indices[at++], 3 * (mesh.normals ? v : t));
        assert.equal(indices[at++], 3 * v);
      }
    }
  }
  assert.equal(indices.length, at);
  assert.equal(at, 2 * mesh.indices.length);
  if (checkBox) assert.equal(at / 6, 2 * boxColours.length);
  return at / 6;
}

for (const [id, path] of Object.entries(cases)) {
  const type = id === "binary-package" ? "usdz" : id;
  let root;
  const meshes = await readMeshes({ ...input(type, path), settings, format: "prc" }, {
    readCad: (kind, bytes, unit) => readCad(kind, bytes, unit, tree => { root = tree; }),
  });
  const file = join(folder, id + ".prc");
  const report = execFileSync(reader, [file], { encoding: "utf8", timeout: 30000, maxBuffer: 16 * 1024 * 1024 });
  const lines = report.split(/\r?\n/).map(line => line.trim());
  assert.ok(lines.includes("Authoring version 8137"));
  for (const name of ["Globals", "Tree", "Tessellation", "Geometry", "Extra Geometry", "Model File"]) {
    assert.equal(sections(lines, name).length, 1, name);
  }
  const bytes = readFileSync(file);
  const uuid = field(sections(lines, "Model File")[0], "UUID:").value.split(/\s+/).map(n => parseInt(n, 16));
  assert.deepEqual(uuid, [47, 51, 55, 59].map(offset => bytes.readUInt32LE(offset)));
  const occurrenceCount = checkTree(lines, meshes, root);
  const colours = lines.filter(line => line.startsWith("R: ")).map(line => line.split(/\s+/).filter((_, i) => i % 2).map(Number));
  const styles = sections(lines, "Category 1 Line Style").map(style => {
    assert.equal(field(style, "is_material").value, "no");
    return colours[Number(field(style, "color_index / material_index").value) / 3];
  });
  const tess = sections(lines, "3D Tessellation");
  assert.equal(tess.length, meshes.length);
  let count = 0;
  for (const [i, lines] of tess.entries()) count += checkTess(lines, meshes[i], styles, id === "usda" && i === 0);
  console.log("PRC", id, meshes.length, "parts", occurrenceCount, "occurrences", count, "triangles", colours.length, "RGB styles, 1 mm");
}
