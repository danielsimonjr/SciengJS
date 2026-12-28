import { afterAll, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { readMdz } from "../../src/mdz/archive.ts";
import { writeMdz } from "../../src/mdz/write.ts";
import { PAIRS, type PairSpec } from "../../src/pairs.ts";
import { DEFAULT_REGISTRY, registryKey } from "../../src/registry.ts";
import type { BackendOutput, WorkerJob } from "../../src/worker/protocol.ts";
import { makeAssetsFolder, makeScratch, realFiles, removeScratch } from "../support/assets-fixture.ts";
import { blockNetwork } from "../support/network-guard.ts";
import { testSettings } from "../support/settings.ts";

/**
 * No stage that the configuration "none" covers opens a connection. The test takes each pair of src/pairs.ts, loads the
 * backend module of the pair and calls its `render` in this thread, with the network guard in place. A render in a
 * worker would hide each call from the guard, because the guard replaces the functions of this thread only. A pair is
 * in the list by the rule of `exclusion`, or it has a sample here, so a new pair cannot skip the check.
 */

// The build fills assets/, and the tests can run before the build. So each render takes its assets from this folder.
const scratch = makeScratch("network");
const ASSETS = makeAssetsFolder(scratch, "assets", realFiles());
afterAll(() => removeScratch(scratch));

const CORPUS = fileURLToPath(new URL("../corpus/", import.meta.url));
const text = (path: string): string => readFileSync(`${CORPUS}${path}`, "utf8");
const bytes = (path: string): Uint8Array => new Uint8Array(readFileSync(`${CORPUS}${path}`));

/** A page with a remote image, a remote link and a remote style sheet, so that a stage that follows a URL shows it. */
const REMOTE_PAGE = [
  "<html><head>",
  '<link rel="stylesheet" href="http://127.0.0.1:9/page.css">',
  "</head><body>",
  '<p>text <a href="http://127.0.0.1:9/page">a link</a></p>',
  '<img src="http://127.0.0.1:9/image.png" alt="remote">',
  "</body></html>",
].join("\n");

/** A document with a remote image, a remote link, raw HTML with a remote image and a diagram block with an image attribute. */
const REMOTE_DOCUMENT = [
  "# Title",
  "",
  "![remote](http://127.0.0.1:9/image.png) and [a link](http://127.0.0.1:9/page)",
  "",
  '<img src="http://127.0.0.1:9/raw.png">',
  "",
  "```dot",
  'digraph { a [image="http://127.0.0.1:9/node.png"] }',
  "```",
].join("\n");

/** A notebook whose Markdown cell, raw cell and outputs name remote addresses. The stage must request none of them. */
const REMOTE_NOTEBOOK = JSON.stringify({
  nbformat: 4,
  metadata: {},
  cells: [
    { cell_type: "markdown", source: REMOTE_DOCUMENT },
    { cell_type: "raw", source: '<img src="http://127.0.0.1:9/raw.png">' },
    {
      cell_type: "code",
      source: "x",
      outputs: [
        { output_type: "display_data", data: { "text/html": '<img src="http://127.0.0.1:9/html.png">', "image/svg+xml": '<svg xmlns="http://www.w3.org/2000/svg"><image href="http://127.0.0.1:9/svg.png"/></svg>' } },
        { output_type: "display_data", data: { "text/latex": "$\\href{http://127.0.0.1:9/math}{x}$" } },
      ],
    },
  ],
});

/** One sample for each input type that the check covers. Each sample is a corpus file or a short source. */
const SAMPLES: Record<string, () => string | Uint8Array> = {
  dot: () => text("dot/basic.dot"),
  mermaid: () => text("mermaid/class-inheritance.mmd"),
  math: () => "\\frac{a+b}{c-d}",
  tikz: () => text("tikz/preamble-bare.tex"),
  plot: () => text("plot/line.json"),
  csv: () => text("csv/quotes.csv"),
  tsv: () => text("tsv/plain.tsv"),
  jcamp: () => text("jcamp/infrared-difdup.jdx"),
  smiles: () => text("smiles/caffeine.smiles"),
  mol: () => text("mol/ethanol.mol"),
  sdf: () => text("sdf/three.sdf"),
  sysml: () => text("sysml/bdd-vehicle.sysml"),
  wavedrom: () => text("wavedrom/spi-read.json"),
  vcd: () => text("vcd/vectors.vcd"),
  bpmn: () => text("bpmn/order.bpmn"),
  scxml: () => text("scxml/nested.scxml"),
  cmmn: () => text("cmmn/claim.cmmn"),
  modelica: () => text("modelica/skipped.mo"),
  touchstone: () => text("touchstone/filter-ma.snp"),
  newick: () => text("newick/lengths.nwk"),
  dmn: () => text("dmn/loan.dmn"),
  mathml: () => text("mathml/scripts.mml"),
  graphml: () => text("graphml/directed.graphml"),
  gexf: () => text("gexf/directed.gexf"),
  geojson: () => text("geojson/styles.geojson"),
  wkt: () => text("wkt/collection.wkt"),
  // The GPX source holds two link elements and a schema address. The engine follows none of them.
  gpx: () => text("gpx/mixed.gpx"),
  dxf: () => text("dxf/plate.dxf"),
  step: () => bytes("mesh/red_cube_blue_cylinder.step"),
  iges: () => bytes("mesh/cube-10x10mm.igs"),
  brep: () => bytes("mesh/cylinder1.brep"),
  stl: () => bytes("stl/box-ascii.stl"),
  glb: () => bytes("glb/two-nodes.glb"),
  obj: () => text("obj/quads-groups.obj"),
  "3mf": () => bytes("3mf/assembly-inch.3mf"),
  usda: () => text("usda/nested-transforms.usda"),
  usdc: () => bytes("usdc/box-quads.usdc"),
  usdz: () => bytes("usdz/with-texture.usdz"),
  fits: () => bytes("fits/tables.fits"),
  cdf: () => bytes("cdf/scalar.cdf"),
  ply: () => bytes("ply/tetrahedron.ply"),
  las: () => bytes("las/tile.las"),
  dicom: () => bytes("dicom/grey.dcm"),
  hdf5: () => bytes("hdf5/v1.h5"),
  netcdf4: () => bytes("hdf5/example.nc"),
  netcdf: () => bytes("netcdf/classic1.nc"),
  cad: () => text("cad/plate-bore.json"),
  xyz: () => text("molecule/water.xyz"),
  pdb: () => text("molecule/peptide.pdb"),
  cif: () => text("molecule/nacl.cif"),
  html: () => REMOTE_PAGE,
  markdown: () => REMOTE_DOCUMENT,
  mdz: () => writeMdz(REMOTE_DOCUMENT),
  ipynb: () => REMOTE_NOTEBOOK,
  lean: () => 'import Std\ndef url := "http://127.0.0.1:9/lean"',
  yaml: () => 'url: "http://127.0.0.1:9/yaml"',
};

/**
 * The reason why a pair has no check here, or undefined when it has one. A pair of the browser stage starts a
 * browser: its egress has its own gates. The TeX stage can download bundles. The model stage only stores the TikZ text.
 */
function exclusion(pair: PairSpec): string | undefined {
  if (pair.stage === "browser") {
    return "the browser stage starts a browser process; test/integration/browser-egress.test.ts and the browser gates cover its egress";
  }
  if (pair.stage === "tex") {
    return "the TeX stage downloads its bundles under allowNetwork tex-bundles; test/unit/tex-bundle-download.test.ts counts the requests";
  }
  return undefined;
}

/** The request that one pair renders. The sample comes from the input type. */
function jobOf(pair: PairSpec, options: Record<string, unknown> = {}): WorkerJob["request"] {
  const sample = SAMPLES[pair.type];
  if (sample === undefined) throw new Error(`no sample for the input type ${pair.type}`);
  return {
    type: pair.type,
    format: pair.format,
    source: sample(),
    // A figure of a CDF file needs the option y.
    options: pair.type === "cdf" && pair.format !== "json" ? { y: "density", ...options } : options,
    settings: testSettings({ allowNetwork: "none", assetsUrl: ASSETS }),
  };
}

type Backend = { render(request: WorkerJob["request"]): Promise<BackendOutput> };

/** Runs one backend render in this thread with the guard in place. Returns the attempts and the output. */
async function renderGuarded(run: () => Promise<BackendOutput>): Promise<{ attempts: string[]; output: BackendOutput }> {
  const attempts: string[] = [];
  const restore = blockNetwork(attempts);
  try {
    const output = await run();
    return { attempts, output };
  } finally {
    restore();
  }
}

async function backendOf(pair: PairSpec): Promise<Backend> {
  const entry = DEFAULT_REGISTRY[registryKey(pair.type, pair.format)];
  if (entry === undefined) throw new Error(`the registry has no backend for ${pair.type} to ${pair.format}`);
  return (await import(entry.moduleUrl)) as Backend;
}

describe("the check itself", () => {
  test("control: a render that calls fetch is recorded, so a silent pass is not the guard failing to see", async () => {
    const { attempts } = await renderGuarded(async () => {
      await fetch("http://127.0.0.1:9/").catch(() => undefined);
      return { bytes: new Uint8Array(), warnings: [] };
    });
    expect(attempts).toEqual(["fetch http://127.0.0.1:9/"]);
  });

  test("every input type of a covered pair has a sample, and no sample is for an unknown type", () => {
    const covered = new Set(PAIRS.filter((p) => exclusion(p) === undefined).map((p) => p.type));
    expect([...covered].map(String).sort()).toEqual(Object.keys(SAMPLES).sort());
  });

  test("an excluded pair uses the browser or TeX stage, and it gives its reason", () => {
    const excluded = PAIRS.filter((p) => exclusion(p) !== undefined);
    expect(excluded.length).toBeGreaterThan(0);
    for (const pair of excluded) {
      expect(pair.stage === "browser" || (pair.type === "tikz" && pair.stage === "tex")).toBe(true);
      expect(exclusion(pair)).toMatch(/\.test\.ts|browser gates/);
    }
  });
});

describe("a stage with allowNetwork none opens no connection", () => {
  for (const pair of PAIRS) {
    if (exclusion(pair) !== undefined) continue;
    test(`${pair.type} to ${pair.format} (${pair.stage})`, async () => {
      const backend = await backendOf(pair);
      const { attempts, output } = await renderGuarded(() => backend.render(jobOf(pair)));
      expect(attempts).toEqual([]);
      expect(output.bytes.byteLength).toBeGreaterThan(0);
    }, 120000);
  }

  for (const format of ["md", "mdz"] as const) {
    test(`html to ${format} with downloadImages true and allowNetwork none keeps the remote URL and fetches nothing`, async () => {
      const pair = PAIRS.find((p) => p.type === "html" && p.format === format);
      if (pair === undefined) throw new Error(`the pair html to ${format} is missing`);
      const backend = await backendOf(pair);
      const { attempts, output } = await renderGuarded(() => backend.render(jobOf(pair, { downloadImages: true })));
      expect(attempts).toEqual([]);
      const markdown = format === "mdz" ? readMdz(output.bytes).markdown : new TextDecoder().decode(output.bytes);
      expect(markdown).toContain("http\\://127.0.0.1:9/image.png");
      expect((output.warnings ?? []).some((w) => w.includes("the network rule does not allow images"))).toBe(true);
    });
  }
});
