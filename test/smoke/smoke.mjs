// Smoke test of the BUILT package. It packs the repository, installs the tarball in a fresh folder,
// and imports the package from there. It runs under Node only, so it uses only Node APIs.
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const repo = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const npm = process.platform === "win32" ? "npm.cmd" : "npm";
// The smoke test checks the package with no browser stage, so a browser path of the caller does not reach the checks.
const env = { ...process.env };
delete env.SCIENG_BROWSER;
// The checks run in a temporary folder, so a relative bundle folder of the caller must be absolute for them.
if (env.SCIENG_TEX_BUNDLE_DIR) env.SCIENG_TEX_BUNDLE_DIR = resolve(env.SCIENG_TEX_BUNDLE_DIR);

const work = mkdtempSync(join(tmpdir(), "sciengjs-smoke-"));

// On Windows npm is a .cmd file. Node starts .cmd files only through a shell. The shell gets one quoted command string.
function run(cmd, args, cwd, shell = false) {
  let r;
  if (shell) {
    const line = [cmd, ...args.map(shellArg)].join(" ");
    r = spawnSync(line, { cwd, encoding: "utf8", shell: true, env });
  } else {
    r = spawnSync(cmd, args, { cwd, encoding: "utf8", env });
  }
  if (r.status !== 0) {
    throw new Error(`${cmd} ${args.join(" ")} failed with ${r.status}\n${r.stdout}\n${r.stderr}`);
  }
  return r.stdout;
}

