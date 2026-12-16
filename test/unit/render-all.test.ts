import { describe, expect, test } from "bun:test";
import { runBounded } from "../../src/batch.ts";
import { loadConfig } from "../../src/config.ts";
import { renderAllWithRegistry } from "../../src/core.ts";
import { RenderError } from "../../src/errors.ts";
import { renderAll } from "../../src/index.ts";
import { DEFAULT_REGISTRY } from "../../src/registry.ts";
import type { RenderRequest } from "../../src/types.ts";
import { rejectionOf } from "../support/rejections.ts";
import { ISOLATED_CONFIG_DEPS } from "../support/test-registry.ts";

const all = (requests: unknown, config: Record<string, unknown> = {}) =>
  renderAllWithRegistry(requests as RenderRequest[], config, DEFAULT_REGISTRY, ISOLATED_CONFIG_DEPS);
const dot = (name: string): RenderRequest => ({ type: "dot", format: "svg", source: `digraph { ${name} }` });
const text = (bytes: Uint8Array): string => new TextDecoder().decode(bytes);

describe("renderAll", () => {
  test("it is an export of the package", () => {
    expect(typeof renderAll).toBe("function");
  });

  test("it gives one result for each request, in the order of the requests", async () => {
    const out = await all([dot("first"), dot("second"), dot("third")]);
    expect(out).toHaveLength(3);
    const names = out.map((item) => (item.ok ? /<title>(first|second|third)<\/title>/.exec(text(item.result.bytes))?.[1] : "failed"));
    expect(names).toEqual(["first", "second", "third"]);
    for (const item of out) {
      expect(item.ok).toBe(true);
      if (item.ok) expect(item.result.mime).toBe("image/svg+xml");
    }
  });

  test("one failure does not stop the other requests, and each failure keeps its code", async () => {
    const out = await all([dot("a"), { type: "dot", format: "svg", source: "digraph {" }, { type: "dot", format: "md", source: "x" }, null, dot("b")]);
    expect(out.map((item) => item.ok)).toEqual([true, false, false, false, true]);
    const codes = out.map((item) => (item.ok ? "" : item.error.code));
    expect(codes).toEqual(["", "E_INPUT", "E_UNSUPPORTED", "E_INPUT", ""]);
    for (const item of out) if (!item.ok) expect(item.error).toBeInstanceOf(RenderError);
  });

  test("each request keeps its own limits", async () => {
    const out = await all([dot("a"), { type: "dot", format: "svg", source: `digraph { ${"n".repeat(200)} }` }], { maxSourceBytes: 100 });
    expect(out[0]!.ok).toBe(true);
    expect(out[1]!.ok ? "" : out[1]!.error.code).toBe("E_LIMIT");
  });

  test("an empty list resolves with an empty list", async () => {
    expect(await all([])).toEqual([]);
  });

  test("a value that is not an array rejects the call with E_INPUT", async () => {
    for (const bad of [undefined, null, "x", { length: 1, 0: dot("a") }, 3]) {
      const err = await rejectionOf(all(bad));
      expect(err.code).toBe("E_INPUT");
    }
  });

  test("more requests than maxBatchRequests reject the call with E_LIMIT, and no request runs", async () => {
    let read = 0;
    const counted = {
      get type() {
        read += 1;
        return "dot";
      },
      format: "svg",
      source: "digraph { a }",
    };
    const err = await rejectionOf(all([counted, counted, counted], { maxBatchRequests: 2 }));
    expect(err.code).toBe("E_LIMIT");
    expect(err.message).toContain("3");
    expect(err.message).toContain("maxBatchRequests");
    expect(read).toBe(0);
    const atLimit = await all([dot("a"), dot("b")], { maxBatchRequests: 2 });
    expect(atLimit.map((item) => item.ok)).toEqual([true, true]);
  });

  test("the default limit is 100 requests", async () => {
    const err = await rejectionOf(all(Array.from({ length: 101 }, () => null)));
    expect(err.code).toBe("E_LIMIT");
    const out = await all(Array.from({ length: 100 }, () => null));
    expect(out).toHaveLength(100);
    expect(out.every((item) => !item.ok && item.error.code === "E_INPUT")).toBe(true);
  });

  test("a bad configuration rejects the call with E_CONFIG", async () => {
    expect((await rejectionOf(all([dot("a")], { timeoutMs: 0 }))).code).toBe("E_CONFIG");
    expect((await rejectionOf(all([dot("a")], { batchConcurrency: 0 }))).code).toBe("E_CONFIG");
    expect((await rejectionOf(all([dot("a")], { maxBatchRequests: 1.5 }))).code).toBe("E_CONFIG");
    expect((await rejectionOf(all([], { nope: 1 }))).code).toBe("E_CONFIG");
  });

  test("the two keys of the batch have a range: 1 to 10000 requests, and 1 to 64 renders at one time", async () => {
    const cfg = await loadConfig({ maxBatchRequests: 10000, batchConcurrency: 64 }, ISOLATED_CONFIG_DEPS);
    expect([cfg.maxBatchRequests, cfg.batchConcurrency]).toEqual([10000, 64]);
    const low = await loadConfig({ maxBatchRequests: 1, batchConcurrency: 1 }, ISOLATED_CONFIG_DEPS);
    expect([low.maxBatchRequests, low.batchConcurrency]).toEqual([1, 1]);
    const defaults = await loadConfig({}, ISOLATED_CONFIG_DEPS);
    expect([defaults.maxBatchRequests, defaults.batchConcurrency]).toEqual([100, 4]);
    for (const bad of [{ maxBatchRequests: 10001 }, { maxBatchRequests: 0 }, { batchConcurrency: 65 }, { batchConcurrency: 0 }]) {
      expect((await rejectionOf(loadConfig(bad, ISOLATED_CONFIG_DEPS))).code).toBe("E_CONFIG");
    }
    const env = await loadConfig({}, { ...ISOLATED_CONFIG_DEPS, env: { SCIENG_MAX_BATCH_REQUESTS: "7", SCIENG_BATCH_CONCURRENCY: "2" } });
    expect([env.maxBatchRequests, env.batchConcurrency]).toEqual([7, 2]);
  });

  test("a list of more than 10000 items rejects with E_LIMIT and is not copied", async () => {
    const huge = new Array(50_000_000);
    const started = performance.now();
    const err = await rejectionOf(all(huge, { maxBatchRequests: 10000 }));
    expect(err.code).toBe("E_LIMIT");
    expect(err.message).toContain("50000000");
    expect(performance.now() - started).toBeLessThan(1000);
  });

  test("the call reads the list once: a later change of the array does not change the batch", async () => {
    const list = [dot("a"), dot("b")];
    const pending = all(list, { batchConcurrency: 1 });
    list.length = 0;
    list.push({ type: "dot", format: "md", source: "x" } as RenderRequest);
    const out = await pending;
    expect(out.map((item) => item.ok)).toEqual([true, true]);
  });

  test("the call never throws synchronously", () => {
    const promise = all(7);
    expect(promise).toBeInstanceOf(Promise);
    promise.catch(() => undefined);
  });
});

