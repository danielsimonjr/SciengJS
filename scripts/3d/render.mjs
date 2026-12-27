// Render the fixed integration examples through the public API. Keep the input measurements for independent checks.
import assert from "node:assert/strict";
import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { render } from "../../dist/index.js";
import { loadConfig } from "../../dist/config.js";
import { readMeshes } from "../../dist/mesh/backend-glb.js";
import { triangleGroups, DEFAULT_COLOUR } from "../../dist/mesh/glb.js";
import { cases, input } from "./cases.mjs";

const folder = process.argv[2];
const config = { allowNetwork: "none", timeoutMs: 120000 };
const settings = await loadConfig(config);
const save = (name, data) => writeFileSync(join(folder, name), data);
const rows = ["file,viewer,version,device,OS,geometry,scale,orientation,colours,lighting,views,notes,result"];
const review = (name, viewer) => rows.push([name, viewer, ...Array(10).fill(""), "pending"].join(","));
mkdirSync(join(folder, "usdz"), { recursive: true });

async function measure(request, path) {
  const meshes = await readMeshes({ ...request, format: "glb", settings });
  const min = [Infinity, Infinity, Infinity], max = min.map(() => -Infinity);
  const parts = meshes.map(mesh => {
    for (const [i, x] of mesh.positions.entries()) {
      min[i % 3] = Math.min(min[i % 3], x);
      max[i % 3] = Math.max(max[i % 3], x);
    }
    const groups = triangleGroups(mesh).map(g => ({ rgb: g.colour ?? DEFAULT_COLOUR, triangles: g.triangles }));
    return { name: mesh.name, vertices: mesh.positions.length / 3, triangles: mesh.indices.length / 3, groups };
  });
  const center = min.map((x, i) => (x + max[i]) / 2);
  const radius = Math.hypot(...max.map((x, i) => x - center[i])) || 1;
  return { path, min, max, center, radius, parts };
}

for (const [id, path] of Object.entries(cases)) {
  console.log("Rendering", path);
  const request = input(id === "binary-package" ? "usdz" : id, path);
  save(id + ".json", JSON.stringify(await measure(request, path), null, 2));
  for (const format of ["u3d", "prc"]) {
    const name = id + "." + format;
    save(name, (await render({ ...request, format }, config)).bytes);
    review(name, "");
    const options = { modelFormat: format };
    save(name + ".pdf", (await render({ ...request, format: "pdf3d", options }, config)).bytes);
    review(name + ".pdf", "Acrobat Reader");
  }
}

const manifest = {};
for (const type of ["cad", "step", "iges", "brep", "stl", "glb", "obj", "3mf", "usda", "usdc"]) {
  const ext = type === "cad" ? "json" : type;
  const paths = cases[type].startsWith("mesh/") ? [cases[type]] :
    readdirSync("test/corpus/" + type).filter(name => name.endsWith("." + ext)).sort().map(name => type + "/" + name);
  for (const path of paths) {
    const request = input(type, path);
    const expected = await measure(request, path);
    for (const axis of ["Z", "Y"]) {
      const name = "usdz/" + axis + "-" + path.replace("/", "-") + ".usdz";
      manifest[name] = { ...expected, axis };
      const options = axis === "Y" ? { upAxis: axis } : {};
      const result = await render({ ...request, format: "usdz", options }, config);
      save(name, result.bytes);
      if (path === cases.stl && axis === "Y") {
        for (const type of ["scng", "model"]) {
          const source = (await render({ ...request, format: type }, config)).bytes;
          const fromModel = await render({ type, source, format: "usdz", options }, config);
          assert.deepEqual(Buffer.from(fromModel.bytes), Buffer.from(result.bytes), type + " changed the Y-up package");
        }
      }
      review(name, "AR Quick Look");
      review(name, "Preview");
    }
  }
}
assert.equal(Object.keys(manifest).length, 54);
save("usdz/manifest.json", JSON.stringify(manifest, null, 2));
save("review.csv", rows.join("\n") + "\n");
console.log("Rendered", Object.keys(cases).length, "model sets and", Object.keys(manifest).length, "USDZ files");
