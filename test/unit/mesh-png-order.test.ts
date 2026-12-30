// The png render checks the pinned fourJS Math assets before it builds the solid. A missing or changed asset is a
// configuration error, and the check costs nothing, so the render finds it first.
import { afterAll, describe, expect, test, setDefaultTimeout } from "bun:test";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { FOURJS_MODULES } from "../../src/browser/pinned.ts";
import { RenderError } from "../../src/errors.ts";
import { render } from "../../src/mesh/backend-png.ts";
import type { CadBuildResult } from "../../src/mesh/cad-build.ts";
import type { WorkerJob } from "../../src/worker/protocol.ts";
import { makeAssetsFolder, makeScratch, makeFourJSAssetsFolder, removeScratch } from "../support/assets-fixture.ts";
import { rejectionOf } from "../support/rejections.ts";
import { testSettings } from "../support/settings.ts";
import { LIMITS } from "../support/limits.ts";

// The limit of each test of this file, in milliseconds. Each render builds a solid in a fresh worker. The longest test took 1.9 s alone and 41.9 s beside 48 busy loops on 12 cores. The bun default of 5 s is less than the loaded time.
setDefaultTimeout(LIMITS.heavyFileDefaultMs);

const root = makeScratch("scieng-png-order-");
afterAll(() => removeScratch(root));

const SOURCE = JSON.stringify({ version: 1, model: { type: "cube", size: 1 } });

/** A request for the cad to png render. The browser path is a real file, so only the asset check can fail. */
function request(assetsUrl: string): WorkerJob["request"] {
  return {
    type: "cad",
    format: "png",
    source: SOURCE,
    options: {},
    settings: testSettings({ assetsUrl, browser: process.execPath }),
  };
}

/** A build function that counts its calls and stops the render with a marker error. */
function spyBuild(): { calls: () => number; deps: { buildCad: () => Promise<CadBuildResult> } } {
  let calls = 0;
  return {
    calls: () => calls,
    deps: {
      buildCad: async () => {
        calls++;
        throw new RenderError("E_INTERNAL", "build reached");
      },
    },
  };
}

describe("the order of the png render", () => {
  test("a missing asset rejects before the solid is built", async () => {
    const empty = makeAssetsFolder(root, "empty", {});
    const spy = spyBuild();
    const err = await rejectionOf(render(request(empty), spy.deps));
    expect(err.code).toBe("E_STAGE_MISSING");
    expect(err.message).toContain(FOURJS_MODULES[0]!.file);
    expect(spy.calls()).toBe(0);
  });

  test("a changed asset rejects with E_INTEGRITY before the solid is built", async () => {
    const folder = join(root, "changed");
    mkdirSync(folder, { recursive: true });
    for (const m of FOURJS_MODULES) writeFileSync(join(folder, m.file), new Uint8Array([1, 2, 3]));
    const spy = spyBuild();
    const err = await rejectionOf(render(request(pathToFileURL(folder).href + "/"), spy.deps));
    expect(err.code).toBe("E_INTEGRITY");
    expect(spy.calls()).toBe(0);
  });

  test("with the pinned assets in place the solid is built", async () => {
    const assets = makeFourJSAssetsFolder(root);
    const spy = spyBuild();
    const err = await rejectionOf(render(request(assets), spy.deps));
    expect(err.message).toBe("build reached");
    expect(spy.calls()).toBe(1);
  });

  test("a missing browser path rejects before the solid is built", async () => {
    const assets = makeFourJSAssetsFolder(root, "fourjs-assets-b");
    const spy = spyBuild();
    const noBrowser = request(assets);
    noBrowser.settings = testSettings({ assetsUrl: assets, browser: undefined });
    const err = await rejectionOf(render(noBrowser, spy.deps));
    expect(err.code).toBe("E_STAGE_MISSING");
    expect(spy.calls()).toBe(0);
  });
});
