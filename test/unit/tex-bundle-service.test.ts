// The parent process loads each extra TeX bundle once for all render workers and hands the files over a message port.
import { afterEach, describe, expect, test } from "bun:test";
import { MessageChannel, type MessagePort } from "node:worker_threads";
import { RenderError } from "../../src/errors.ts";
import { requestBundles, serveBundles, texBundleFiles, type BundleLoader } from "../../src/tex/bundles.ts";
import type { BundleName } from "../../src/tex/detect.ts";
import { rejectionOf } from "../support/rejections.ts";
import { testSettings } from "../support/settings.ts";

/** A deferred value: a test holds a load open and settles it when it chooses. */
function deferred<T>(): { promise: Promise<T>; resolve: (v: T) => void; reject: (e: unknown) => void } {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const files = (name: string): ReadonlyMap<string, Uint8Array> => new Map([[`${name}.tex`, new TextEncoder().encode(name)]]);

/** A loader that counts its calls by bundle name. The bundle `color` loads at once. Any other bundle waits for `open`. */
function gatedLoader(): { load: BundleLoader; calls: BundleName[]; open: () => void } {
  const gate = deferred<void>();
  const calls: BundleName[] = [];
  const load: BundleLoader = async (_settings, name) => {
    calls.push(name);
    if (name !== "color") await gate.promise;
    return files(name);
  };
  return { load, calls, open: () => gate.resolve() };
}

/** The ports that a test opens. Each test closes them. */
const opened: MessagePort[] = [];
afterEach(() => {
  for (const port of opened.splice(0)) port.close();
});
/** Opens the service of one job and returns the port of the worker end. */
function jobPort(load: BundleLoader): MessagePort {
  const { port } = serveBundles(testSettings(), load);
  opened.push(port);
  return port;
}

describe("the bundle service of the parent process", () => {
  test("the workers of many jobs share one load: each request has reached the service before the load ends", async () => {
    const { load, calls, open } = gatedLoader();
    const ports = [jobPort(load), jobPort(load), jobPort(load), jobPort(load)];
    const answers = ports.map((p) => requestBundles(p, ["math"]));
    try {
      // A port delivers in order, so the reply for `color` proves that the request for `math` of the same port has reached the service.
      for (const p of ports) await requestBundles(p, ["color"]);
      expect(calls.filter((n) => n === "math")).toEqual(["math"]);
    } finally {
      // A failed assertion must not leave a load that never ends.
      open();
    }
    for (const answer of answers) {
      const got = await answer;
      expect(new TextDecoder().decode(got.get("math")!.get("math.tex")!)).toBe("math");
    }
  });

  test("a request after the load ended is served from the process, with no second load", async () => {
    const { load, calls, open } = gatedLoader();
    open();
    await requestBundles(jobPort(load), ["diagrams"]);
    await requestBundles(jobPort(load), ["diagrams"]);
    expect(calls).toEqual(["diagrams"]);
  });

  test("one request can name several bundles, and the answer holds each of them in the order of the names", async () => {
    const { load, open } = gatedLoader();
    open();
    const got = await requestBundles(jobPort(load), ["science", "tikzlibs"]);
    expect([...got.keys()]).toEqual(["science", "tikzlibs"]);
    expect(got.get("tikzlibs")!.has("tikzlibs.tex")).toBe(true);
  });

  test("a load that fails reaches the worker with its code and its message, and the next request loads again", async () => {
    let calls = 0;
    const load: BundleLoader = async () => {
      calls += 1;
      if (calls === 1) throw new RenderError("E_INTEGRITY", "marker: the first load failed");
      return files("science");
    };
    const port = jobPort(load);
    const err = await rejectionOf(requestBundles(port, ["science"]));
    expect(err.code).toBe("E_INTEGRITY");
    expect(err.message).toContain("marker");
    const again = await requestBundles(port, ["science"]);
    expect(again.get("science")!.has("science.tex")).toBe(true);
    expect(calls).toBe(2);
  });

  test("a thrown value that is not a RenderError reaches the worker as E_INTERNAL", async () => {
    const load: BundleLoader = async () => {
      throw new TypeError("plain failure");
    };
    const err = await rejectionOf(requestBundles(jobPort(load), ["tikzlibs-extra"]));
    expect(err.code).toBe("E_INTERNAL");
    expect(err.message).toContain("plain failure");
  });

  test("a name that is not a bundle, and a request of a wrong shape, get E_INTERNAL and load nothing", async () => {
    let calls = 0;
    const load: BundleLoader = async () => {
      calls += 1;
      return files("x");
    };
    const port = jobPort(load);
    const reply = (request: unknown): Promise<{ id?: number; error?: { code: string; message: string } }> =>
      new Promise((resolve) => {
        port.once("message", resolve);
        port.postMessage(request);
      });
    for (const request of [{ id: 1, names: ["nope"] }, { id: 2, names: "math" }, { id: 3 }, "text", { id: 4, names: [7] }, null, { id: 5, names: ["math", "nope"] }, { names: ["math"] }, { id: "6", names: ["math"] }]) {
      const answer = await reply(request);
      expect(answer.error?.code).toBe("E_INTERNAL");
      expect(answer.error?.message).toContain("wrong shape");
    }
    expect(calls).toBe(0);
  });

  test("close closes the end of the service, once, and the worker end gets the close event", async () => {
    const channel = new MessageChannel();
    opened.push(channel.port1, channel.port2);
    let closes = 0;
    const close = channel.port1.close.bind(channel.port1);
    channel.port1.close = () => {
      closes += 1;
      close();
    };
    const service = serveBundles(testSettings(), async () => files("color"), channel);
    expect(service.port).toBe(channel.port2);
    expect(closes).toBe(0);
    const closed = new Promise<void>((resolve) => service.port.once("close", () => resolve()));
    service.close();
    expect(closes).toBe(1);
    await closed;
  });
});

describe("the request of a worker", () => {
  /** The two ends of a channel: the test plays the service on `service` and the worker on `worker`. */
  function channel(): { service: MessagePort; worker: MessagePort } {
    const { port1, port2 } = new MessageChannel();
    opened.push(port1, port2);
    return { service: port1, worker: port2 };
  }

  test("a loader that throws at once, not by a rejection, reaches the worker as an error and not as a crash of the parent", async () => {
    const load: BundleLoader = () => {
      throw new RenderError("E_STAGE_MISSING", "marker: thrown at once");
    };
    const err = await rejectionOf(requestBundles(jobPort(load), ["color"]));
    expect(err.code).toBe("E_STAGE_MISSING");
    expect(err.message).toContain("marker");
  });

  test("a code that is not an error code of the engine becomes E_INTERNAL, and the message stays", async () => {
    const { service, worker } = channel();
    service.on("message", (m: { id: number }) => service.postMessage({ id: m.id, error: { code: "E_NOT_A_CODE", message: "marker: odd code" } }));
    const err = await rejectionOf(requestBundles(worker, ["math"]));
    expect(err.code).toBe("E_INTERNAL");
    expect(err.message).toContain("marker");
  });

  test("an answer with no files and no error rejects with E_INTERNAL", async () => {
    const { service, worker } = channel();
    service.on("message", (m: { id: number }) => service.postMessage({ id: m.id }));
    const err = await rejectionOf(requestBundles(worker, ["math"]));
    expect(err.code).toBe("E_INTERNAL");
  });

  test("an answer for another request is not taken, and the worker keeps its listener clean", async () => {
    const { service, worker } = channel();
    service.on("message", (m: { id: number }) => {
      service.postMessage({ id: m.id + 1000, files: new Map([["science", new Map()]]) });
      service.postMessage({ id: m.id, files: new Map([["math", new Map([["m.tex", new Uint8Array([9])]])]]) });
    });
    // The count of the listeners that the request added and did not remove. The port counts them by its own calls, because the
    // runtimes differ in what `listenerCount` reports for a listener that `addEventListener` added.
    const live = new Map<string, number>();
    const add = worker.addEventListener.bind(worker) as (type: string, listener: never, options?: unknown) => void;
    const remove = worker.removeEventListener.bind(worker) as (type: string, listener: never, options?: unknown) => void;
    worker.addEventListener = ((type: string, listener: never, options?: unknown) => {
      live.set(type, (live.get(type) ?? 0) + 1);
      add(type, listener, options);
    }) as typeof worker.addEventListener;
    worker.removeEventListener = ((type: string, listener: never, options?: unknown) => {
      live.set(type, (live.get(type) ?? 0) - 1);
      remove(type, listener, options);
    }) as typeof worker.removeEventListener;
    const got = await requestBundles(worker, ["math"]);
    expect([...got.keys()]).toEqual(["math"]);
    expect(live.get("message")).toBe(0);
    expect(live.get("close")).toBe(0);
  });

  test("a service that ends before it answers rejects with E_INTERNAL", async () => {
    const { service, worker } = channel();
    service.on("message", () => service.close());
    const closeSeen = new Promise<void>((resolve) => worker.once("close", () => resolve()));
    const answer = requestBundles(worker, ["math"]).then(
      () => "resolved",
      (e: unknown) => e,
    );
    // The close event reaches the worker end after its own listener of the request ran. One more turn of the loop settles the request.
    const state = await Promise.race([answer, closeSeen.then(() => new Promise<string>((resolve) => setImmediate(() => resolve("still pending"))))]);
    expect(state).toBeInstanceOf(RenderError);
    expect((state as RenderError).code).toBe("E_INTERNAL");
    expect((state as RenderError).message).toContain("ended");
  });

  test("the request holds the names in order and nothing else: the worker cannot name a URL or a folder", async () => {
    const { service, worker } = channel();
    const seen = new Promise<unknown>((resolve) => service.once("message", resolve));
    void requestBundles(worker, ["tikzlibs", "color"]).catch(() => undefined);
    const message = (await seen) as { id: number; names: string[] };
    expect(Object.keys(message).sort()).toEqual(["id", "names"]);
    expect(message.names).toEqual(["tikzlibs", "color"]);
  });
});

describe("texBundleFiles", () => {
  test("two concurrent calls for one bundle and one loader load once, and a failed load is not kept", async () => {
    const gate = deferred<ReadonlyMap<string, Uint8Array>>();
    let calls = 0;
    const load: BundleLoader = () => {
      calls += 1;
      return calls === 1 ? gate.promise : Promise.resolve(files("math"));
    };
    const settings = testSettings();
    const a = texBundleFiles("math", settings, load);
    const b = texBundleFiles("math", settings, load);
    expect(b).toBe(a);
    expect(calls).toBe(1);
    gate.reject(new RenderError("E_STAGE_MISSING", "gone"));
    await rejectionOf(a);
    const c = await texBundleFiles("math", settings, load).catch((e: unknown) => e);
    expect(c).toBeInstanceOf(Map);
    expect((c as ReadonlyMap<string, Uint8Array>).has("math.tex")).toBe(true);
    expect(calls).toBe(2);
  });

  test("a call that names another bundle URL or another cache folder loads from that source, so a changed file there is checked", async () => {
    const { load, calls, open } = gatedLoader();
    open();
    const base = testSettings({ texBundleUrl: "http://127.0.0.1:1/a/", cacheDir: "cache-a" });
    await texBundleFiles("science", base, load);
    await texBundleFiles("science", { ...base }, load);
    expect(calls).toEqual(["science"]);
    await texBundleFiles("science", { ...base, texBundleUrl: "http://127.0.0.1:1/b/" }, load);
    expect(calls).toEqual(["science", "science"]);
    await texBundleFiles("science", { ...base, texBundleUrl: "http://127.0.0.1:1/b/", cacheDir: "cache-b" }, load);
    expect(calls).toEqual(["science", "science", "science"]);
    // The time limit and the network rule do not name a source: the same source keeps its entry.
    await texBundleFiles("science", { ...base, texBundleUrl: "http://127.0.0.1:1/b/", cacheDir: "cache-b", timeoutMs: 1, allowNetwork: "none" }, load);
    expect(calls).toEqual(["science", "science", "science"]);
  });

  test("a second bundle name has its own entry", async () => {
    const { load, calls, open } = gatedLoader();
    open();
    const settings = testSettings();
    await texBundleFiles("math", settings, load);
    await texBundleFiles("science", settings, load);
    await texBundleFiles("math", settings, load);
    expect(calls).toEqual(["math", "science"]);
  });
});
