import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { limitError, RenderError } from "../../src/errors.ts";
import { errorDiagnostic, returnedError } from "../../src/diagnostics.ts";
import { checkWithDeps, renderWithRegistry } from "../../src/core.ts";
import { ISOLATED_CONFIG_DEPS, renderIsolated, TEST_REGISTRY } from "../support/test-registry.ts";
import { LIMITS, modelHeapMb, modelLimits } from "../../src/limits.ts";
import { runInWorker } from "../../src/worker/run.ts";
import { testSettings } from "../support/settings.ts";

test("a limit id survives a diagnostic and a cut of the message", () => {
  const err = new RenderError("E_LIMIT", "x".repeat(3000), { limit: "maxArrayElements", line: 3, column: 5 });
  expect(returnedError(err).message.length).toBeLessThan(3000);
  expect(errorDiagnostic(returnedError(err))).toMatchObject({ code: "E_LIMIT", limit: "maxArrayElements", line: 3, column: 5 });
  expect(errorDiagnostic(new RenderError("E_INPUT", "bad"))).not.toHaveProperty("limit");
});

test("a source size violation has the same id through check and render", async () => {
  const source = "abcd";
  const settings = { maxSourceBytes: 3 };
  const expected = { code: "E_LIMIT", limit: "maxSourceBytes" };
  const result = await checkWithDeps({ type: "dot", source }, settings, ISOLATED_CONFIG_DEPS);
  expect(result.diagnostics[0]).toMatchObject(expected);
  await expect(renderWithRegistry({ type: "dot", format: "svg", source }, settings, TEST_REGISTRY, ISOLATED_CONFIG_DEPS)).rejects.toMatchObject(expected);
});

test("limit ids distinguish fixed bounds, configuration keys and old call sites", () => {
  expect(Object.hasOwn(LIMITS, "unregistered")).toBe(false);
  expect(LIMITS.maxJsonDepth).toMatchObject({ default: 32768, key: null });
  for (const [key, value] of Object.entries(modelLimits())) {
    expect(LIMITS[key as keyof typeof LIMITS]).toMatchObject({ key, default: value });
  }
  expect(limitError("maxArrayRank", "too many axes").limit).toBe("maxArrayRank");
  // @ts-expect-error A limit error requires an id.
  if (false) new RenderError("E_LIMIT", "missing id");
  // @ts-expect-error The registry has no such id.
  if (false) new RenderError("E_LIMIT", "unknown id", { limit: "typo" });
});

