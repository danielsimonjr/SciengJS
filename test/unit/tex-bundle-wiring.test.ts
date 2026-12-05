// The render of the public call opens the bundle service of the parent, gives its port to the render worker, and ends it.
import { afterAll, describe, expect, test } from "bun:test";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { MessageChannel } from "node:worker_threads";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { renderWithRegistry } from "../../src/core.ts";
import { DEFAULT_REGISTRY, type Registry } from "../../src/registry.ts";
import { serveBundles, type BundleLoader, type BundleService } from "../../src/tex/bundles.ts";
import { loadExtra } from "../../src/tex/stage.ts";
import { testSettings } from "../support/settings.ts";
import type { BundleName } from "../../src/tex/detect.ts";
import { rejectionOf } from "../support/rejections.ts";
import { ISOLATED_CONFIG_DEPS } from "../support/test-registry.ts";

const STUB = pathToFileURL(fileURLToPath(new URL("../support/stubs/stub-bundles.ts", import.meta.url))).href;
const decode = (b: Uint8Array): unknown => JSON.parse(new TextDecoder().decode(b));

/** A registry whose entry opens a counted service. A loader that waits for `open` serves every bundle except `color`. */
function countedRegistry(): { registry: Registry; calls: BundleName[]; opened: () => number; closed: () => number; open: () => void } {
  const calls: BundleName[] = [];
  let opened = 0;
  let closed = 0;
  let open!: () => void;
  const gate = new Promise<void>((resolve) => {
    open = resolve;
  });
  const load: BundleLoader = async (_settings, name) => {
    calls.push(name);
    if (name !== "color") await gate;
    return new Map([[`${name}.tex`, new Uint8Array([1])]]);
  };
  const registry: Registry = {
    "dot:svg": {
      backend: "test/bundles",
      moduleUrl: STUB,
      serve: (settings): BundleService => {
        opened += 1;
        const service = serveBundles(settings, load);
        return {
          port: service.port,
          close: () => {
            closed += 1;
            service.close();
          },
        };
      },
    },
  };
  return { registry, calls, opened: () => opened, closed: () => closed, open };
}

const servers: Server[] = [];
afterAll(async () => {
  for (const s of servers) await new Promise<void>((resolve) => s.close(() => resolve()));
});

/** A loopback listener that counts the calls to it and runs `onCall` after each one. */
async function pingServer(onCall: (count: number) => void): Promise<string> {
  let count = 0;
  const server = createServer((_req, res) => {
    count += 1;
    res.end("ok");
    onCall(count);
  });
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
}

describe("the bundle service of a render", () => {
  test("the registry opens a service for each tikz pair", () => {
    for (const key of ["tikz:svg", "tikz:png", "tikz:pdf"]) expect(typeof DEFAULT_REGISTRY[key]!.serve).toBe("function");
    expect(DEFAULT_REGISTRY["dot:svg"]!.serve).toBeUndefined();
  });

  test("three renders at the same time load the extra bundle once, and each service ends with its render", async () => {
    const { registry, calls, opened, closed, open } = countedRegistry();
    const renders = 3;
    // Each worker has sent its request for the bundle before it calls the URL, so the gate opens when every worker has asked.
    const url = await pingServer((count) => {
      if (count === renders) open();
    });
    const settled = await Promise.allSettled(
      Array.from({ length: renders }, () => renderWithRegistry({ type: "dot", format: "svg", source: `ping ${url}` }, {}, registry, ISOLATED_CONFIG_DEPS)),
    );
    expect(settled.map((s) => s.status)).toEqual(["fulfilled", "fulfilled", "fulfilled"]);
    for (const s of settled) expect(decode((s as PromiseFulfilledResult<{ bytes: Uint8Array }>).value.bytes)).toEqual(["math.tex"]);
    expect(calls.filter((n) => n === "math")).toEqual(["math"]);
    expect(opened()).toBe(renders);
    expect(closed()).toBe(renders);
  });

  test("a render that fails ends its service too", async () => {
    const { registry, closed, open } = countedRegistry();
    open();
    const err = await rejectionOf(renderWithRegistry({ type: "dot", format: "svg", source: "throw" }, {}, registry, ISOLATED_CONFIG_DEPS));
    expect(err.code).toBe("E_INTERNAL");
    expect(closed()).toBe(1);
  });

  test("an entry with no service gives the worker no port", async () => {
    const registry: Registry = { "dot:svg": { backend: "test/bundles", moduleUrl: STUB } };
    const out = await renderWithRegistry({ type: "dot", format: "svg", source: "x" }, {}, registry, ISOLATED_CONFIG_DEPS);
    expect(decode(out.bytes)).toBeNull();
  });
});

describe("the extra bundles of a source in the tex stage", () => {
  /** A port with a service behind it that records each request and answers with one file for each name. */
  function recordingService(): { port: import("node:worker_threads").MessagePort; requests: unknown[] } {
    const { port1, port2 } = new MessageChannel();
    const requests: unknown[] = [];
    port1.on("message", (m: { id: number; names: string[] }) => {
      requests.push(m.names);
      port1.postMessage({ id: m.id, files: new Map(m.names.map((n) => [n, new Map([[`${n}.tex`, new Uint8Array([1])]])])) });
    });
    return { port: port2, requests };
  }

  test("with a service port the worker asks the service, once, and loads nothing itself", async () => {
    const { port, requests } = recordingService();
    try {
      const got = await loadExtra(["math", "tikzlibs"], testSettings({ allowNetwork: "none" }), port).catch((e: unknown) => e);
      expect(got).toBeInstanceOf(Map);
      expect(requests).toEqual([["math", "tikzlibs"]]);
      expect([...(got as Map<string, unknown>).keys()]).toEqual(["math", "tikzlibs"]);
    } finally {
      port.close();
    }
  });

  test("a source with no extra bundle sends no request", async () => {
    const { port, requests } = recordingService();
    try {
      const got = await loadExtra([], testSettings({ allowNetwork: "none" }), port);
      expect(got.size).toBe(0);
      // A request would reach the service before this check: the port delivers in order and the service answers each one.
      await new Promise((resolve) => setImmediate(resolve));
      expect(requests).toEqual([]);
    } finally {
      port.close();
    }
  });

  test("with no port this thread loads, and the cache that does not hold the bundle rejects", async () => {
    const err = await rejectionOf(loadExtra(["math"], testSettings({ allowNetwork: "none", cacheDir: path.join(tmpdir(), "scieng-no-such-cache") }), undefined));
    expect(err.code).toBe("E_STAGE_MISSING");
  });
});
