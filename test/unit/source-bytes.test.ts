import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import * as core from "../../src/core.ts";
import { checkWithDeps, renderAllWithRegistry, renderWithRegistry } from "../../src/core.ts";
import type { Registry } from "../../src/registry.ts";
import { ISOLATED_CONFIG_DEPS, renderIsolated } from "../support/test-registry.ts";

const STUB_URL = new URL("../support/stubs/stub-bytes.ts", import.meta.url).href;
const STUB_REGISTRY: Registry = { "stl:glb": { backend: "test/bytes", moduleUrl: STUB_URL } };

/** The 32 bytes of a test source: 1 to 32. */
const BYTES = Array.from({ length: 32 }, (_, i) => i + 1);

/** The report of the stub for a source of BYTES that the worker got as a view of its own ArrayBuffer. */
const OWN = { kind: "bytes", length: 32, offset: 0, buffer: 32, shared: false, bytes: BYTES };

/** A view of BYTES at the offset 1000 of a buffer of 1 MiB. */
function viewOfLargeBuffer(): Uint8Array {
  const view = new Uint8Array(1024 * 1024).subarray(1000, 1032);
  view.set(BYTES);
  return view;
}

/** A view of BYTES on a SharedArrayBuffer, with `offset` bytes before it and `spare` bytes after it. */
function sharedView(offset: number, spare: number): Uint8Array {
  const view = new Uint8Array(new SharedArrayBuffer(offset + 32 + spare), offset, 32);
  view.set(BYTES);
  return view;
}

/** The report of the stub after a render through the stub registry. */
async function rendered(source: Uint8Array): Promise<unknown> {
  const out = await renderWithRegistry({ type: "stl", format: "glb", source }, {}, STUB_REGISTRY, ISOLATED_CONFIG_DEPS);
  return JSON.parse(new TextDecoder().decode(out.bytes));
}

/** The report of the stub after a check through the stub module. */
async function checked(source: Uint8Array): Promise<unknown> {
  const out = await checkWithDeps({ type: "fits", source }, {}, ISOLATED_CONFIG_DEPS, STUB_URL);
  return JSON.parse(out.diagnostics[0]!.message);
}

describe("the source bytes that go to a worker", () => {
  test("a view that covers all of its ArrayBuffer is not copied", () => {
    const whole = new Uint8Array(BYTES);
    expect(core.ownSource(whole)).toBe(whole);
    const text = "digraph {}";
    expect(core.ownSource(text)).toBe(text);
  });

  test("a view at an offset, a short view and a view on a SharedArrayBuffer become a copy of their own bytes", () => {
    // A view at an offset ends at the end of its buffer, so only its offset differs from a whole view.
    const atOffset = new Uint8Array(40).subarray(8, 40);
    const short = new Uint8Array(64).subarray(0, 32);
    for (const view of [atOffset, short, sharedView(0, 0), sharedView(16, 16)]) {
      view.set(BYTES);
      const own = core.ownSource(view) as Uint8Array;
      expect(own).not.toBe(view);
      expect([own.constructor, own.buffer instanceof ArrayBuffer, own.byteOffset, own.buffer.byteLength, [...own]]).toEqual([Uint8Array, true, 0, 32, BYTES]);
    }
  });

  test("a Buffer in a larger buffer becomes a Uint8Array of its own bytes", () => {
    // Node gives a small Buffer.from a part of a pool of 8 KiB. The test makes that shape on each runtime.
    const pooled = Buffer.from(new ArrayBuffer(8192), 8, 3);
    pooled.set([97, 98, 99]);
    const own = core.ownSource(pooled) as Uint8Array;
    expect([own.constructor, own.byteOffset, own.buffer.byteLength, [...own]]).toEqual([Uint8Array, 0, 3, [97, 98, 99]]);
  });

  test("render sends a small view of a large buffer as a buffer of the size of the view", async () => {
    expect(await rendered(viewOfLargeBuffer())).toEqual(OWN);
  });

  test("render sends a view on a SharedArrayBuffer as a copy, not as shared memory", async () => {
    expect(await rendered(sharedView(0, 0))).toEqual(OWN);
    expect(await rendered(sharedView(16, 16))).toEqual(OWN);
  });

  test("renderAll sends each view as a buffer of its own", async () => {
    const out = await renderAllWithRegistry(
      [viewOfLargeBuffer(), sharedView(0, 0), sharedView(16, 16), new Uint8Array(BYTES)].map((source) => ({ type: "stl" as const, format: "glb" as const, source })),
      {},
      STUB_REGISTRY,
      ISOLATED_CONFIG_DEPS,
    );
    expect(out.map((item) => (item.ok ? JSON.parse(new TextDecoder().decode(item.result.bytes)) : item.error.message))).toEqual([OWN, OWN, OWN, OWN]);
  });

  test("check sends a view of a large buffer and a shared view as buffers of their own", async () => {
    expect(await checked(viewOfLargeBuffer())).toEqual(OWN);
    expect(await checked(sharedView(0, 0))).toEqual(OWN);
    expect(await checked(sharedView(16, 16))).toEqual(OWN);
  });

  test("the result of a render and of a check does not change for a view", async () => {
    const file = new Uint8Array(readFileSync(new URL("../corpus/fits/bitpix16.fits", import.meta.url)));
    const inLarge = new Uint8Array(file.byteLength + 4096).subarray(2048, 2048 + file.byteLength);
    inLarge.set(file);
    const shared = new Uint8Array(new SharedArrayBuffer(file.byteLength + 8), 8, file.byteLength);
    shared.set(file);
    const results = await Promise.all([file, inLarge, shared].map((source) => renderIsolated({ type: "fits", format: "png", source })));
    expect(results[1]!.bytes).toEqual(results[0]!.bytes);
    expect(results[2]!.bytes).toEqual(results[0]!.bytes);
    const checks = await Promise.all([file, inLarge, shared].map((source) => checkWithDeps({ type: "fits", source }, {}, ISOLATED_CONFIG_DEPS)));
    expect(checks[1]).toEqual(checks[0]!);
    expect(checks[2]).toEqual(checks[0]!);
  });
});
