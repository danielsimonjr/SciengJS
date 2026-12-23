// Tests of the install check of a published version (step 15 of the release procedure). The tests give the check a
// fake io, so no test installs a package or reads the registry.
import { describe, expect, test } from "bun:test";
import path from "node:path";
import { checkProbe, cleanEnv, parseVersion, runCheck, USAGE } from "../../scripts/check-installed.mjs";

const CORE = "scieng-tex-core.sctb";
const good = (version = "1.3.0") => ({ version, dot: "<svg><g/></svg>", tikz: "<svg><path d='M0 0'/></svg>", cached: [CORE] });

/** A fake io that records each call. `installs` lists the result of each install attempt: true passes, a string fails with it. */
function fakeIo({ installs = [true], probe = good(), probeError } = {}) {
  const calls = { install: [], probe: [], sleep: [], remove: [] };
  let attempt = 0;
  return {
    calls,
    makeFolder: () => "/tmp/app",
    install: (folder, spec) => {
      calls.install.push([folder, spec]);
      const result = installs[Math.min(attempt++, installs.length - 1)];
      if (result !== true) throw new Error(`${result}\nsecond line`);
    },
    probe: (folder, cacheDir) => {
      calls.probe.push([folder, cacheDir]);
      if (probeError !== undefined) throw new Error(probeError);
      return probe;
    },
    sleep: async (ms) => {
      calls.sleep.push(ms);
    },
    remove: (folder) => calls.remove.push(folder),
  };
}

describe("the argument", () => {
  test("one version is accepted, with or without a prerelease part", () => {
    expect(parseVersion(["1.3.0"])).toBe("1.3.0");
    expect(parseVersion(["2.0.0-rc.1"])).toBe("2.0.0-rc.1");
  });

  test("no version, two versions, a tag name and a range are refused with the usage line", () => {
    for (const argv of [[], ["1.3.0", "1.3.1"], ["v1.3.0"], ["^1.3.0"], ["1.3"], ["latest"]]) {
      expect(() => parseVersion(argv)).toThrow(USAGE);
    }
  });

  test("a refused argument gives the usage line and calls no io", async () => {
    const io = fakeIo();
    const result = await runCheck({ argv: ["latest"], io });
    expect(result).toEqual({ ok: false, lines: [USAGE] });
    expect(io.calls.install).toEqual([]);
  });
});

describe("the environment of the probe", () => {
  test("it drops each SCIENG_ variable, so the probe uses the defaults of the package, and keeps the others", () => {
    const env = cleanEnv({ PATH: "/bin", HOME: "/h", SCIENG_TEX_BUNDLE_URL: "file:///x/", SCIENG_ALLOW_NETWORK: "none", SCIENG_CACHE_DIR: "/c" });
    expect(env).toEqual({ PATH: "/bin", HOME: "/h" });
  });
});

describe("the probe result", () => {
  test("a result with the version, a dot svg, a tikz svg with a path and the core bundle in the cache has no problem", () => {
    expect(checkProbe(good(), "1.3.0", CORE)).toEqual([]);
  });

  test("each defect gives one problem", () => {
    expect(checkProbe(good("1.2.2"), "1.3.0", CORE)).toEqual(["the installed package is 1.2.2, not 1.3.0"]);
    expect(checkProbe({ ...good(), dot: "digraph" }, "1.3.0", CORE)).toEqual(["the dot render returned no svg"]);
    expect(checkProbe({ ...good(), tikz: "<svg></svg>" }, "1.3.0", CORE)).toEqual(["the tikz render returned no svg with a path"]);
    expect(checkProbe({ ...good(), tikz: "<path/>" }, "1.3.0", CORE)).toEqual(["the tikz render returned no svg with a path"]);
    expect(checkProbe({ ...good(), cached: ["other.sctb"] }, "1.3.0", CORE)).toEqual([`the cache holds no ${CORE}, so the core bundle did not come from the release URL`]);
  });

  test("a result that is not an object, or that has a field of the wrong type, is a problem", () => {
    expect(checkProbe(null, "1.3.0", CORE)).toEqual(["the probe returned no result object"]);
    expect(checkProbe({ ...good(), cached: "x" }, "1.3.0", CORE)).toEqual(["the probe returned no result object"]);
    expect(checkProbe({ ...good(), dot: 1 }, "1.3.0", CORE)).toEqual(["the probe returned no result object"]);
  });
});

describe("the check", () => {
  test("a good install and a good probe pass, and the folder is removed", async () => {
    const io = fakeIo();
    const result = await runCheck({ argv: ["1.3.0"], io });
    expect(result.ok).toBe(true);
    expect(result.lines).toEqual([
      "ok    install: npm installed @danielsimonjr/sciengjs@1.3.0 in an empty folder",
      "ok    render: dot to svg and tikz to svg, with the core bundle from the release URL",
    ]);
    expect(io.calls.install).toEqual([["/tmp/app", "@danielsimonjr/sciengjs@1.3.0"]]);
    // The cache folder uses the path separator of the system.
    expect(io.calls.probe).toEqual([["/tmp/app", path.join("/tmp/app", "cache")]]);
    expect(io.calls.remove).toEqual(["/tmp/app"]);
  });

  test("an install that fails twice waits 30 seconds before each new attempt and then passes", async () => {
    const io = fakeIo({ installs: ["ETARGET", "ETARGET", true] });
    const result = await runCheck({ argv: ["1.3.0"], io });
    expect(result.ok).toBe(true);
    expect(io.calls.install).toHaveLength(3);
    expect(io.calls.sleep).toEqual([30000, 30000]);
  });

  test("an install that fails four times fails the check with the last error, and no probe runs", async () => {
    const io = fakeIo({ installs: ["E404 one", "E404 two", "E404 three", "E404 four", true] });
    const result = await runCheck({ argv: ["1.3.0"], io });
    expect(result).toEqual({ ok: false, lines: ["FAIL  install: npm install @danielsimonjr/sciengjs@1.3.0 failed 4 times; the last error: E404 four", "      second line"] });
    expect(io.calls.install).toHaveLength(4);
    expect(io.calls.sleep).toEqual([30000, 30000, 30000]);
    expect(io.calls.probe).toEqual([]);
    expect(io.calls.remove).toEqual(["/tmp/app"]);
  });

  test("a probe that throws fails the check with each line of its error, because the first line can hold only the place in the code", async () => {
    const io = fakeIo({ probeError: "node probe.mjs exited with 1: file:///app/core.js:309\r\n    throw error;\n\nRenderError: the bundle did not load\n  code: E_NETWORK" });
    const result = await runCheck({ argv: ["1.3.0"], io });
    expect(result.ok).toBe(false);
    expect(result.lines.slice(1)).toEqual([
      "FAIL  render: node probe.mjs exited with 1: file:///app/core.js:309",
      "          throw error;",
      "      RenderError: the bundle did not load",
      "        code: E_NETWORK",
    ]);
    expect(io.calls.remove).toEqual(["/tmp/app"]);
  });

  test("a probe with defects lists each defect", async () => {
    const io = fakeIo({ probe: { ...good("1.2.2"), tikz: "<svg/>" } });
    const result = await runCheck({ argv: ["1.3.0"], io });
    expect(result.ok).toBe(false);
    expect(result.lines.slice(1)).toEqual(["FAIL  render: the installed package is 1.2.2, not 1.3.0", "FAIL  render: the tikz render returned no svg with a path"]);
  });
});