test("the explicit keys admit only positive safe integers in range", () => {
  for (const key of Object.keys(modelLimits())) {
    for (const value of [0, -1, NaN, Infinity, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
      expect(() => modelLimits({ [key]: value })).toThrow(expect.objectContaining({ code: "E_CONFIG" }));
    }
  }
  for (const key of ["maxJsonDepth", "maxFromLinks", "maxArrayRank", "__proto__", "constructor", "toString", "maxTypo"]) {
    expect(() => modelLimits({ [key]: 1 })).toThrow(expect.objectContaining({ code: "E_CONFIG" }));
  }
  const custom = { maxModelDepth: 1024, maxChunks: 2 ** 24, maxArrayElements: Number.MAX_SAFE_INTEGER };
  expect(modelLimits(custom)).toMatchObject(custom);
  expect(() => modelLimits({ maxModelDepth: 1025 })).toThrow(expect.objectContaining({ code: "E_CONFIG" }));
  expect(() => modelLimits({ maxChunks: 2 ** 24 + 1 })).toThrow(expect.objectContaining({ code: "E_CONFIG" }));
});

test("a model reserves its array memory before starting a worker", () => {
  const mib = 2 ** 20;
  expect(() => modelHeapMb(21)).not.toThrow();
  expect(() => modelHeapMb(20, 4 * mib)).not.toThrow();
  for (let mb = 16; mb <= 2048; mb++) {
    const expected = mb - Math.floor(mb / 4);
    if (expected < 16) {
      expect(() => modelHeapMb(mb)).toThrow(expect.objectContaining({ code: "E_LIMIT", limit: "maxMemoryMb" }));
    } else {
      expect(modelHeapMb(mb)).toBe(expected);
      expect(modelLimits({}, mb).maxArrayBytes).toBe((mb - expected) * mib);
    }
  }
  expect(modelHeapMb(20, mib + 1)).toBe(18);
  expect(modelHeapMb(20, 4 * mib)).toBe(16);
  for (const bytes of [mib - 1, 4 * mib + 1]) {
    expect(() => modelHeapMb(20, bytes)).toThrow(expect.objectContaining({ code: "E_CONFIG" }));
  }
});

test("the worker reserves arrays only for a model and keeps the WebAssembly budget separate", async () => {
  const job = {
    moduleUrl: TEST_REGISTRY["dot:svg"]!.moduleUrl,
    backend: "test/model",
    request: { type: "dot" as const, format: "svg" as const, source: "ok", options: {}, settings: testSettings() },
  };
  for (const [maxMemoryMb, expected] of [[16, 0], [20, 0], [24, 18], [512, 384], [514, 386], [2048, 1536]]) {
    let heap = 0;
    let wasm: number | undefined;
    const attempt = runInWorker(job, {
      timeoutMs: 5000, maxMemoryMb, model: {},
      createWorker(_url, data, bound) {
        heap = bound;
        wasm = data.maxMemoryMb;
        throw new Error("stop before creation");
      },
    });
    await expect(attempt).rejects.toMatchObject(expected ? { code: "E_INTERNAL" } : { code: "E_LIMIT", limit: "maxMemoryMb" });
    expect(heap).toBe(expected);
    expect(wasm).toBe(expected ? maxMemoryMb : undefined);
  }
});
test("an error from a worker has the same id in render and check", async () => {
  const source = "abcd";
  const settings = { maxMathChars: 3 };
  const expected = { code: "E_LIMIT", limit: "maxMathChars" };
  const result = await checkWithDeps({ type: "math", source }, settings, ISOLATED_CONFIG_DEPS);
  expect(result.diagnostics[0]).toMatchObject(expected);
  await expect(renderIsolated({ type: "math", format: "svg", source }, settings)).rejects.toMatchObject(expected);
});

test("the list of native sites without a limit id has no new entries", () => {
  const root = fileURLToPath(new URL("../../src/", import.meta.url));
  const sites: string[] = [];
  const files = readdirSync(root, { recursive: true, encoding: "utf8" }).map(p => p.replaceAll("\\", "/")).sort();
  for (const file of files) {
    if (!file.endsWith(".ts")) continue;
    for (const line of readFileSync(root + file, "utf8").split(/\r?\n/)) {
      if (/\bunregistered\b/.test(line)) sites.push(file + ": " + line.trim());
    }
  }
  expect(sites).toEqual(JSON.parse(readFileSync(new URL("../model/unregistered.json", import.meta.url), "utf8")));
});

test("the model worker checks and passes on every limit override", async () => {
  const job = {
    moduleUrl: TEST_REGISTRY["dot:svg"]!.moduleUrl,
    backend: "test/model",
    request: { type: "dot" as const, format: "svg" as const, source: "ok", options: {}, settings: testSettings() },
  };
  let seen: number | undefined;
  for (const maxStringBytes of [0, 50]) {
    const attempt = runInWorker(job, {
      timeoutMs: 5000, maxMemoryMb: 100, model: { maxStringBytes },
      createWorker(_url, data) {
        seen = data.request.settings.model?.maxStringBytes;
        throw new Error("stop before creation");
      },
    });
    await expect(attempt).rejects.toMatchObject({ code: maxStringBytes ? "E_INTERNAL" : "E_CONFIG" });
    expect(seen).toBe(maxStringBytes || undefined);
  }
});

test("the model worker validates a container within the heap budget in a separate process", () => {
  const script = fileURLToPath(new URL("../model/limits-child.ts", import.meta.url));
  const result = spawnSync(process.execPath, [script], { stdio: "inherit", timeout: 60000 });
  expect(result.status).toBe(0);
}, 75000);

test("a model that exceeds the byte budget starts no worker", async () => {
  const model = {maxModelBytes:3,maxArrayBytes:2 ** 20};
  for (const [source,limit] of [["éé","maxModelBytes"],[new Uint8Array(2 ** 20 + 1),"maxArrayBytes"]] as const) {
    let started = false;
    const result = runInWorker({
      moduleUrl:TEST_REGISTRY["dot:svg"]!.moduleUrl, backend:"test/model",
      request:{type:"dot",format:"svg",source,options:{},settings:testSettings()},
    }, {
      timeoutMs:1000, maxMemoryMb:24, model,
      createWorker() { started = true; throw new Error("worker must not start"); },
    });
    await expect(result).rejects.toMatchObject({code:"E_LIMIT",limit});
    expect(started).toBe(false);
  }
});
