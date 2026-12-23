import { describe, expect, test } from "bun:test";
import { withoutEndingHandlers } from "../support/crash-handler.ts";

// The wait of the browser lifetime test for a crash handler that ends by itself.
const MAC_HANDLER = "/Applications/Google Chrome.app/Contents/Helpers/chrome_crashpad_handler --monitor-self-annotation=ptype=crashpad-handler --database=/tmp/sciengjs-job-a/Crashpad";
const WINDOWS_HANDLER = "chrome.exe --type=crashpad-handler --user-data-dir=C:\\Temp\\sciengjs-job-a";
const RENDERER = "chrome --type=renderer --user-data-dir=/tmp/sciengjs-job-a";

/** A list that gives each of its answers once, and then the last one for ever. */
function answers(...lists: string[][]): { list: () => string[]; calls: () => number } {
  let calls = 0;
  return { list: () => lists[Math.min(calls++, lists.length - 1)]!, calls: () => calls };
}

describe("the wait for a crash handler", () => {
  test("a handler that ends is not in the result", async () => {
    for (const handler of [MAC_HANDLER, WINDOWS_HANDLER]) {
      const { list, calls } = answers([handler], [handler], []);
      expect(await withoutEndingHandlers(list, 1000)).toEqual([]);
      expect(calls()).toBe(3);
    }
  });

  test("a handler that stays is in the result after the limit", async () => {
    expect(await withoutEndingHandlers(() => [MAC_HANDLER], 250)).toEqual([MAC_HANDLER]);
  });

  test("any other process returns at once, also beside a handler", async () => {
    const alone = answers([RENDERER], []);
    expect(await withoutEndingHandlers(alone.list, 1000)).toEqual([RENDERER]);
    expect(alone.calls()).toBe(1);
    const both = answers([MAC_HANDLER, RENDERER], []);
    expect(await withoutEndingHandlers(both.list, 1000)).toEqual([MAC_HANDLER, RENDERER]);
    expect(both.calls()).toBe(1);
  });

  test("an empty list returns at once", async () => {
    const none = answers([]);
    expect(await withoutEndingHandlers(none.list, 1000)).toEqual([]);
    expect(none.calls()).toBe(1);
  });
});
