import { afterAll, describe, expect, test, setDefaultTimeout } from "bun:test";
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { renderWithRegistry } from "../../src/core.ts";
import { DEFAULT_REGISTRY } from "../../src/registry.ts";
import { FOURJS_MODULES } from "../../src/browser/pinned.ts";
import { jsonForScript, viewerPageHtml } from "../../src/mesh/viewer.ts";
import { pinnedFourJS } from "../../src/mesh/pinned-fourjs.ts";
import { ISOLATED_CONFIG_DEPS } from "../support/test-registry.ts";
import { makeScratch, makeFourJSAssetsFolder, removeScratch } from "../support/assets-fixture.ts";
import { readGlb } from "../support/glb-reader.ts";
import { LIMITS } from "../support/limits.ts";

// The limit of each test of this file, in milliseconds. Each render builds a solid in a fresh worker. The longest test took 1.0 s alone and 48.6 s beside 48 busy loops on 12 cores. The bun default of 5 s is less than the loaded time.
setDefaultTimeout(LIMITS.heavyFileDefaultMs);

const CORPUS = fileURLToPath(new URL("../corpus/mesh/", import.meta.url));
// The build fills assets/, and the tests can run before the build. So the tests copy the pinned files from the installed package.
const SCRATCH = makeScratch("sciengjs-viewer-");
const ASSETS = makeFourJSAssetsFolder(SCRATCH);
afterAll(() => removeScratch(SCRATCH));
const STEP = new Uint8Array(readFileSync(CORPUS + "red_cube_blue_cylinder.step"));
const IGES = new Uint8Array(readFileSync(CORPUS + "cube-10x10mm.igs"));
const BREP = new Uint8Array(readFileSync(CORPUS + "cylinder1.brep"));

const renderHtml = async (type: "step" | "iges" | "brep", source: Uint8Array): Promise<string> => {
  const result = await renderWithRegistry({ type, source, format: "html" }, {}, DEFAULT_REGISTRY, ISOLATED_CONFIG_DEPS);
  expect(result.mime).toBe("text/html; charset=utf-8");
  return new TextDecoder().decode(result.bytes);
};

/** The glb that the page embeds, decoded from its base64 text. */
function embeddedGlb(html: string): Uint8Array {
  const match = /const GLB_BASE64 = "([A-Za-z0-9+/=]+)";/.exec(html);
  expect(match).not.toBeNull();
  return new Uint8Array(Buffer.from(match![1]!, "base64"));
}

describe("the JSON of a script element", () => {
  test("escapes each < as the six characters backslash, u, 0, 0, 3, c, and the JSON still reads back as the value", () => {
    const value = { imports: { fourjs: "https://x.test/a</script><script>alert(1)</script>.js" }, "<": ["<!--", "<"] };
    const text = jsonForScript(value);
    expect(text).not.toContain("<");
    expect(text).toContain(String.fromCharCode(92) + "u003c/script>");
    expect(text.split(String.fromCharCode(92) + "u003c").length - 1).toBe(6);
    expect(JSON.parse(text)).toEqual(value);
  });

  test("the import map of a page is written with it", async () => {
    const html = viewerPageHtml(new Uint8Array([1, 2, 3]));
    const map = /<script type="importmap">([\s\S]*?)<\/script>/.exec(html)![1]!;
    expect(map).toBe(jsonForScript(JSON.parse(map)));
    expect(JSON.parse(map).imports["fourjs/matrix4.js"]).toContain("/dist/matrix4.js");
  });
});