function shellArg(arg) {
  if (/["%\r\n]/.test(arg)) {
    throw new Error("an argument cannot go through the shell: " + arg);
  }
  return '"' + arg + '"';
}

try {
  const packDir = join(work, "pack");
  mkdirSync(packDir);
  run(npm, ["pack", "--pack-destination", packDir, "--silent"], repo, process.platform === "win32");
  const tarball = readdirSync(packDir).find((f) => f.endsWith(".tgz"));
  if (!tarball) throw new Error("npm pack wrote no tarball");

  const app = join(work, "app");
  mkdirSync(app);
  writeFileSync(join(app, "package.json"), JSON.stringify({ name: "smoke-app", private: true, type: "module" }));
  run(npm, ["install", "--no-audit", "--no-fund", join(packDir, tarball)], app, process.platform === "win32");

  // The tarball must ship the resvg WASM file that the raster stage reads from the assets folder.
  const installedAssets = join(app, "node_modules", "@danielsimonjr", "sciengjs", "assets");
  const shippedWasm = join(installedAssets, "index_bg.wasm");
  if (!existsSync(shippedWasm)) throw new Error("the installed package has no assets/index_bg.wasm");
  const lockedWasm = createRequire(join(repo, "package.json")).resolve("@resvg/resvg-wasm/index_bg.wasm");
  if (!readFileSync(shippedWasm).equals(readFileSync(lockedWasm))) {
    throw new Error("the shipped assets/index_bg.wasm differs from the locked @resvg/resvg-wasm file");
  }
  const shippedMermaid = join(installedAssets, "mermaid.min.js");
  if (!existsSync(shippedMermaid)) throw new Error("the installed package has no assets/mermaid.min.js");
  const lockedMermaid = createRequire(join(repo, "package.json")).resolve("mermaid/dist/mermaid.min.js");
  if (!readFileSync(shippedMermaid).equals(readFileSync(lockedMermaid))) {
    throw new Error("the shipped assets/mermaid.min.js differs from the locked mermaid dist file");
  }
  // The tarball must ship the six pinned Three.js files that the viewer page and the png render need.
  const threeFiles = {
    "three.module.js": "build/three.module.js",
    "three.core.js": "build/three.core.js",
    "three.OrbitControls.js": "examples/jsm/controls/OrbitControls.js",
    "three.GLTFLoader.js": "examples/jsm/loaders/GLTFLoader.js",
    "three.BufferGeometryUtils.js": "examples/jsm/utils/BufferGeometryUtils.js",
    "three.SkeletonUtils.js": "examples/jsm/utils/SkeletonUtils.js",
  };
  for (const [shipped, inPackage] of Object.entries(threeFiles)) {
    const shippedFile = join(installedAssets, shipped);
    if (!existsSync(shippedFile)) throw new Error("the installed package has no assets/" + shipped);
    if (!readFileSync(shippedFile).equals(readFileSync(join(repo, "node_modules", "three", inPackage)))) {
      throw new Error("the shipped assets/" + shipped + " differs from the locked three file");
    }
  }
  // A folder with the bundled font and no WASM file: a render through the folder must reject with E_STAGE_MISSING.
  const noWasmFolder = join(app, "no-wasm-assets");
  mkdirSync(join(noWasmFolder, "fonts"), { recursive: true });
  copyFileSync(join(installedAssets, "fonts", "LiberationSerif-Regular.ttf"), join(noWasmFolder, "fonts", "LiberationSerif-Regular.ttf"));
  const noWasmUrl = pathToFileURL(noWasmFolder).href + "/";

  // The mesh check reads a BREP sample of the corpus. The tarball does not hold the corpus, so the sample goes into the app folder.
  copyFileSync(join(repo, "test", "corpus", "cmmndi", "layout.cmmn"), join(app, "layout.cmmn"));
  copyFileSync(join(repo, "test", "corpus", "ply", "points.ply"), join(app, "points.ply"));
  copyFileSync(join(repo, "test", "corpus", "dxf-binary", "r12.dxf"), join(app, "r12.dxf"));
  copyFileSync(join(repo, "test", "corpus", "dicom", "grey.dcm"), join(app, "grey.dcm"));
  copyFileSync(join(repo, "test", "corpus", "hdf5", "example.nc"), join(app, "example.nc"));
  copyFileSync(join(repo, "test", "corpus", "fits", "rice.fits"), join(app, "rice.fits"));
  copyFileSync(join(repo, "test", "corpus", "usdc", "box-quads.usdc"), join(app, "box-quads.usdc"));
  copyFileSync(join(repo, "test", "corpus", "mesh", "cylinder1.brep"), join(app, "cylinder1.brep"));
  writeFileSync(
    join(app, "check.mjs"),
    `import { readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { MODEL_BASIC_FORMATS, modelBasicRoutes, capabilities, check, render, renderAll, packSourceFile, unpackSourceFile, RenderError, STRUCTURE_SCHEMAS, toSarif } from "@danielsimonjr/sciengjs";
import graphSchema from "@danielsimonjr/sciengjs/schemas/graph.schema.json" with { type: "json" };
import plySchema from "@danielsimonjr/sciengjs/schemas/ply.schema.json" with { type: "json" };
import { convertModelFile, modelFileName, readModelFile } from "@danielsimonjr/sciengjs/model";
const modelSource = JSON.stringify({ scieng: { version: "0.1", minVersion: "0.1" }, root: { type: "core:comment", props: { text: "sample" } } });
const modelName = modelFileName("smoke.scng.json");
const modelFile = convertModelFile("smoke.scng.json", modelSource);
if (modelName !== "smoke.scng" || readModelFile(modelName, modelFile.bytes).model.root.props.text !== "sample") {
  throw new Error("model file conversion failed");
}
import { readMdz, writeMdz } from "@danielsimonjr/sciengjs/mdz";
import mdzSchema from "@danielsimonjr/sciengjs/schemas/mdz.schema.json" with { type: "json" };
if (mdzSchema.$id !== STRUCTURE_SCHEMAS.mdz.$id) throw new Error("MDZ schemas differ");
const mdzText = "# Sensor report";
const mdzOutput = await render({ type: "markdown", source: mdzText, format: "mdz", options: { title: "Report" } });
if (readMdz(mdzOutput.bytes).markdown !== mdzText) throw new Error("MDZ writer changed the Markdown");
const mdzPage = await render({ type: "mdz", source: writeMdz(mdzText), format: "html" });
if (!new TextDecoder().decode(mdzPage.bytes).includes("Sensor report")) throw new Error("missing MDZ heading");
import { parseLean } from "@danielsimonjr/sciengjs/lean";
import { parseYaml } from "@danielsimonjr/sciengjs/yaml";
import leanSchema from "@danielsimonjr/sciengjs/schemas/lean.schema.json" with { type: "json" };
import yamlSchema from "@danielsimonjr/sciengjs/schemas/yaml.schema.json" with { type: "json" };
if (leanSchema.$id !== STRUCTURE_SCHEMAS.lean.$id || yamlSchema.$id !== STRUCTURE_SCHEMAS.yaml.$id) throw new Error("outline schemas differ");
const yamlText = "items: [1, true, null]";
const leanText = new TextDecoder().decode((await render({ type: "yaml", source: yamlText, format: "lean" })).bytes);
if (parseLean(leanText).declarations[0].name !== "sciengData") throw new Error("expected a Lean data definition");
const yamlAgain = await render({ type: "lean", source: leanText, format: "yaml" });
if (JSON.stringify(parseYaml(new TextDecoder().decode(yamlAgain.bytes))) !== JSON.stringify(parseYaml(yamlText))) throw new Error("YAML data changed");
for (const [type, source] of [["lean", leanText], ["yaml", yamlText]]) {
  const result = await render({ type, source, format: "scng" });
  const document = readModelFile("source.scng", result.bytes).model.root;
  if (document.children[0].props.text !== source || JSON.parse(document.children[1].props.text).schema !== type) throw new Error("bad model export for " + type);
}
const savedGraph = await render({ type: "dot", source: "digraph { a -> b }", format: "scng" });
const editableGraph = await render({ type: "scng", source: savedGraph.bytes, format: "model" });
const recoveredGraph = unpackSourceFile("diagram.scng.json", editableGraph.bytes);
if (recoveredGraph.type !== "dot" || recoveredGraph.source !== "digraph { a -> b }") throw new Error("stored DOT changed");
const savedImage = await render({ type: "model", source: editableGraph.bytes, format: "png" });
const archiveImage = packSourceFile("png", savedImage.bytes);
const recoveredImage = unpackSourceFile("diagram.scng", archiveImage.bytes);
if (savedImage.mime !== "image/png" || !Buffer.from(savedImage.bytes).equals(recoveredImage.source)) throw new Error("PNG recovery failed");
if (modelBasicRoutes().length !== 66 * MODEL_BASIC_FORMATS.length) throw new Error("incomplete basic model outputs");
const page = await render({ type: "model", source: editableGraph.bytes, format: "html" });
if (!new TextDecoder().decode(page.bytes).includes("<svg")) throw new Error("missing graph on HTML page");
const record = JSON.parse(new TextDecoder().decode((await render({ type: "scng", source: archiveImage.bytes, format: "json" })).bytes));
if (record.schema !== "source-file" || !Buffer.from(record.data, record.encoding).equals(savedImage.bytes)) throw new Error("incomplete PNG source record");
import * as graph from "@danielsimonjr/sciengjs/graph";
import * as raster from "@danielsimonjr/sciengjs/raster";
import * as mermaid from "@danielsimonjr/sciengjs/mermaid";
if (typeof graph.dotToSvg !== "function" || typeof raster.svgToPng !== "function") throw new Error("a stage subpath did not load");
if (typeof mermaid.renderMermaidSvg !== "function" || typeof mermaid.layoutSequence !== "function") throw new Error("the mermaid subpath did not load");
const browser = await import("@danielsimonjr/sciengjs/browser");
if (typeof browser.CdpConnection !== "function" || typeof browser.renderHtmlPage !== "function") throw new Error("the browser subpath did not load");
const plot = await import("@danielsimonjr/sciengjs/plot");
if (typeof plot.bode !== "function" || typeof plot.rootLocus !== "function") throw new Error("the plot subpath did not load");
const mesh = await import("@danielsimonjr/sciengjs/mesh");
if (typeof mesh.readCad !== "function" || typeof mesh.writeGlb !== "function") throw new Error("the mesh subpath did not load");
for (const type of ["netcdf4", "hdf5"]) {
  const header = await render({ type, source: readFileSync("example.nc"), format: "json" });
  const first = JSON.parse(new TextDecoder().decode(header.bytes)).variables[0];
  if (first.name !== "temperature" || first.dimensions.join(",") !== "row,column") throw new Error(type + " lost dimension names");
}
const brep = new Uint8Array(readFileSync(new URL("./cylinder1.brep", import.meta.url)));
const glb = await render({ type: "brep", source: brep, format: "glb" }, {});
const glbView = new DataView(glb.bytes.buffer, glb.bytes.byteOffset, glb.bytes.byteLength);
if (glb.mime !== "model/gltf-binary" || glbView.getUint32(0, true) !== 0x46546c67 || glbView.getUint32(8, true) !== glb.bytes.byteLength) throw new Error("brep to glb returned no glTF binary");
const viewer = await render({ type: "brep", source: brep, format: "html" }, {});
const viewerText = new TextDecoder().decode(viewer.bytes);
if (!viewerText.includes('<script type="importmap">') || !viewerText.includes("https://cdn.jsdelivr.net/npm/three@") || !viewerText.includes("GLB_BASE64")) throw new Error("brep to html returned no viewer page");
const cadSource = JSON.stringify({ version: 1, model: { type: "difference", children: [{ type: "cube", size: 2, center: true }, { type: "sphere", radius: 1.2 }] } });
const stl = await render({ type: "cad", source: cadSource, format: "stl" }, {});
const stlFacets = new DataView(stl.bytes.buffer, stl.bytes.byteOffset, stl.bytes.byteLength).getUint32(80, true);
if (stlFacets === 0 || stl.bytes.byteLength !== 84 + 50 * stlFacets) throw new Error("cad to stl returned no binary STL");
const cadGlb = await render({ type: "cad", source: cadSource, format: "glb" }, {});
if (cadGlb.mime !== "model/gltf-binary") throw new Error("cad to glb returned no glTF binary");
if (typeof mesh.readStl !== "function" || typeof mesh.readGlb !== "function") throw new Error("the mesh subpath has no reader of a mesh file");
const stlGlb = await render({ type: "stl", source: stl.bytes, format: "glb" }, {});
if (stlGlb.mime !== "model/gltf-binary" || stlGlb.backend !== "mesh/stl+glb") throw new Error("stl to glb returned no glTF binary");
const glbStl = await render({ type: "glb", source: cadGlb.bytes, format: "stl" }, {});
if (new DataView(glbStl.bytes.buffer, glbStl.bytes.byteOffset, glbStl.bytes.byteLength).getUint32(80, true) !== stlFacets) throw new Error("glb to stl did not keep the facets of the model");
let stlText = "none";
try {
  await render({ type: "stl", source: "solid a", format: "glb" }, {});
} catch (err) {
  if (!(err instanceof RenderError)) throw err;
  stlText = err.code;
}
if (stlText !== "E_INPUT") throw new Error("a text source of an stl render must reject with E_INPUT, got " + stlText);
if (typeof mesh.molecule?.readXyz !== "function" || typeof mesh.molecule?.findBonds !== "function") throw new Error("the mesh subpath has no molecule readers");
const waterXyz = "3\\nwater\\nO 0 0 0.1173\\nH 0 0.7572 -0.4692\\nH 0 -0.7572 -0.4692\\n";
const xyzGlb = await render({ type: "xyz", source: waterXyz, format: "glb", options: { style: "ball-stick" } }, {});
if (xyzGlb.mime !== "model/gltf-binary" || xyzGlb.backend !== "mesh/molecule+glb" || mesh.readGlb(xyzGlb.bytes, 2000)[0].name !== "water") throw new Error("xyz to glb returned no molecule");
if (mesh.molecule.findBonds(mesh.molecule.readXyz(waterXyz).atoms).bonds.length !== 2) throw new Error("the bond search of water did not find 2 bonds");
const pdbSource = "HETATM    1  O   HOH A   1       0.000   0.000   0.117\\nHETATM    2  H1  HOH A   1       0.000   0.757  -0.469\\nCONECT    1    2\\nEND\\n";
const pdbGlb = await render({ type: "pdb", source: pdbSource, format: "glb", options: { water: true } }, {});
if (pdbGlb.backend !== "mesh/molecule+glb" || mesh.molecule.readPdb(pdbSource).explicitBonds.length !== 1) throw new Error("pdb to glb returned no molecule");
const cifSource = "data_salt\\n_cell_length_a 5.64\\n_cell_length_b 5.64\\n_cell_length_c 5.64\\nloop_\\n_atom_site_label\\n_atom_site_fract_x\\n_atom_site_fract_y\\n_atom_site_fract_z\\nNa1 0 0 0\\nCl1 0.5 0 0\\n";
const cifGlb = await render({ type: "cif", source: cifSource, format: "glb" }, {});
if (cifGlb.backend !== "mesh/molecule+glb" || mesh.readGlb(cifGlb.bytes, 5000)[0].faces.length !== 3 || mesh.molecule.readCif(cifSource).atoms[1].x !== 2.82) throw new Error("cif to glb returned no crystal");
const cifJson = JSON.parse(new TextDecoder().decode((await render({ type: "cif", source: cifSource, format: "json" }, {})).bytes));
if (cifJson.schema !== "molecule" || cifJson.counts.atoms !== 2 || cifJson.bonds.length !== 1 || cifJson.cell.a !== 5.64 || STRUCTURE_SCHEMAS.molecule.properties.schema.const !== "molecule") throw new Error("cif to json returned " + JSON.stringify(cifJson));
const xyzCheck = await check({ type: "xyz", source: "2\\nc\\nH 0 0 0\\nH 0 x 0\\n" }, {});
if (xyzCheck.diagnostics.length !== 1 || xyzCheck.diagnostics[0].code !== "E_INPUT" || xyzCheck.diagnostics[0].line !== 4) throw new Error("check of xyz returned " + JSON.stringify(xyzCheck));
const ply = await render({ type: "ply", source: readFileSync("points.ply"), format: "json" }, {});
if (JSON.parse(new TextDecoder().decode(ply.bytes)).elements.vertex !== 4) throw new Error("wrong PLY vertex count");
if (plySchema.properties.triangles.minimum !== 0 || JSON.stringify(plySchema) !== JSON.stringify(STRUCTURE_SCHEMAS.ply)) throw new Error("wrong PLY schema");
const cad3mf = await render({ type: "cad", source: cadSource, format: "3mf" }, {});
const cad3mfModel = new TextDecoder().decode(cad3mf.bytes);
if (typeof mesh.readObj !== "function" || typeof mesh.read3mf !== "function") throw new Error("the mesh subpath has no reader of an obj or a 3mf file");
const mfStl = await render({ type: "3mf", source: cad3mf.bytes, format: "stl" }, {});
if (mfStl.backend !== "mesh/3mf+stl" || new DataView(mfStl.bytes.buffer, mfStl.bytes.byteOffset, mfStl.bytes.byteLength).getUint32(80, true) !== stlFacets) throw new Error("3mf to stl did not keep the facets of the model");
const objGlb = await render({ type: "obj", source: ["v 0 0 0", "v 1 0 0", "v 0 1 0", "v 0 0 1", "f 1 3 2", "f 1 2 4", "f 1 4 3", "f 2 3 4 1"].join(String.fromCharCode(10)), format: "glb" }, {});
if (objGlb.mime !== "model/gltf-binary" || objGlb.backend !== "mesh/obj+glb" || objGlb.warnings.length !== 1) throw new Error("obj to glb returned no glTF binary with the warning of a face of four corners");
let mfText = "none";
try {
  await render({ type: "3mf", source: "PK", format: "glb" }, {});
} catch (err) {
  if (!(err instanceof RenderError)) throw err;
  mfText = err.code;
}
if (mfText !== "E_INPUT") throw new Error("a text source of a 3mf render must reject with E_INPUT, got " + mfText);
const cadUsda = await render({ type: "cad", source: cadSource, format: "usda" }, {});
const cadUsdaText = new TextDecoder().decode(cadUsda.bytes);
if (cadUsda.mime !== "model/vnd.usda" || !cadUsdaText.startsWith("#usda 1.0\\n") || !cadUsdaText.includes("metersPerUnit = 0.001") || !cadUsdaText.includes('upAxis = "Z"')) throw new Error("cad to usda returned no USD text file");
const cadU3d = await render({ type: "cad", source: cadSource, format: "u3d" }, {});
if (cadU3d.mime !== "model/u3d" || new DataView(cadU3d.bytes.buffer, cadU3d.bytes.byteOffset).getUint32(0, true) !== 0x443355) throw new Error("bad U3D header");
const crateStl = await render({ type: "usdc", source: readFileSync("box-quads.usdc"), format: "stl" });
if (crateStl.bytes.length !== 84 + 50 * 12) throw new Error("wrong number of triangles from the crate");
const cadPrc = await render({ type: "cad", source: cadSource, format: "prc" }, {});
if (cadPrc.mime !== "model/prc" || new TextDecoder().decode(cadPrc.bytes.subarray(0, 3)) !== "PRC" || new DataView(cadPrc.bytes.buffer, cadPrc.bytes.byteOffset).getUint32(99, true) !== cadPrc.bytes.length) throw new Error("cad to prc returned no PRC file");
const cadUsdz = await render({ type: "cad", source: cadSource, format: "usdz" }, {});
const usdzStart = new DataView(cadUsdz.bytes.buffer, cadUsdz.bytes.byteOffset, cadUsdz.bytes.byteLength);
const usdzData = 30 + usdzStart.getUint16(26, true) + usdzStart.getUint16(28, true);
if (cadUsdz.mime !== "model/vnd.usdz+zip" || usdzStart.getUint32(0, true) !== 0x04034b50 || usdzStart.getUint16(8, true) !== 0 || usdzData % 64 !== 0) throw new Error("cad to usdz returned no USD package with stored data at a multiple of 64 bytes");
if (new TextDecoder().decode(cadUsdz.bytes.subarray(usdzData, usdzData + cadUsda.bytes.length)) !== cadUsdaText) throw new Error("the usdz package does not hold the usda text");
if (typeof mesh.readUsda !== "function") throw new Error("the mesh subpath has no reader of a USD text file");
const usdaStl = await render({ type: "usda", source: cadUsdaText, format: "stl" }, {});
if (usdaStl.backend !== "mesh/usda+stl" || new DataView(usdaStl.bytes.buffer, usdaStl.bytes.byteOffset, usdaStl.bytes.byteLength).getUint32(80, true) !== stlFacets) throw new Error("usda to stl did not keep the facets of the model");
let usdaArc = "none";
try {
  await render({ type: "usda", source: '#usda 1.0\\ndef "a" (\\n    references = @./other.usda@\\n)\\n{\\n}\\n', format: "glb" }, {});
} catch (err) {
  if (!(err instanceof RenderError)) throw err;
  usdaArc = err.code + " " + err.line + " " + err.column;
}
if (usdaArc !== "E_UNSUPPORTED 3 5") throw new Error("a usda source with a reference must reject with E_UNSUPPORTED at line 3, column 5, got " + usdaArc);
const usdaCheck = await check({ type: "usda", source: cadUsdaText });
if (usdaCheck.diagnostics.length !== 0) throw new Error("the check of a usda output of the engine must give no diagnostic");
if (typeof mesh.readUsdz !== "function") throw new Error("the mesh subpath has no reader of a USD package");
const usdzStl = await render({ type: "usdz", source: cadUsdz.bytes, format: "stl" }, {});
if (usdzStl.backend !== "mesh/usdz+stl" || new DataView(usdzStl.bytes.buffer, usdzStl.bytes.byteOffset, usdzStl.bytes.byteLength).getUint32(80, true) !== stlFacets) throw new Error("usdz to stl did not keep the facets of the model");
const usdzUsda = await render({ type: "usdz", source: cadUsdz.bytes, format: "usda" }, {});
if (usdzUsda.mime !== "model/vnd.usda" || !new TextDecoder().decode(usdzUsda.bytes).startsWith("#usda 1.0\\n")) throw new Error("usdz to usda returned no USD text file");
let usdzText = "none";
try {
  await render({ type: "usdz", source: cadUsdaText, format: "glb" }, {});
} catch (err) {
  if (!(err instanceof RenderError)) throw err;
  usdzText = err.code;
}
if (usdzText !== "E_INPUT") throw new Error("a text source of a usdz render must reject with E_INPUT, got " + usdzText);
const usdzCheck = await check({ type: "usdz", source: cadUsdz.bytes });
if (usdzCheck.diagnostics.length !== 0) throw new Error("the check of a usdz output of the engine must give no diagnostic");
const cadDxf = await render({ type: "cad", source: cadSource, format: "dxf" }, {});
if (cadDxf.mime !== "image/vnd.dxf" || !new TextDecoder().decode(cadDxf.bytes).includes("POLYLINE")) throw new Error("cad to dxf returned no DXF drawing");
const cadSvg = await render({ type: "cad", source: cadSource, format: "svg", options: { title: "smoke" } }, {});
const cadSvgText = new TextDecoder().decode(cadSvg.bytes);
if (cadSvg.mime !== "image/svg+xml" || !cadSvgText.startsWith("<svg") || !cadSvgText.includes(">smoke<")) throw new Error("cad to svg returned no SVG drawing");
const brepSvg = await render({ type: "brep", source: brep, format: "svg" }, {});
if (brepSvg.mime !== "image/svg+xml" || !new TextDecoder().decode(brepSvg.bytes).includes('<g id="view-front"')) throw new Error("brep to svg returned no SVG drawing");
const brepDxf = await render({ type: "brep", source: brep, format: "dxf" }, {});
if (brepDxf.mime !== "image/vnd.dxf" || !new TextDecoder().decode(brepDxf.bytes).includes("POLYLINE")) throw new Error("brep to dxf returned no DXF drawing");
const cadDfm = await render({ type: "cad", source: cadSource, format: "md" }, {});
if (!new TextDecoder().decode(cadDfm.bytes).startsWith("# Design for manufacture")) throw new Error("cad to md returned no report of the design for manufacture");
if (cad3mf.mime !== "model/3mf" || cad3mf.bytes[0] !== 0x50 || cad3mf.bytes[1] !== 0x4b || !cad3mfModel.includes('unit="millimeter"')) throw new Error("cad to 3mf returned no 3MF package");
const html = await import("@danielsimonjr/sciengjs/html");
if (typeof html.htmlToMarkdown !== "function" || html.htmlToMarkdown("<h1>T</h1>").trim() !== "# T") throw new Error("the html subpath did not load");
const md = await render({ type: "html", source: "<p>a <b>b</b></p>", format: "md" }, {});
if (new TextDecoder().decode(md.bytes).trim() !== "a **b**") throw new Error("html to md returned the wrong markdown");
const sysml = await import("@danielsimonjr/sciengjs/sysml");
if (typeof sysml.parseSysml !== "function" || typeof sysml.sysmlToDot !== "function") throw new Error("the sysml subpath did not load");
const sysmlSvg = await render({ type: "sysml", source: "part def A { part b : B; } part def B;", format: "svg" }, {});
if (!new TextDecoder().decode(sysmlSvg.bytes).includes("<svg")) throw new Error("sysml to svg returned no svg");
const chem = await import("@danielsimonjr/sciengjs/chem");
if (typeof chem.chemToSvg !== "function" || typeof chem.checkSmiles !== "function") throw new Error("the chem subpath did not load");
const smilesSvg = await render({ type: "smiles", source: "Cn1cnc2c1c(=O)n(C)c(=O)n2C", format: "svg" }, {});
if (new TextDecoder().decode(smilesSvg.bytes).split(">N</text>").length !== 5) throw new Error("smiles to svg returned no drawing of caffeine");
const molSource = "ethanol\\n\\n\\n  3  2  0  0  0  0  0  0  0  0999 V2000\\n    0.0000    0.0000    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0\\n    1.2990    0.7500    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0\\n    2.5981    0.0000    0.0000 O   0  0  0  0  0  0  0  0  0  0  0  0\\n  1  2  1  0  0  0  0\\n  2  3  1  0  0  0  0\\nM  END\\n";
const molPng = await render({ type: "mol", source: molSource, format: "png" }, {});
if (molPng.bytes[1] !== 0x50 || molPng.bytes[2] !== 0x4e) throw new Error("mol to png returned no png");
const limited = await check({ type: "dot", source: "digraph {}" }, { maxSourceBytes: 3 });
if (limited.diagnostics[0]?.code !== "E_LIMIT" || limited.diagnostics[0].limit !== "maxSourceBytes") {
  throw new Error("check did not report the source byte limit");
}
let smilesCode = "none";
try {
  await render({ type: "smiles", source: "C".repeat(501), format: "svg" }, {});
} catch (err) {
  if (!(err instanceof RenderError)) throw err;
  smilesCode = err.code;
  if (!err.limit) throw new Error("SMILES did not report the limit id");
}
if (smilesCode !== "E_LIMIT") throw new Error("a SMILES text over the atom limit must reject with E_LIMIT, got " + smilesCode);
if (typeof chem.readSdf !== "function" || typeof chem.sdfToSvg !== "function") throw new Error("the chem subpath did not export the SD file reader");
const sdfSource = (molSource + ">  <NAME>\\nethanol\\n\\n$$$$\\n").repeat(3);
const sdfGrid = new TextDecoder().decode((await render({ type: "sdf", source: sdfSource, format: "svg", options: { columns: 2, label: "NAME" } }, {})).bytes);
if (sdfGrid.split('<svg id="chem-').length !== 4 || sdfGrid.split(">ethanol</text>").length !== 4) throw new Error("sdf to svg returned no grid of three structures");
const sdfOne = await render({ type: "sdf", source: sdfSource, format: "svg", options: { record: 3 } }, {});
const molSvg = await render({ type: "mol", source: molSource, format: "svg" }, {});
if (new TextDecoder().decode(sdfOne.bytes) !== new TextDecoder().decode(molSvg.bytes)) throw new Error("record 3 of the sdf source did not give the drawing of its Molfile");
const sdfRecords = JSON.parse(new TextDecoder().decode((await render({ type: "sdf", source: sdfSource, format: "json" }, {})).bytes));
if (sdfRecords.schema !== "records" || sdfRecords.records.length !== 3 || sdfRecords.records[2].fields[0].value !== "ethanol") throw new Error("sdf to json returned " + JSON.stringify(sdfRecords));
const sdfChecked = await check({ type: "sdf", source: sdfSource.replace("V2000", "V3000") }, {});
if (sdfChecked.diagnostics.length !== 1 || sdfChecked.diagnostics[0].line !== 4) throw new Error("check of sdf returned " + JSON.stringify(sdfChecked));
const bpmn = await import("@danielsimonjr/sciengjs/bpmn");
if (typeof bpmn.readBpmn !== "function" || typeof bpmn.readXml !== "function") throw new Error("the bpmn subpath did not load");
const bpmnSource = '<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL"><process><task id="a" name="Check"/><endEvent id="e"/><sequenceFlow sourceRef="a" targetRef="e"/></process></definitions>';
const bpmnSvg = await render({ type: "bpmn", source: bpmnSource, format: "svg" }, {});
if (!new TextDecoder().decode(bpmnSvg.bytes).includes(">Check</text>")) throw new Error("bpmn to svg returned no task name");
let bpmnCode = "none";
try {
  await render({ type: "bpmn", source: '<!DOCTYPE definitions [<!ENTITY x "y">]>' + bpmnSource, format: "svg" }, {});
} catch (err) {
  if (!(err instanceof RenderError)) throw err;
  bpmnCode = err.code + " line " + err.line;
}
if (bpmnCode !== "E_INPUT line 1") throw new Error("a bpmn source with a DOCTYPE must reject with E_INPUT on line 1, got " + bpmnCode);
const bpmnPlaced = bpmnSource
  .replace("<definitions ", '<definitions xmlns:d="http://www.omg.org/spec/BPMN/20100524/DI" xmlns:c="http://www.omg.org/spec/DD/20100524/DC" xmlns:w="http://www.omg.org/spec/DD/20100524/DI" ')
  .replace("<process>", '<collaboration><participant id="pool" name="Desk" processRef="p"/></collaboration><process id="p">')
  .replace("<sequenceFlow ", '<sequenceFlow id="f" ')
  .replace(
    "</definitions>",
    '<d:BPMNDiagram><d:BPMNPlane><d:BPMNShape bpmnElement="pool"><c:Bounds x="0" y="0" width="400" height="120"/></d:BPMNShape>' +
      '<d:BPMNShape bpmnElement="a"><c:Bounds x="60" y="20" width="100" height="80"/></d:BPMNShape><d:BPMNShape bpmnElement="e"><c:Bounds x="300" y="42" width="36" height="36"/></d:BPMNShape>' +
      '<d:BPMNEdge bpmnElement="f"><w:waypoint x="160" y="60"/><w:waypoint x="300" y="60"/></d:BPMNEdge></d:BPMNPlane></d:BPMNDiagram></definitions>',
  );
const bpmnPlacedSvg = new TextDecoder().decode((await render({ type: "bpmn", source: bpmnPlaced, format: "svg" }, {})).bytes);
if (!bpmnPlacedSvg.includes('<rect x="60" y="20" width="100" height="80"') || !bpmnPlacedSvg.includes(">Desk</text>")) {
  throw new Error("bpmn with complete positions did not draw the task at its position in a pool");
}
const scxml = await import("@danielsimonjr/sciengjs/scxml");
if (typeof scxml.readScxml !== "function" || typeof scxml.renderScxmlSvg !== "function") throw new Error("the scxml subpath did not load");
const scxmlSource = '<scxml xmlns="http://www.w3.org/2005/07/scxml" initial="off">\\n<state id="off"><transition event="switch" cond="power" target="on"/></state>\\n<state id="on"><state id="dim"/></state></scxml>';
const scxmlSvg = await render({ type: "scxml", source: scxmlSource, format: "svg" }, {});
if (!new TextDecoder().decode(scxmlSvg.bytes).includes(">switch [power]</text>")) throw new Error("scxml to svg returned no transition label");
const scxmlPng = await render({ type: "scxml", source: scxmlSource, format: "png" }, {});
if (scxmlPng.bytes[1] !== 0x50 || scxmlPng.bytes[2] !== 0x4e) throw new Error("scxml to png returned no png");
const scxmlJson = JSON.parse(new TextDecoder().decode((await render({ type: "scxml", source: scxmlSource, format: "json" }, {})).bytes));
if (scxmlJson.schema !== "graph" || scxmlJson.source !== "scxml" || scxmlJson.groups[0].id !== "on") throw new Error("scxml to json returned no graph");
const scxmlCheck = await check({ type: "scxml", source: scxmlSource.replace('target="on"', 'target="up"') }, {});
if (scxmlCheck.diagnostics.length !== 1 || scxmlCheck.diagnostics[0].code !== "E_INPUT" || scxmlCheck.diagnostics[0].line !== 2 || scxmlCheck.diagnostics[0].column !== 17) throw new Error("the check of a scxml source returned no position");
const cmmn = await import("@danielsimonjr/sciengjs/cmmn");
if (typeof cmmn.readCmmn !== "function" || typeof cmmn.renderCmmnSvg !== "function") throw new Error("the cmmn subpath did not load");
const positioned = await cmmn.renderCmmnSvg(readFileSync("layout.cmmn", "utf8"));
if (!positioned.svg.includes("124,70 280,70")) throw new Error("missing CMMN waypoints");
const cmmnSource = '<definitions xmlns="http://www.omg.org/spec/CMMN/20151109/MODEL"><case><casePlanModel id="plan" name="Claim">\\n<planItem id="a" definitionRef="t"/><planItem id="b" definitionRef="s"><entryCriterion sentryRef="y"/></planItem><task id="t" name="Review"/><stage id="s"><planItem definitionRef="t"/></stage>\\n<sentry id="y"><planItemOnPart sourceRef="a"><standardEvent>complete</standardEvent></planItemOnPart><ifPart><condition>ok</condition></ifPart></sentry></casePlanModel></case></definitions>';
const cmmnSvg = await render({ type: "cmmn", source: cmmnSource, format: "svg" }, {});
if (!new TextDecoder().decode(cmmnSvg.bytes).includes(">complete [ok]</text>")) throw new Error("cmmn to svg returned no arrow label");
const cmmnPng = await render({ type: "cmmn", source: cmmnSource, format: "png" }, {});
if (cmmnPng.bytes[1] !== 0x50 || cmmnPng.bytes[2] !== 0x4e) throw new Error("cmmn to png returned no png");
const cmmnJson = JSON.parse(new TextDecoder().decode((await render({ type: "cmmn", source: cmmnSource, format: "json" }, {})).bytes));
if (cmmnJson.schema !== "graph" || cmmnJson.source !== "cmmn" || cmmnJson.groups[1].id !== "b") throw new Error("cmmn to json returned no graph");
const cmmnCheck = await check({ type: "cmmn", source: cmmnSource.replace('sourceRef="a"', 'sourceRef="up"') }, {});
if (cmmnCheck.diagnostics.length !== 1 || cmmnCheck.diagnostics[0].code !== "E_INPUT" || cmmnCheck.diagnostics[0].line !== 3 || cmmnCheck.diagnostics[0].column !== 16) throw new Error("the check of a cmmn source returned no position");
const modelica = await import("@danielsimonjr/sciengjs/modelica");
if (typeof modelica.parseModelica !== "function" || typeof modelica.renderModelicaSvg !== "function") throw new Error("the modelica subpath did not load");
const modelicaSource = "model Filter\\n  Resistor r1(R = 10);\\n  Capacitor c1;\\nequation\\n  der(x) = 1;\\n  connect(r1.n, c1.p);\\nend Filter;";
const modelicaSvg = await render({ type: "modelica", source: modelicaSource, format: "svg" }, {});
if (!new TextDecoder().decode(modelicaSvg.bytes).includes(">r1 : Resistor</text>") || modelicaSvg.warnings.length !== 1) throw new Error("modelica to svg returned no component label");
const modelicaPng = await render({ type: "modelica", source: modelicaSource, format: "png" }, {});
if (modelicaPng.bytes[1] !== 0x50 || modelicaPng.bytes[2] !== 0x4e) throw new Error("modelica to png returned no png");
const modelicaJson = JSON.parse(new TextDecoder().decode((await render({ type: "modelica", source: modelicaSource, format: "json" }, {})).bytes));
if (modelicaJson.schema !== "graph" || modelicaJson.source !== "modelica" || modelicaJson.name !== "Filter" || modelicaJson.edges[0].toPort !== "p") throw new Error("modelica to json returned no graph");
const modelicaCheck = await check({ type: "modelica", source: modelicaSource.replace("c1.p", "c2.p") }, {});
if (modelicaCheck.diagnostics.length !== 1 || modelicaCheck.diagnostics[0].code !== "E_INPUT" || modelicaCheck.diagnostics[0].line !== 6 || modelicaCheck.diagnostics[0].column !== 17) throw new Error("the check of a modelica source returned no position");
const newick = await import("@danielsimonjr/sciengjs/newick");
if (typeof newick.readNewick !== "function" || typeof newick.renderNewickSvg !== "function") throw new Error("the newick subpath did not load");
const newickSource = "((Human:0.11,Chimpanzee:0.12)95:0.05,Macaque:0.56);";
const newickSvg = await render({ type: "newick", source: newickSource, format: "svg", options: { layout: "cladogram" } }, {});
if (!new TextDecoder().decode(newickSvg.bytes).includes(">Chimpanzee</text>")) throw new Error("newick to svg returned no leaf name");
const newickPng = await render({ type: "newick", source: newickSource, format: "png" }, {});
if (newickPng.bytes[1] !== 0x50 || newickPng.bytes[2] !== 0x4e) throw new Error("newick to png returned no png");
const newickTree = JSON.parse(new TextDecoder().decode((await render({ type: "newick", source: newickSource, format: "json" }, {})).bytes));
if (newickTree.schema !== "tree" || newickTree.nodes.length !== 5 || newickTree.nodes[1].support !== 95) throw new Error("newick to json returned " + JSON.stringify(newickTree));
if (STRUCTURE_SCHEMAS.tree.properties.schema.const !== "tree") throw new Error("the package did not ship the tree schema");
const newickCheck = await check({ type: "newick", source: "(A,\\n B C);" }, {});
if (newickCheck.diagnostics.length !== 1 || newickCheck.diagnostics[0].code !== "E_INPUT" || newickCheck.diagnostics[0].line !== 2 || newickCheck.diagnostics[0].column !== 4) throw new Error("check of newick returned " + JSON.stringify(newickCheck));
const dxf = await import("@danielsimonjr/sciengjs/dxf");
if (typeof dxf.readDxf !== "function" || typeof dxf.renderDxfSvg !== "function") throw new Error("the dxf subpath did not load");
const binaryDxf = await render({ type: "dxf", source: readFileSync("r12.dxf"), format: "json" }, {});
if (JSON.parse(new TextDecoder().decode(binaryDxf.bytes)).entities[0].kind !== "LINE") throw new Error("binary DXF lost a line");
const dxfSource = ["0", "SECTION", "2", "ENTITIES", "0", "LINE", "8", "walls", "10", "0", "20", "0", "11", "100", "21", "50", "0", "TEXT", "10", "0", "20", "60", "40", "5", "1", "45%%d", "0", "HATCH", "0", "ENDSEC", "0", "EOF", ""].join("\\n");
const dxfSvg = await render({ type: "dxf", source: dxfSource, format: "svg", options: { width: 400, layers: "walls,0" } }, {});
if (!new TextDecoder().decode(dxfSvg.bytes).includes(">45\\u00b0</text>") || dxfSvg.warnings.length !== 1) throw new Error("dxf to svg returned no text or no warning for the hatch");
const dxfPng = await render({ type: "dxf", source: dxfSource, format: "png" }, {});
if (dxfPng.bytes[1] !== 0x50 || dxfPng.bytes[2] !== 0x4e) throw new Error("dxf to png returned no png");
const dxfJson = JSON.parse(new TextDecoder().decode((await render({ type: "dxf", source: dxfSource, format: "json" }, {})).bytes));
if (dxfJson.schema !== "drawing" || dxfJson.layers.length !== 2 || dxfJson.skipped[0].kind !== "HATCH") throw new Error("dxf to json returned " + JSON.stringify(dxfJson));
if (STRUCTURE_SCHEMAS.drawing.properties.schema.const !== "drawing") throw new Error("the package did not ship the drawing schema");
const dxfCheck = await check({ type: "dxf", source: dxfSource.replace("100", "wide") }, {});
if (dxfCheck.diagnostics.length !== 1 || dxfCheck.diagnostics[0].code !== "E_INPUT" || dxfCheck.diagnostics[0].line !== 13) throw new Error("check of dxf returned " + JSON.stringify(dxfCheck));
const dxfOfCad = await render({ type: "cad", source: JSON.stringify({ version: 1, model: { type: "cube", size: [40, 30, 10] } }), format: "dxf" }, {});
const backJson = JSON.parse(new TextDecoder().decode((await render({ type: "dxf", source: new TextDecoder().decode(dxfOfCad.bytes), format: "json" }, {})).bytes));
if (backJson.entities[0].kind !== "POLYLINE" || backJson.bounds.max[0] - backJson.bounds.min[0] !== 40) throw new Error("the dxf of the engine did not read again: " + JSON.stringify(backJson));
const dmn = await import("@danielsimonjr/sciengjs/dmn");
if (typeof dmn.readDmn !== "function" || typeof dmn.drawDmnTable !== "function") throw new Error("the dmn subpath did not load");
const dmnSource = '<definitions xmlns="https://www.omg.org/spec/DMN/20191111/MODEL/"><inputData id="i" name="Order"/><decision id="d" name="Rate"><informationRequirement><requiredInput href="#i"/></informationRequirement><decisionTable><output name="rate"/><rule><outputEntry><text>1 + 1</text></outputEntry></rule></decisionTable></decision></definitions>';
const dmnTable = new TextDecoder().decode((await render({ type: "dmn", source: dmnSource, format: "svg" }, {})).bytes);
if (!dmnTable.includes(">1 + 1</text>") || dmnTable.includes(">2</text>")) throw new Error("dmn to svg must show the expression of a cell as text");
const dmnDiagram = new TextDecoder().decode((await render({ type: "dmn", source: dmnSource, format: "svg", options: { view: "diagram" } }, {})).bytes);
if (!dmnDiagram.includes(">Order</text>")) throw new Error("dmn to svg with the view diagram returned no input data name");
let dmnCode = "none";
try {
  await render({ type: "dmn", source: dmnSource.replace('href="#i"', 'href="#x"'), format: "svg" }, {});
} catch (err) {
  if (!(err instanceof RenderError)) throw err;
  dmnCode = err.code + " line " + err.line;
}
if (dmnCode !== "E_INPUT line 1") throw new Error("a dmn href that names no element must reject with E_INPUT on line 1, got " + dmnCode);
const dmnJson = JSON.parse(new TextDecoder().decode((await render({ type: "dmn", source: dmnSource, format: "json" }, {})).bytes));
if (dmnJson.schema !== "decision" || dmnJson.nodes.length !== 2 || dmnJson.edges[0].source !== 0 || dmnJson.tables[0].rules[0].outputs[0] !== "1 + 1") throw new Error("dmn to json returned " + JSON.stringify(dmnJson));
const dmnMd = await render({ type: "dmn", source: dmnSource, format: "md" }, {});
const dmnMdText = new TextDecoder().decode(dmnMd.bytes);
if (!dmnMd.mime.startsWith("text/markdown") || !dmnMdText.includes("| 1 | 1 + 1 |") || !dmnMdText.includes("- decision Rate requires input data Order (information)")) throw new Error("dmn to md returned " + dmnMdText);
if (STRUCTURE_SCHEMAS.decision.properties.schema.const !== "decision") throw new Error("the package did not ship the decision schema");

const network = await import("@danielsimonjr/sciengjs/network");
if (typeof network.readGraphml !== "function" || typeof network.readGexf !== "function") throw new Error("the network subpath did not load");
const graphmlSource = '<graphml xmlns="http://graphml.graphdrawing.org/xmlns"><key id="n" for="node" attr.name="name"/><graph edgedefault="directed"><node id="a"><data key="n">Pump</data></node><node id="b"/><edge source="a" target="b"/></graph></graphml>';
const graphmlSvg = await render({ type: "graphml", source: graphmlSource, format: "svg", options: { layout: "neato" } }, {});
if (!new TextDecoder().decode(graphmlSvg.bytes).includes(">Pump</text>")) throw new Error("graphml to svg returned no node name");
const gexfSource = '<gexf xmlns="http://gexf.net/1.3"><graph><nodes><node id="a" label="Ada"/><node id="b" label="Ben"/></nodes><edges><edge source="a" target="b"/></edges></graph></gexf>';
const gexfGraph = JSON.parse(new TextDecoder().decode((await render({ type: "gexf", source: gexfSource, format: "json" }, {})).bytes));
if (gexfGraph.source !== "gexf" || gexfGraph.nodes.length !== 2 || gexfGraph.nodes[0].label !== "Ada") throw new Error("gexf to json returned an unexpected graph");
let graphmlCode = "none";
try {
  await render({ type: "graphml", source: graphmlSource.replace('target="b"', 'target="c"'), format: "svg" }, {});
} catch (err) {
  if (!(err instanceof RenderError)) throw err;
  graphmlCode = err.code + " line " + err.line;
}
if (graphmlCode !== "E_INPUT line 1") throw new Error("a graphml edge that names no node must reject with E_INPUT on line 1, got " + graphmlCode);
const wavedrom = await import("@danielsimonjr/sciengjs/wavedrom");
if (typeof wavedrom.readWaveJson !== "function" || typeof wavedrom.renderWavedromSvg !== "function") throw new Error("the wavedrom subpath did not load");
const waveSource = JSON.stringify({ signal: [{ name: "clk", wave: "p..." }, { name: "bus", wave: "x=.x", data: ["word"] }] });
const waveSvg = await render({ type: "wavedrom", source: waveSource, format: "svg" }, {});
if (!new TextDecoder().decode(waveSvg.bytes).includes(">word</text>")) throw new Error("wavedrom to svg returned no bus label");
const wavePng = await render({ type: "wavedrom", source: waveSource, format: "png" }, {});
if (wavePng.bytes[1] !== 0x50 || wavePng.bytes[2] !== 0x4e) throw new Error("wavedrom to png returned no png");
let waveCode = "none";
try {
  await render({ type: "wavedrom", source: "{ signal: [] }", format: "svg" }, {});
} catch (err) {
  if (!(err instanceof RenderError)) throw err;
  waveCode = err.code;
}
if (waveCode !== "E_INPUT") throw new Error("a wavedrom source that is not JSON must reject with E_INPUT, got " + waveCode);
const geojson = await import("@danielsimonjr/sciengjs/geojson");
if (typeof geojson.readGeoJson !== "function" || typeof geojson.renderGeoJsonSvg !== "function") throw new Error("the geojson subpath did not load");
const geoSource = JSON.stringify({ type: "Feature", properties: { name: "Area", fill: "#0a0" }, geometry: { type: "Polygon", coordinates: [[[0, 0], [10, 0], [10, 5], [0, 5], [0, 0]], [[4, 2], [4, 3], [6, 3], [6, 2], [4, 2]]] } });
const geoSvg = new TextDecoder().decode((await render({ type: "geojson", source: geoSource, format: "svg", options: { label: "name", graticule: true, scaleBar: true } }, {})).bytes);
if (!geoSvg.includes('fill-rule="evenodd" fill="#0a0"') || !geoSvg.includes(">Area</text>") || !geoSvg.includes(" km</text>")) throw new Error("geojson to svg returned no styled polygon with a label and a scale bar");
const geoPng = await render({ type: "geojson", source: geoSource, format: "png", options: { projection: "mercator" } }, {});
if (geoPng.bytes[1] !== 0x50 || geoPng.bytes[2] !== 0x4e) throw new Error("geojson to png returned no png");
const geoMap = JSON.parse(new TextDecoder().decode((await render({ type: "geojson", source: geoSource, format: "json" }, {})).bytes));
if (geoMap.schema !== "map" || geoMap.features !== 1 || geoMap.geometries.Polygon !== 1 || geoMap.bounds.east !== 10) throw new Error("geojson to json returned " + JSON.stringify(geoMap));
if (STRUCTURE_SCHEMAS.map.properties.schema.const !== "map") throw new Error("the package did not ship the map schema");
const geoCheck = await check({ type: "geojson", source: '{"type":"Point","coordinates":[181,0]}' }, {});
if (geoCheck.diagnostics.length !== 1 || geoCheck.diagnostics[0].code !== "E_INPUT" || !geoCheck.diagnostics[0].message.startsWith("coordinates: the longitude 181")) throw new Error("check of geojson returned " + JSON.stringify(geoCheck));
if (typeof geojson.readWkt !== "function" || typeof geojson.readGpx !== "function") throw new Error("the geojson subpath did not export the wkt reader and the gpx reader");
const wktSvg = new TextDecoder().decode((await render({ type: "wkt", source: "POLYGON ((0 0, 10 0, 10 5, 0 0))\\nPOINT Z (5 2 9)", format: "svg" }, {})).bytes);
if (!wktSvg.includes('fill-rule="evenodd"') || !wktSvg.includes("<circle")) throw new Error("wkt to svg returned no polygon and no point");
const gpxSource = '<gpx xmlns="http://www.topografix.com/GPX/1/1"><wpt lat="2" lon="5"><name>Hut</name></wpt><rte><rtept lat="0" lon="0"/><rtept lat="5" lon="10"/></rte></gpx>';
const gpxSvg = new TextDecoder().decode((await render({ type: "gpx", source: gpxSource, format: "svg", options: { label: "name" } }, {})).bytes);
if (!gpxSvg.includes(">Hut</text>") || !gpxSvg.includes("<path")) throw new Error("gpx to svg returned no line and no label");
const gpxPng = await render({ type: "gpx", source: gpxSource, format: "png" }, {});
if (gpxPng.bytes[1] !== 0x50 || gpxPng.bytes[2] !== 0x4e) throw new Error("gpx to png returned no png");
const gpxMap = JSON.parse(new TextDecoder().decode((await render({ type: "gpx", source: gpxSource, format: "json" }, {})).bytes));
if (gpxMap.schema !== "map" || gpxMap.source !== "gpx" || gpxMap.features !== 2 || gpxMap.geometries.LineString !== 1) throw new Error("gpx to json returned " + JSON.stringify(gpxMap));
const wktCheck = await check({ type: "wkt", source: "POINT (181 0)" }, {});
if (wktCheck.diagnostics.length !== 1 || wktCheck.diagnostics[0].code !== "E_INPUT" || wktCheck.diagnostics[0].line !== 1 || wktCheck.diagnostics[0].column !== 8) throw new Error("check of wkt returned " + JSON.stringify(wktCheck.diagnostics));
const vcd = await import("@danielsimonjr/sciengjs/vcd");
if (typeof vcd.readVcd !== "function" || typeof vcd.renderVcdSvg !== "function") throw new Error("the vcd subpath did not load");
const vcdSource = "$timescale 1ns $end $scope module top $end $var wire 1 ! clk $end $var wire 8 # bus [7:0] $end $upscope $end $enddefinitions $end\\n#0 0! b0 #\\n#5 1! b10100101 #\\n#10 0!\\n";
const vcdSvg = await render({ type: "vcd", source: vcdSource, format: "svg", options: { signals: "top.bus,clk" } }, {});
if (!new TextDecoder().decode(vcdSvg.bytes).includes(">a5</text>")) throw new Error("vcd to svg returned no hex label");
const vcdPng = await render({ type: "vcd", source: vcdSource, format: "png" }, {});
if (vcdPng.bytes[1] !== 0x50 || vcdPng.bytes[2] !== 0x4e) throw new Error("vcd to png returned no png");
const vcdJson = JSON.parse(new TextDecoder().decode((await render({ type: "vcd", source: vcdSource, format: "json" }, {})).bytes));
if (vcdJson.schema !== "waveform" || vcdJson.signals[0].wave !== "010" || STRUCTURE_SCHEMAS.waveform.properties.schema.const !== "waveform") throw new Error("vcd to json returned no waveform");
let vcdCode = "none";
try {
  await render({ type: "vcd", source: vcdSource + "#11\\nU!\\n", format: "svg" }, {});
} catch (err) {
  if (!(err instanceof RenderError)) throw err;
  vcdCode = err.code + " line " + err.line;
}
if (vcdCode !== "E_INPUT line 6") throw new Error("a vcd source with a nine-state value must reject with E_INPUT on line 6, got " + vcdCode);
const vcdCheck = await check({ type: "vcd", source: vcdSource + "#11\\nU!\\n" }, {});
if (vcdCheck.diagnostics.length !== 1 || vcdCheck.diagnostics[0].line !== 6 || vcdCheck.diagnostics[0].column !== 1) throw new Error("the check of a vcd source returned no position");
const fits = await import("@danielsimonjr/sciengjs/fits");
if (typeof fits.readFits !== "function" || typeof fits.writeGreyPng !== "function") throw new Error("the fits subpath did not load");
// A FITS file of one block of header and one block of data: 2 by 2 pixels of 8 bits. Row 1 is 0 and 10, row 2 is 20 and 30.
const fitsCard = (text) => text.padEnd(80, " ");
const fitsHeader = ["SIMPLE  =                    T", "BITPIX  =                    8", "NAXIS   =                    2", "NAXIS1  =                    2", "NAXIS2  =                    2", "END"].map(fitsCard).join("").padEnd(2880, " ");
const fitsSource = new Uint8Array(5760);
fitsSource.set(Buffer.from(fitsHeader, "latin1"));
fitsSource.set([0, 10, 20, 30], 2880);
const fitsPng = await render({ type: "fits", source: fitsSource, format: "png", options: { percentile: 100 } }, {});
const { inflateSync: fitsInflate } = await import("node:zlib");
const fitsIdat = fitsInflate(fitsPng.bytes.subarray(41, 41 + new DataView(fitsPng.bytes.buffer, fitsPng.bytes.byteOffset).getUint32(33)));
if (fitsPng.mime !== "image/png" || [...fitsIdat].join(",") !== "0,170,255,0,0,85") throw new Error("fits to png returned the rows " + [...fitsIdat].join(","));
const riceSource = new Uint8Array(readFileSync(new URL("./rice.fits", import.meta.url)));
const riceImage = await render({ type: "fits", source: riceSource, format: "png" }, {});
const riceRows = fitsInflate(riceImage.bytes.subarray(41, 41 + new DataView(riceImage.bytes.buffer, riceImage.bytes.byteOffset).getUint32(33)));
if ([...riceRows].join(",") !== "0,170,255,0,0,85") throw new Error("wrong Rice tile pixels");
const fitsJson = JSON.parse(new TextDecoder().decode((await render({ type: "fits", source: fitsSource, format: "json" }, {})).bytes));
if (fitsJson.schema !== "fits" || fitsJson.units[0].axes.join(",") !== "2,2" || fitsJson.units[0].cards.length !== 5) throw new Error("fits to json returned " + JSON.stringify(fitsJson));
const fitsCheck = await check({ type: "fits", source: fitsSource.subarray(0, 2881) }, {});
if (fitsCheck.diagnostics.length !== 1 || fitsCheck.diagnostics[0].code !== "E_INPUT") throw new Error("check of a cut fits file returned " + JSON.stringify(fitsCheck));
if (STRUCTURE_SCHEMAS.fits.properties.schema.const !== "fits") throw new Error("the package did not ship the fits schema");
const fitsTableHeader = ["XTENSION= 'BINTABLE'", "BITPIX  =                    8", "NAXIS   =                    2", "NAXIS1  =                    3", "NAXIS2  =                    2", "PCOUNT  =                    0", "GCOUNT  =                    1", "TFIELDS =                    2", "TFORM1  = 'B       '", "TTYPE1  = 'STEP    '", "TFORM2  = 'I       '", "TTYPE2  = 'LEVEL   '", "TUNIT2  = 'adu     '", "END"].map(fitsCard).join("");
const fitsTable = new Uint8Array(11520);
fitsTable.set(fitsSource);
fitsTable.set(Buffer.from(fitsTableHeader.padEnd(2880, " "), "latin1"), 5760);
fitsTable.set([1, 0x01, 0x02, 2, 0xff, 0xfe], 8640);
const fitsUnit = fits.readFits(fitsTable).units[1];
const fitsColumns = fits.describeTable(fitsUnit);
if ([...fits.readColumn(fitsTable, fitsUnit, fitsColumns, fitsColumns.columns[1])].join(",") !== "258,-2") throw new Error("the fits subpath did not read the column of a table");
const fitsSvg = await render({ type: "fits", source: fitsTable, format: "svg", options: { x: "STEP" } }, {});
const fitsSvgText = new TextDecoder().decode(fitsSvg.bytes);
if (fitsSvg.backend !== "fits/table+plot/svg" || !fitsSvgText.includes(">STEP</text>") || !fitsSvgText.includes(">LEVEL (adu)</text>")) throw new Error("fits to svg returned no figure of the table");
const fitsTablePng = await render({ type: "fits", source: fitsTable, format: "png", options: { hdu: 1 } }, {});
if (fitsTablePng.backend !== "fits/table+plot/svg+raster/resvg" || fitsTablePng.bytes[1] !== 0x50) throw new Error("fits to png returned no figure of the table");
const fitsImagePng = await render({ type: "fits", source: fitsTable, format: "png", options: { percentile: 100 } }, {});
if (fitsImagePng.backend !== "fits/png") throw new Error("fits to png with no hdu did not draw the first image");
const fitsTableJson = JSON.parse(new TextDecoder().decode((await render({ type: "fits", source: fitsTable, format: "json" }, {})).bytes));
if (JSON.stringify(fitsTableJson.units[1].columns) !== '[{"name":"STEP","format":"B"},{"name":"LEVEL","format":"I","unit":"adu"}]') throw new Error("fits to json returned the columns " + JSON.stringify(fitsTableJson.units[1].columns));
const las = new Uint8Array(247);
const lasView = new DataView(las.buffer);
las.set([76, 65, 83, 70]);
las.set([1, 2], 24);
lasView.setUint16(94, 227, true);
lasView.setUint32(96, 227, true);
lasView.setUint16(105, 20, true);
lasView.setUint32(107, 1, true);
for (const at of [131, 139, 147]) lasView.setFloat64(at, 1, true);
const lasOutput = await render({ type: "las", source: las, format: "json" }, {});
if (JSON.parse(new TextDecoder().decode(lasOutput.bytes)).pointCount !== 1) throw new Error("the LAS point count is wrong");
const dicomSource = new Uint8Array(readFileSync(new URL("./grey.dcm", import.meta.url)));
const dicomOut = await render({ type: "dicom", source: dicomSource, format: "json" }, {});
const dicomJson = new TextDecoder().decode(dicomOut.bytes);
if (JSON.parse(dicomJson).columns !== 2 || dicomJson.includes("PRIVATE")) throw new Error("incorrect DICOM header");
// A classic netCDF file with three one-byte records, made with libnetcdf.
const classicBytes = Uint8Array.from([67, 68, 70, 1, 0, 0, 0, 3, 0, 0, 0, 10, 0, 0, 0, 1, 0, 0, 0, 4, 116, 105, 109, 101, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 11, 0, 0, 0, 1, 0, 0, 0, 5, 115, 109, 97, 108, 108, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 4, 0, 0, 0, 84, 7, 8, 9]);
const classicHeader = JSON.parse(new TextDecoder().decode((await render({ type: "netcdf", source: classicBytes, format: "json" }, {})).bytes));
if (classicHeader.schema !== "dataset" || classicHeader.variables[0].name !== "small" || classicHeader.dimensions[0].length !== 3) throw new Error("the netCDF header is wrong");
const classicPlot = await render({ type: "netcdf", source: classicBytes, format: "svg" }, {});
if (!new TextDecoder().decode(classicPlot.bytes).includes("small")) throw new Error("the netCDF plot has no variable name");

const cdf = await import("@danielsimonjr/sciengjs/cdf");
if (typeof cdf.readCdf !== "function" || typeof cdf.cdfToFigure !== "function") throw new Error("the cdf subpath did not load");
for (const [version, sample] of ${JSON.stringify([2, 3].map(version => [version, readFileSync(join(repo, "test/corpus/cdf/nasa", "v" + version + "-file-gzip.cdf")).toString("base64")]))}) {
  const bytes = new Uint8Array(Buffer.from(sample, "base64"));
  const file = cdf.readCdf(bytes);
  if (file.version !== version || cdf.readValues(bytes, file, file.variables[0]).values.numbers[11] !== 11) throw new Error("compressed CDF version " + version);
}
// A CDF file of version 3 with one zVariable v of three CDF_INT4 records: a CDR at 8, a GDR at 320, a zVDR at 404, a VXR at 748 and a VVR at 792.
const cdfSource = new Uint8Array(816);
const cdfView = new DataView(cdfSource.buffer);
const cdfRecord = (at, size, type) => (cdfView.setBigInt64(at, BigInt(size)), cdfView.setInt32(at + 8, type));
const cdfWords = (at, words) => words.forEach((word, k) => cdfView.setInt32(at + 4 * k, word));
cdfView.setUint32(0, 0xcdf30001);
cdfView.setUint32(4, 0x0000ffff);
cdfRecord(8, 312, 1);
cdfView.setBigInt64(20, 320n);
cdfWords(28, [3, 9, 6, 3]);
cdfRecord(320, 84, 2);
cdfView.setBigInt64(340, 404n);
cdfView.setBigInt64(356, 816n);
cdfWords(364, [0, 0, -1, 0, 1]);
cdfRecord(404, 344, 8);
cdfWords(424, [4, 2]);
cdfView.setBigInt64(432, 748n);
cdfView.setBigInt64(440, 748n);
cdfWords(448, [1]);
cdfWords(468, [1, 0]);
cdfView.setBigInt64(476, -1n);
cdfSource[488] = 118;
cdfRecord(748, 44, 6);
cdfWords(768, [1, 1, 0, 2]);
cdfView.setBigInt64(784, 792n);
cdfRecord(792, 24, 7);
[1, 2, 3].forEach((value, k) => cdfView.setInt32(804 + 4 * k, value, true));
const cdfJson = JSON.parse(new TextDecoder().decode((await render({ type: "cdf", source: cdfSource, format: "json" }, {})).bytes));
if (cdfJson.schema !== "cdf" || cdfJson.variables.length !== 1 || cdfJson.variables[0].name !== "v" || cdfJson.variables[0].type !== "CDF_INT4" || cdfJson.variables[0].records !== 3) throw new Error("cdf to json returned " + JSON.stringify(cdfJson));
if (cdf.cdfToFigure(cdfSource, { y: "v" }).figure.data[0].y.join(",") !== "1,2,3") throw new Error("the cdf subpath did not read the values of the variable");
const cdfSvg = await render({ type: "cdf", source: cdfSource, format: "svg", options: { y: "v", title: "smoke" } }, {});
if (cdfSvg.mime !== "image/svg+xml" || !new TextDecoder().decode(cdfSvg.bytes).includes(">smoke</text>")) throw new Error("cdf to svg returned no figure");
const cdfCheck = await check({ type: "cdf", source: cdfSource.subarray(0, 500) }, {});
if (cdfCheck.diagnostics.length !== 1 || cdfCheck.diagnostics[0].code !== "E_INPUT") throw new Error("check of a cut cdf file returned " + JSON.stringify(cdfCheck));
if (STRUCTURE_SCHEMAS.cdf.properties.schema.const !== "cdf") throw new Error("the package did not ship the cdf schema");
const tex = await import("@danielsimonjr/sciengjs/tex");
if (!Array.isArray(tex.BUNDLES) || tex.BUNDLES.length !== ${JSON.parse(readFileSync(join(repo, "src", "tex", "bundles.json"), "utf8")).length} || typeof tex.detectBundles !== "function") throw new Error("the tex subpath did not load with its bundle list");
const texLibraries = tex.knownLibraries();
if (texLibraries.tikz.length < 70 || texLibraries.pgf.length < 30 || texLibraries.rejected.length !== 4) throw new Error("the tex subpath did not ship the library table");
const texDetected = tex.detectBundles("\\\\usepackage[svgnames]{xcolor}\\n\\\\usetikzlibrary{positioning,calendar}\\n\\\\begin{tikzpicture}\\\\end{tikzpicture}");
if (texDetected.bundles.join() !== "core,color,tikzlibs,tikzlibs-extra") throw new Error("the tex detection found the wrong bundles: " + texDetected.bundles.join());
let texRejected;
try {
  // A rejected library needs no bundle. Keep the preload off the network and out of the host cache.
  await render({ type: "tikz", source: "\\\\usetikzlibrary{graphdrawing}\\n\\\\begin{tikzpicture}\\\\end{tikzpicture}", format: "svg" }, { allowNetwork: "none", cacheDir: fileURLToPath(new URL("./empty-tex-cache/", import.meta.url)) });
} catch (e) {
  texRejected = e;
}
if (texRejected?.code !== "E_UNSUPPORTED" || texRejected.line !== 1 || !String(texRejected.message).includes("graphdrawing")) throw new Error("a library that needs LuaTeX did not reject with E_UNSUPPORTED and its line, got " + String(texRejected?.code) + " line " + String(texRejected?.line) + ": " + String(texRejected?.message ?? texRejected));
let texLine = "tex subpath loads; tikz render not run (SCIENG_TEX_BUNDLE_DIR is not set)";
if (process.env.SCIENG_TEX_BUNDLE_DIR) {
  const texCache = fileURLToPath(new URL("./tex-cache/", import.meta.url));
  const picture = await render({ type: "tikz", source: "\\\\begin{tikzpicture}\\\\draw (0,0) -- (1,1);\\\\end{tikzpicture}", format: "svg" }, { cacheDir: texCache, texBundleUrl: pathToFileURL(process.env.SCIENG_TEX_BUNDLE_DIR).href + "/", allowNetwork: "tex-bundles", timeoutMs: 120000 });
  if (!new TextDecoder().decode(picture.bytes).includes("<path")) throw new Error("tikz to svg returned no path");
  const preambled = await render({ type: "tikz", source: "\\\\usepackage[svgnames]{xcolor}\\n\\\\usetikzlibrary{positioning,decorations.pathmorphing}\\n\\\\begin{tikzpicture}\\\\fill[Tomato] (0,0) rectangle (1,1);\\\\end{tikzpicture}", format: "svg" }, { cacheDir: texCache, texBundleUrl: pathToFileURL(process.env.SCIENG_TEX_BUNDLE_DIR).href + "/", allowNetwork: "tex-bundles", timeoutMs: 120000 });
  if (!new TextDecoder().decode(preambled.bytes).includes('fill="#ff6347"')) throw new Error("a bare tikz source with preamble lines, a library and an xcolor table did not render the table colour");
  texLine = "tikz to svg " + picture.bytes.length + " bytes through the bundles of SCIENG_TEX_BUNDLE_DIR, and with a preamble, a library and a colour table";
}
console.log(texLine);
const caps = await capabilities({});
const checked = await check({ type: "mermaid", source: "classDiagram\\n??? one\\nclass A\\n!!! two\\n" }, {});
if (checked.diagnostics.length !== 2 || checked.diagnostics[1].line !== 4 || checked.diagnostics[1].code !== "E_INPUT") throw new Error("check returned " + JSON.stringify(checked));
const checkedMath = await check({ type: "math", source: "\\\\frac{a}{b" }, {});
if (checkedMath.diagnostics.length !== 1 || checkedMath.diagnostics[0].code !== "E_INPUT") throw new Error("check of math returned " + JSON.stringify(checkedMath));
if (toSarif(checked.diagnostics, { uri: "a.mmd" }).runs[0].results.length !== 2) throw new Error("toSarif returned no results");
if (!Array.isArray(caps) || caps.length === 0) throw new Error("capabilities returned no pairs");
const structure = await render({ type: "dot", source: "digraph G { a -> b }", format: "json" }, {});
const dotGraph = JSON.parse(new TextDecoder().decode(structure.bytes));
if (structure.mime !== "application/json" || dotGraph.schema !== "graph" || dotGraph.version !== 1 || dotGraph.edges.length !== 1 || dotGraph.edges[0].from !== "a") throw new Error("dot to json returned " + JSON.stringify(dotGraph));
if (graphSchema.properties.schema.const !== "graph" || STRUCTURE_SCHEMAS.solid.properties.schema.const !== "solid" || STRUCTURE_SCHEMAS.records.properties.schema.const !== "records") throw new Error("the package did not ship the schema files");
const svg = await render({ type: "dot", source: "digraph G { a -> b }", format: "svg" }, {});
if (!new TextDecoder().decode(svg.bytes).includes("<svg")) throw new Error("dot to svg returned no svg");
const png = await render({ type: "dot", source: "digraph G { a -> b }", format: "png" }, {});
if (png.bytes[0] !== 0x89 || png.bytes[1] !== 0x50 || png.bytes[2] !== 0x4e || png.bytes[3] !== 0x47) throw new Error("dot to png returned no PNG");
let missingCode = "none";
let missingMessage = "";
try {
  await render({ type: "dot", source: "digraph G { a -> b }", format: "png" }, { assetsUrl: ${JSON.stringify(noWasmUrl)} });
} catch (err) {
  if (!(err instanceof RenderError)) throw err;
  missingCode = err.code;
  missingMessage = err.message;
}
if (missingCode !== "E_STAGE_MISSING" || !missingMessage.includes("index_bg.wasm")) {
  throw new Error("a missing WASM file under assetsUrl must reject with E_STAGE_MISSING naming index_bg.wasm, got " + missingCode + ": " + missingMessage);
}
const mermaidSequence = "sequenceDiagram\\nAlice->>Bob: Hello Bob";
const mermaidSources = [["class", "classDiagram\\nclass Animal\\nAnimal <|-- Dog"], ["state", "stateDiagram-v2\\n[*] --> Still"], ["sequence", mermaidSequence]];
for (const [label, source] of mermaidSources) {
  const out = await render({ type: "mermaid", source, format: "svg" }, {});
  if (out.backend !== "mermaid/native") throw new Error("mermaid " + label + " did not use the mermaid backend");
  if (!new TextDecoder().decode(out.bytes).includes("<svg")) throw new Error("mermaid " + label + " to svg returned no svg");
}
const mermaidPng = await render({ type: "mermaid", source: mermaidSequence, format: "png" }, {});
if (mermaidPng.bytes[0] !== 0x89 || mermaidPng.bytes[1] !== 0x50 || mermaidPng.bytes[2] !== 0x4e || mermaidPng.bytes[3] !== 0x47) throw new Error("mermaid to png returned no PNG");
let flowCode = "none";
try {
  await render({ type: "mermaid", source: "flowchart LR\\nA --> B", format: "svg" }, {});
} catch (err) {
  if (!(err instanceof RenderError)) throw err;
  flowCode = err.code;
}
if (flowCode !== "E_STAGE_MISSING") throw new Error("expected E_STAGE_MISSING for a flowchart with no browser, got " + flowCode);
for (const [label, req] of [["dot to pdf", { type: "dot", source: "digraph G { a -> b }", format: "pdf" }], ["mermaid to pdf", { type: "mermaid", source: mermaidSequence, format: "pdf" }]]) {
  let pdfCode = "none";
  try {
    await render(req, {});
  } catch (err) {
    if (!(err instanceof RenderError)) throw err;
    pdfCode = err.code;
  }
  if (pdfCode !== "E_STAGE_MISSING") throw new Error(label + " with no browser must reject with E_STAGE_MISSING, got " + pdfCode);
}

const mathSource = "\\\\frac{a+b}{c-d} + \\\\ce{H2O}";
const mathSvg = await render({ type: "math", source: mathSource, format: "svg" }, {});
const mathSvgText = new TextDecoder().decode(mathSvg.bytes);
if (!mathSvgText.startsWith("<svg") || /<text[\\s>]|font-family/i.test(mathSvgText)) throw new Error("math to svg returned no standalone svg without a font reference");
const mathPng = await render({ type: "math", source: mathSource, format: "png" }, {});
if (mathPng.bytes[0] !== 0x89 || mathPng.bytes[1] !== 0x50 || mathPng.bytes[2] !== 0x4e || mathPng.bytes[3] !== 0x47) throw new Error("math to png returned no PNG");
let mathPdfCode = "none";
try {
  await render({ type: "math", source: mathSource, format: "pdf" }, {});
} catch (err) {
  if (!(err instanceof RenderError)) throw err;
  mathPdfCode = err.code;
}
if (mathPdfCode !== "E_STAGE_MISSING") throw new Error("math to pdf with no browser must reject with E_STAGE_MISSING, got " + mathPdfCode);
const images = caps.filter((c) => c.format === "webp" || c.format === "jpeg");
if (images.length !== 2 * caps.filter(c => c.format === "png").length) throw new Error("capabilities must report webp and jpeg for each png source, got " + images.length);
const mathMml = await render({ type: "math", source: mathSource, format: "mathml" }, {});
const mathMmlText = new TextDecoder().decode(mathMml.bytes);
if (mathMml.mime !== "application/mathml+xml" || !mathMmlText.startsWith('<math xmlns="http://www.w3.org/1998/Math/MathML" display="block">')) throw new Error("math to mathml returned no MathML root");
if (/href|data-|maction/.test(mathMmlText) || !mathMmlText.includes("<mfrac>")) throw new Error("math to mathml returned a link, a data attribute or no fraction");
const mathModule = await import("@danielsimonjr/sciengjs/math");
if (typeof mathModule.readMathml !== "function" || typeof mathModule.mathmlToSvg !== "function" || typeof mathModule.mathToMathml !== "function") throw new Error("the math subpath did not export the MathML functions");
const mmlSvg = await render({ type: "mathml", source: mathMmlText, format: "svg" }, {});
const mmlSvgText = new TextDecoder().decode(mmlSvg.bytes);
if (!mmlSvgText.startsWith("<svg") || /<text[\\s>]|font-family|href/i.test(mmlSvgText)) throw new Error("mathml to svg returned no standalone svg");
const mmlPng = await render({ type: "mathml", source: mathMmlText, format: "png" }, {});
if (mmlPng.bytes[0] !== 0x89 || mmlPng.bytes[1] !== 0x50) throw new Error("mathml to png returned no PNG");
const mmlBad = [
  ['<!DOCTYPE math [<!ENTITY x "y">]>' + mathMmlText, "E_INPUT line 1"],
  ['<math xmlns="http://www.w3.org/1998/Math/MathML">\\n<mi href="https://example.com">x</mi></math>', "E_INPUT line 2"],
  ['<math xmlns="http://www.w3.org/1998/Math/MathML">\\n\\n<maction><mi>x</mi></maction></math>', "E_INPUT line 3"],
  ['<math xmlns="http://www.w3.org/1998/Math/MathML"><mo>&InvisibleTimes;</mo></math>', "E_INPUT line 1"],
];
for (const [source, want] of mmlBad) {
  let got = "none";
  try {
    await render({ type: "mathml", source, format: "svg" }, {});
  } catch (err) {
    if (!(err instanceof RenderError)) throw err;
    got = err.code + " line " + err.line;
  }
  if (got !== want) throw new Error("a bad mathml source must reject with " + want + ", got " + got);
}
const checkedMml = await check({ type: "mathml", source: '<math xmlns="http://www.w3.org/1998/Math/MathML"><mi onclick="x">a</mi></math>' }, {});
if (checkedMml.diagnostics.length !== 1 || checkedMml.diagnostics[0].code !== "E_INPUT" || checkedMml.diagnostics[0].line !== 1) throw new Error("check of mathml returned " + JSON.stringify(checkedMml));
let dotWebpCode = "none";
try {
  await render({ type: "dot", source: "digraph { a -> b }", format: "webp" }, {});
} catch (err) {
  if (!(err instanceof RenderError)) throw err;
  dotWebpCode = err.code;
}
if (dotWebpCode !== "E_STAGE_MISSING") throw new Error("dot to webp with no browser must reject with E_STAGE_MISSING, got " + dotWebpCode);
const batch = await renderAll([
  { type: "dot", source: "digraph { a -> b }", format: "svg" },
  { type: "dot", source: "digraph {", format: "svg" },
  { type: "math", source: "x^2", format: "svg" },
]);
const batchText = batch.map((item) => (item.ok ? item.result.mime : item.error.code)).join(", ");
if (batchText !== "image/svg+xml, E_INPUT, image/svg+xml") throw new Error("renderAll must give one settled result for each request, got " + batchText);
if (!(batch[1].error instanceof RenderError)) throw new Error("the error of a failed request of renderAll must be a RenderError");
let plotPdfCode = "none";
try {
  await render({ type: "plot", source: JSON.stringify({ data: [{ type: "scatter", x: [0, 1], y: [0, 1] }], layout: {} }), format: "pdf" }, {});
} catch (err) {
  if (!(err instanceof RenderError)) throw err;
  plotPdfCode = err.code;
}
if (plotPdfCode !== "E_STAGE_MISSING") throw new Error("plot to pdf with no browser must reject with E_STAGE_MISSING, got " + plotPdfCode);
const csvSvg = await render({ type: "csv", source: "t,v\\n0,1\\n1,3\\n", format: "svg", options: { x: "t", type: "bar" } }, {});
if (!new TextDecoder().decode(csvSvg.bytes).includes("<rect")) throw new Error("csv to svg returned no bar");
const tsvHtml = await render({ type: "tsv", source: "t\\tv\\n0\\t1\\n1\\t3\\n", format: "html", options: { x: "t" } }, {});
if (!new TextDecoder().decode(tsvHtml.bytes).includes('"y":[1,3]')) throw new Error("tsv to html returned no figure of the table");
const jcampSource = "##TITLE=Smoke\\n##JCAMP-DX=4.24\\n##DATA TYPE=INFRARED SPECTRUM\\n##XUNITS=1/CM\\n##YUNITS=A\\n##FIRSTX=4000\\n##LASTX=3996\\n##XFACTOR=1\\n##YFACTOR=0.5\\n##NPOINTS=5\\n##XYDATA=(X++(Y..Y))\\n4000@JV\\n3996D\\n##END=\\n";
const jcampJson = JSON.parse(new TextDecoder().decode((await render({ type: "jcamp", source: jcampSource, format: "json" }, {})).bytes));
if (jcampJson.traces[0].points !== 5 || jcampJson.axes[0].range[0] !== 4000 || jcampJson.records.length !== 11) throw new Error("jcamp to json returned no spectrum of 5 points with a reversed axis");
let jcampCheck = "none";
try {
  await render({ type: "jcamp", source: jcampSource.replace("3996D", "3996E"), format: "svg" }, {});
} catch (err) {
  jcampCheck = err.code + " line " + err.line;
}
if (jcampCheck !== "E_INPUT line 13") throw new Error("a bad Y check of a jcamp file must reject with E_INPUT on line 13, got " + jcampCheck);
let csvCell = "none";
try {
  await render({ type: "csv", source: "v\\n1\\n=1+1\\n", format: "svg" }, {});
} catch (err) {
  if (!(err instanceof RenderError)) throw err;
  csvCell = err.code + " line " + err.line;
}
if (csvCell !== "E_INPUT line 3") throw new Error("a formula cell of a csv must reject with E_INPUT on line 3, got " + csvCell);
const touchstoneSource = "# MHz S MA R 50\\n100 0.5 45\\n200 0.2 -30\\n";
const touchstoneHtml = await render({ type: "touchstone", source: touchstoneSource, format: "html", options: { view: "vswr" } }, {});
if (!new TextDecoder().decode(touchstoneHtml.bytes).includes('"x":[100,200]')) throw new Error("touchstone to html returned no figure of the file");
const touchstoneJson = JSON.parse(new TextDecoder().decode((await render({ type: "touchstone", source: touchstoneSource, format: "json" }, {})).bytes));
if (touchstoneJson.source !== "touchstone" || touchstoneJson.traces[0].name !== "S11") throw new Error("touchstone to json returned no trace S11");
const touchstoneCheck = await check({ type: "touchstone", source: "# MHz\\n100 0.5 x\\n" }, {});
if (touchstoneCheck.diagnostics.length !== 1 || touchstoneCheck.diagnostics[0].line !== 2) throw new Error("the check of a touchstone source must give one fault on line 2");
let cadPdfCode = "none";
try {
  await render({ type: "cad", source: cadSource, format: "pdf" }, {});
} catch (err) {
  if (!(err instanceof RenderError)) throw err;
  cadPdfCode = err.code;
}
if (cadPdfCode !== "E_STAGE_MISSING") throw new Error("cad to pdf with no browser must reject with E_STAGE_MISSING, got " + cadPdfCode);
let cadPdf3dCode = "none";
try {
  await render({ type: "cad", source: cadSource, format: "pdf3d" }, {});
} catch (err) {
  if (!(err instanceof RenderError)) throw err;
  cadPdf3dCode = err.code;
}
if (cadPdf3dCode !== "E_STAGE_MISSING") throw new Error("cad to pdf3d with no browser must reject with E_STAGE_MISSING, got " + cadPdf3dCode);
const documentSource = ["# Title", "", "~~~dot", "digraph { a -> b }", "~~~", "", "~~~math", "x^2", "~~~", "", "~~~dot", "digraph {", "~~~"].join("\\n");
const documentPage = await render({ type: "markdown", source: documentSource, format: "html" }, {});
const documentText = new TextDecoder().decode(documentPage.bytes);
if (!documentText.startsWith("<!DOCTYPE html>") || (documentText.match(/<svg /g) ?? []).length !== 2 || /<script/i.test(documentText)) throw new Error("markdown to html returned no page with two inline svg diagrams");
if (!documentText.includes("Content-Security-Policy") || !documentText.includes("dot block, line 11: E_INPUT") || documentPage.warnings.length !== 1) throw new Error("markdown to html gave no policy or no error box for the block that fails");
let documentPdfCode = "none";
try {
  await render({ type: "markdown", source: documentSource, format: "pdf" }, {});
} catch (err) {
  if (!(err instanceof RenderError)) throw err;
  documentPdfCode = err.code;
}
if (documentPdfCode !== "E_STAGE_MISSING") throw new Error("markdown to pdf with no browser must reject with E_STAGE_MISSING, got " + documentPdfCode);
const notebookSource = JSON.stringify({ nbformat: 4, metadata: { kernelspec: { language: "python" } }, cells: [{ cell_type: "markdown", source: "# Title" }, { cell_type: "code", source: "1/0", execution_count: 1, outputs: [{ output_type: "stream", name: "stdout", text: "\\u001b[31mred\\u001b[0m" }, { output_type: "display_data", data: { "text/html": "<script>x</script>", "image/png": "iVBORw0KGgoAAAANSUhEUgAAAAQAAAADCAIAAAA7ljmRAAAAD0lEQVR4nGNgSDuDQDg5AA5aDlmcgGFhAAAAAElFTkSuQmCC" } }] }] });
const notebookPage = await render({ type: "ipynb", source: notebookSource, format: "html" }, {});
const notebookText = new TextDecoder().decode(notebookPage.bytes);
if (!notebookText.includes('<pre class="output stdout">red</pre>') || !notebookText.includes('src="data:image/png;base64,iVBOR') || /<script/i.test(notebookText) || notebookPage.warnings.length !== 0) throw new Error("ipynb to html returned no page with a plain stream and a data image");
const notebookMd = new TextDecoder().decode((await render({ type: "ipynb", source: notebookSource, format: "md", options: { code: false } }, {})).bytes);
if (notebookMd !== "# Title\\n\\n\\x60\\x60\\x60text\\nred\\n\\x60\\x60\\x60\\n\\n[image output not shown]\\n") throw new Error("ipynb to md returned the wrong text");
const notebookCheck = await check({ type: "ipynb", source: notebookSource.replace('"nbformat":4', '"nbformat":3') }, {});
if (notebookCheck.diagnostics.length !== 1 || notebookCheck.diagnostics[0].code !== "E_UNSUPPORTED") throw new Error("the check of a notebook of format 3 returned no E_UNSUPPORTED");
console.log("smoke ok: " + caps.length + " pairs; dot to svg " + svg.bytes.length + " bytes; dot to png " + png.bytes.length + " bytes; mermaid class, state and sequence to svg; mermaid sequence to png " + mermaidPng.bytes.length + " bytes; flowchart rejected with " + flowCode + "; math to svg " + mathSvg.bytes.length + " bytes; math to png " + mathPng.bytes.length + " bytes; math to pdf rejected with " + mathPdfCode + "; plot to pdf rejected with " + plotPdfCode + "; brep to glb " + glb.bytes.length + " bytes; brep to html " + viewer.bytes.length + " bytes; cad to stl " + stlFacets + " facets; cad to glb " + cadGlb.bytes.length + " bytes; cad to 3mf " + cad3mf.bytes.length + " bytes; cad to dxf " + cadDxf.bytes.length + " bytes; brep to dxf " + brepDxf.bytes.length + " bytes; cad to md " + cadDfm.bytes.length + " bytes; cad to pdf rejected with " + cadPdfCode + "; dot to json " + dotGraph.nodes.length + " nodes" + "; dot to webp rejected with " + dotWebpCode + "; renderAll gave " + batchText);
`,
  );
  const out = run(process.execPath, ["check.mjs"], app);
  process.stdout.write(out);
} finally {
  rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