describe("runBounded", () => {
  /** Runs `count` tasks that each wait for a release, and records the largest number of tasks that ran at one time. */
  async function probe(count: number, limit: number): Promise<{ peak: number; order: number[]; results: number[] }> {
    let active = 0;
    let peak = 0;
    const order: number[] = [];
    const results = await runBounded(Array.from({ length: count }, (_, i) => i), limit, async (item) => {
      active += 1;
      peak = Math.max(peak, active);
      order.push(item);
      await new Promise((resolve) => setTimeout(resolve, item % 2 === 0 ? 8 : 1));
      active -= 1;
      return item * 10;
    });
    return { peak, order, results };
  }

  test("not more than the limit run at one time, and the pool fills to the limit", async () => {
    expect((await probe(12, 4)).peak).toBe(4);
    expect((await probe(12, 1)).peak).toBe(1);
    expect((await probe(3, 8)).peak).toBe(3);
  });

  test("the results keep the order of the items, whatever the order of the ends", async () => {
    const out = await probe(9, 3);
    expect(out.results).toEqual([0, 10, 20, 30, 40, 50, 60, 70, 80]);
    expect(out.order).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
  });

  test("an empty list starts no task", async () => {
    let calls = 0;
    expect(await runBounded([], 4, async () => (calls += 1))).toEqual([]);
    expect(calls).toBe(0);
  });

  test("a task that rejects rejects the pool, so a caller must settle each task itself", async () => {
    const failed = runBounded([1, 2], 2, async (item) => {
      if (item === 2) throw new Error("two");
      return item;
    });
    await expect(failed).rejects.toThrow("two");
  });

  test("a limit that is not a whole number of 1 or more throws", async () => {
    for (const bad of [0, -1, 1.5, Number.NaN]) await expect(runBounded([1], bad, async (item) => item)).rejects.toThrow("limit");
  });
});
