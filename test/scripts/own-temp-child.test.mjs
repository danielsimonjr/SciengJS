import { describe, expect, test } from "bun:test";
import { existsSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { lastJsonLine, spawnWithOwnTemp } from "../support/own-temp-child.mjs";

const PREFIX = "scieng-own-temp-child-test-";
/** The value of a call, or the error that it threw: a wrong throw then fails an assertion and not the test run. */
const settled = (fn) => {
  try {
    return fn();
  } catch (err) {
    return err;
  }
};
const own = () => readdirSync(tmpdir()).filter((name) => name.startsWith(PREFIX));

// The child prints what it sees, with the temporary folder of its process.
const REPORT = 'const fs = require("node:fs"); const os = require("node:os"); const t = process.env.TMP; fs.writeFileSync(require("node:path").join(t, "leftover.txt"), "x"); console.log("noise"); console.log(JSON.stringify({ tmp: t, temp: process.env.TEMP, tmpdir: process.env.TMPDIR, exists: fs.existsSync(t), osTmp: os.tmpdir() }));';

describe("spawnWithOwnTemp runs a Node child with a temporary folder of its own", () => {
  test("the child sees one new folder in TMP, TEMP and TMPDIR, and the folder is named from the prefix", () => {
    const run = spawnWithOwnTemp(["-e", REPORT], { prefix: PREFIX, timeoutMs: 30000 });
    expect(run.status).toBe(0);
    const seen = settled(() => lastJsonLine(run.stdout));
    expect(seen.tmp).toBe(seen.temp);
    expect(seen.tmp).toBe(seen.tmpdir);
    expect(seen.exists).toBe(true);
    expect(seen.tmp).not.toBe(process.env.TMP);
    expect(seen.tmp.startsWith(join(tmpdir(), PREFIX))).toBe(true);
  });

  test("the folder is gone when the call returns", () => {
    const before = own().length;
    const seen = settled(() => lastJsonLine(spawnWithOwnTemp(["-e", REPORT], { prefix: PREFIX, timeoutMs: 30000 }).stdout));
    expect(typeof seen.tmp).toBe("string");
    expect(existsSync(seen.tmp)).toBe(false);
    expect(own().length).toBe(before);
  });

  test("the folder is gone when the child fails, and the status and the error text are returned", () => {
    const before = own().length;
    const run = spawnWithOwnTemp(["-e", 'console.error("boom"); process.exit(3);'], { prefix: PREFIX, timeoutMs: 30000 });
    expect(run.status).toBe(3);
    expect(run.stderr).toContain("boom");
    expect(own().length).toBe(before);
  });

  test("the folder is gone when the spawn itself throws", () => {
    const before = own().length;
    expect(() => spawnWithOwnTemp(["-e", "1"], { prefix: PREFIX, timeoutMs: -5 })).toThrow();
    expect(own().length).toBe(before);
  });

  test("each call gets a folder of its own", () => {
    const a = settled(() => lastJsonLine(spawnWithOwnTemp(["-e", REPORT], { prefix: PREFIX, timeoutMs: 30000 }).stdout));
    const b = settled(() => lastJsonLine(spawnWithOwnTemp(["-e", REPORT], { prefix: PREFIX, timeoutMs: 30000 }).stdout));
    expect(a.tmp).not.toBe(b.tmp);
  });

  test("the other variables of the parent reach the child", () => {
    process.env.SCIENG_OWN_TEMP_PROBE = "kept";
    try {
      const run = spawnWithOwnTemp(["-e", "console.log(JSON.stringify({ v: process.env.SCIENG_OWN_TEMP_PROBE }))"], { prefix: PREFIX, timeoutMs: 30000 });
      expect(run.status).toBe(0);
      expect(settled(() => lastJsonLine(run.stdout))).toEqual({ v: "kept" });
    } finally {
      delete process.env.SCIENG_OWN_TEMP_PROBE;
    }
  });
});

describe("lastJsonLine reads the JSON of the last line", () => {
  test("ignores the lines before it and the empty lines around it", () => {
    expect(settled(() => lastJsonLine('log line\n{"a":1}\n'))).toEqual({ a: 1 });
    expect(settled(() => lastJsonLine('{"old":true}\n\n["x"]\n\n'))).toEqual(["x"]);
  });

  test("a last line that is not JSON throws", () => {
    expect(() => lastJsonLine('{"a":1}\nnot json')).toThrow(SyntaxError);
  });
});
