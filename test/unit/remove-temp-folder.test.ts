import { describe, expect, test } from "bun:test";
import { existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { removeTempFolder } from "../support/private-tmp.ts";

/** An error with the code that Windows gives while a killed child still holds a file. */
function busy(): Error {
  return Object.assign(new Error("resource busy or locked"), { code: "EBUSY" });
}

describe("removeTempFolder retries a busy folder up to a bound", () => {
  test("a folder that is busy two times is removed at the third attempt", () => {
    const folder = mkdtempSync(join(tmpdir(), "sciengjs-remove-test-"));
    writeFileSync(join(folder, "held.txt"), "x");
    let calls = 0;
    const waits: number[] = [];
    removeTempFolder(folder, {
      attempts: 5,
      waitMs: 10,
      remove: (path) => {
        calls += 1;
        if (calls < 3) throw busy();
        removeTempFolder(path, { attempts: 1, waitMs: 0 });
      },
      wait: (ms) => waits.push(ms),
    });
    expect(calls).toBe(3);
    expect(waits).toEqual([10, 10]);
    expect(existsSync(folder)).toBe(false);
  });

  test("a folder that stays busy throws after the bound, with the last error as the cause", () => {
    let calls = 0;
    let caught: unknown;
    try {
      removeTempFolder(join(tmpdir(), "sciengjs-remove-never"), {
        attempts: 4,
        waitMs: 0,
        remove: () => {
          calls += 1;
          throw busy();
        },
        wait: () => {},
      });
    } catch (err) {
      caught = err;
    }
    expect(calls).toBe(4);
    expect(caught).toBeInstanceOf(Error);
    expect((caught as Error).message).toContain("4 attempts");
    expect(((caught as Error).cause as { code?: string }).code).toBe("EBUSY");
  });

  test("a remove that reports success but leaves the folder fails the check", () => {
    const folder = mkdtempSync(join(tmpdir(), "sciengjs-remove-test-"));
    let caught: unknown;
    try {
      removeTempFolder(folder, { attempts: 2, waitMs: 0, remove: () => {}, wait: () => {} });
    } catch (err) {
      caught = err;
    }
    removeTempFolder(folder, { attempts: 1, waitMs: 0 });
    expect((caught as Error).message).toContain("still exists");
    expect(existsSync(folder)).toBe(false);
  });

  test("an error that is not a busy error is not retried", () => {
    let calls = 0;
    expect(() =>
      removeTempFolder("x", {
        attempts: 5,
        waitMs: 0,
        remove: () => {
          calls += 1;
          throw Object.assign(new Error("denied"), { code: "EINVAL" });
        },
        wait: () => {},
      }),
    ).toThrow("denied");
    expect(calls).toBe(1);
  });
});