describe("mesh to html", () => {
  test("the registry holds the html and png pairs of step, iges and brep, and each module file exists", () => {
    for (const type of ["step", "iges", "brep"]) {
      for (const format of ["html", "png"]) {
        const entry = DEFAULT_REGISTRY[`${type}:${format}`];
        expect(entry).toBeDefined();
        expect(existsSync(fileURLToPath(entry!.moduleUrl))).toBe(true);
      }
    }
  });

  for (const [type, source] of [["step", STEP], ["iges", IGES], ["brep", BREP]] as const) {
    test(`${type} renders to a viewer page with the pinned modules and an embedded glb`, async () => {
      const html = await renderHtml(type, source);
      expect(html.startsWith("<!DOCTYPE html>")).toBe(true);
      const doc = readGlb(embeddedGlb(html));
      expect(doc.primitives.length).toBeGreaterThan(0);
      for (const m of FOURJS_MODULES) {
        expect(html).toContain(`<link rel="modulepreload" href="${m.url}" integrity="${m.sri}" crossorigin="anonymous">`);
      }
    }, 60000);
  }

  test("the import map names the pinned fourJS modules and holds one integrity value per pinned module", async () => {
    const html = await renderHtml("brep", BREP);
    const map = JSON.parse(/<script type="importmap">(.*?)<\/script>/.exec(html)![1]!) as {
      imports: Record<string, string>;
      integrity: Record<string, string>;
    };
    expect(map.imports).toEqual(Object.fromEntries(FOURJS_MODULES.map((m) => [m.path.replace("dist/", "fourjs/"), m.url])));
    expect(Object.keys(map.integrity).sort()).toEqual(FOURJS_MODULES.map((m) => m.url).sort());
    for (const m of FOURJS_MODULES) expect(map.integrity[m.url]).toBe(m.sri);
  }, 60000);

  test("the only URLs in the page are the pinned modules", async () => {
    const html = await renderHtml("step", STEP);
    const urls = new Set(html.match(/https?:\/\/[^"'\s<>)]+/g) ?? []);
    const allowed = new Set(FOURJS_MODULES.map((m) => m.url));
    expect([...urls].filter((u) => !allowed.has(u))).toEqual([]);
  }, 60000);

  test("the embedded glb keeps the face colours as materials", async () => {
    const doc = readGlb(embeddedGlb(await renderHtml("step", STEP)));
    const colours = doc.materials.map((m) => m.baseColorFactor.slice(0, 3).map((v) => Math.round(v * 100) / 100).join(","));
    // The red cube and the blue cylinder: one material is red-dominant and one is blue-dominant.
    const parsed = colours.map((c) => c.split(",").map(Number) as [number, number, number]);
    expect(parsed.some(([r, g, b]) => r > g && r > b)).toBe(true);
    expect(parsed.some(([r, g, b]) => b > r && b > g)).toBe(true);
  }, 60000);

  test("the page has the orbit, section plane and exploded view code, and a title with markup is escaped", () => {
    const html = viewerPageHtml(new Uint8Array([1, 2, 3, 4]), { title: "<b>&" });
    expect(html).toContain("<title>&lt;b&gt;&amp;</title>");
    for (const word of ["OrbitControls", "clippingPlanes", "setExplode", "setSection", "sciengjs-controls"]) {
      expect(html).toContain(word);
    }
  });

  test("the png page hides the panel", () => {
    expect(viewerPageHtml(new Uint8Array(4), { controls: false })).toContain("const SHOW_CONTROLS = false;");
    expect(viewerPageHtml(new Uint8Array(4))).toContain("const SHOW_CONTROLS = true;");
  });

  test("an option that the glb render does not take rejects with E_INPUT", async () => {
    const result = renderWithRegistry({ type: "brep", source: BREP, format: "html", options: { width: 10 } }, {}, DEFAULT_REGISTRY, ISOLATED_CONFIG_DEPS);
    await expect(result).rejects.toMatchObject({ code: "E_INPUT" });
  }, 60000);
});

describe("the pinned fourJS Math files in the assets folder", () => {
  test("pinnedFourJS returns every pinned URL with the bytes of its file", () => {
    const map = pinnedFourJS(ASSETS);
    expect([...map.keys()]).toEqual(FOURJS_MODULES.map((m) => m.url));
  }, 60000);

  test("a missing file rejects with E_STAGE_MISSING", () => {
    const dir = mkdtempSync(join(tmpdir(), "sciengjs-fourjs-"));
    try {
      expect(() => pinnedFourJS(pathToFileURL(dir).href)).toThrow(expect.objectContaining({ code: "E_STAGE_MISSING" }));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 60000);

  test("a file with other bytes rejects with E_INTEGRITY", () => {
    const dir = mkdtempSync(join(tmpdir(), "sciengjs-fourjs-"));
    try {
      for (const m of FOURJS_MODULES) copyFileSync(fileURLToPath(new URL(m.file, ASSETS)), join(dir, m.file));
      writeFileSync(join(dir, FOURJS_MODULES[1]!.file), "export {};");
      expect(() => pinnedFourJS(pathToFileURL(dir).href)).toThrow(expect.objectContaining({ code: "E_INTEGRITY" }));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 60000);
});
