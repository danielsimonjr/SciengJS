// The module script of the viewer page (src/mesh/viewer-script.ts), read as text. The browser tests run the page.
import { describe, expect, test } from "bun:test";
import { VIEWER_SCRIPT } from "../../src/mesh/viewer-script.ts";
import { viewerPageHtml } from "../../src/mesh/viewer.ts";

const MARKERS = ["@@ORBIT@@", "@@GLTF@@", "@@GLB@@", "@@CONTROLS@@"];

describe("VIEWER_SCRIPT", () => {
  test("each marker is in the script one time", () => {
    for (const marker of MARKERS) {
      expect(VIEWER_SCRIPT.split(marker).length - 1).toBe(1);
    }
    expect([...(VIEWER_SCRIPT.match(/@@[A-Z]+@@/g) ?? [])].sort()).toEqual([...MARKERS].sort());
  });

  test("the script names no address: each import is the name three or a marker", () => {
    const imports = [...VIEWER_SCRIPT.matchAll(/\bfrom\s+"([^"]+)"/g)].map((m) => m[1]);
    expect(imports.sort()).toEqual(["@@GLTF@@", "@@ORBIT@@", "three"]);
    expect(VIEWER_SCRIPT).not.toMatch(/https?:|\/\/[a-z]/i);
    expect(VIEWER_SCRIPT).not.toMatch(/\bfetch\(|XMLHttpRequest|WebSocket|\bimport\(/);
  });

  test("the script reports its result in window.__sciengDone and closes no script element", () => {
    expect(VIEWER_SCRIPT).toContain("window.__sciengDone");
    expect(VIEWER_SCRIPT.toLowerCase()).not.toContain("</script");
  });

  test("the script is a module that parses, after the page builder fills the markers", () => {
    const filled = VIEWER_SCRIPT.replace("@@ORBIT@@", "./o.js").replace("@@GLTF@@", "./g.js").replace("@@GLB@@", "AAAA").replace("@@CONTROLS@@", "true");
    const out = new Bun.Transpiler({ loader: "js" }).scan(filled);
    expect(out.imports.map((i) => i.path).sort()).toEqual(["./g.js", "./o.js", "three"]);
  });

  test("the page builder leaves no marker in the page", () => {
    for (const controls of [true, false]) {
      const page = viewerPageHtml(new Uint8Array([1, 2, 3]), { controls });
      expect(page).not.toMatch(/@@[A-Z]+@@/);
      expect(page).toContain('const GLB_BASE64 = "AQID";');
      expect(page).toContain(`const SHOW_CONTROLS = ${controls};`);
    }
  });
});
