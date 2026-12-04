import { describe, expect, test } from "bun:test";
import { existsSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { render } from "../../src/index.ts";
import { PROFILE_PREFIX } from "../../src/browser/profile.ts";
import { listCommandLines } from "../../src/browser/processes.ts";
import { JOB_PREFIX, runInWorker } from "../../src/worker/run.ts";
import { testSettings } from "../support/settings.ts";

const browserPath = process.env.SCIENG_BROWSER ?? "";
const haveBrowser = browserPath !== "" && existsSync(browserPath);
if (process.env.CI && !haveBrowser) {
  throw new Error(`SCIENG_BROWSER must name an existing browser in CI, got "${browserPath}"`);
}

/**
 * Invariant: after any end of a render, no browser process and no profile folder that the render created remains.
 * The bound is the settle of the render promise: the parent reaps the job before it settles.
 */
function leftovers(): { folders: string[]; processes: string[] } {
  const folders = readdirSync(tmpdir()).filter((name) => name.startsWith(JOB_PREFIX) || name.startsWith(PROFILE_PREFIX));
  const jobRoot = join(tmpdir(), JOB_PREFIX);
  const processes = listCommandLines().filter((line) => line.includes(jobRoot) || line.includes(join(tmpdir(), PROFILE_PREFIX)));
  return { folders, processes };
}

const HUNG = "<!DOCTYPE html><script>for(;;){}</script>";
const FLOOD =
  "<p>x</p><script>setInterval(function(){for(var i=0;i<2000;i++){fetch('http://a.invalid/'+i+'/'+'z'.repeat(2000)).catch(function(){});}},1)</script>";

async function codeOf(work: Promise<unknown>): Promise<string> {
  try {
    await work;
    return "ok";
  } catch (err) {
    return (err as { code?: string }).code ?? String(err);
  }
}

describe.skipIf(!haveBrowser)("browser lifetime: every end of a render leaves nothing", () => {
  test("a hung page at a short time limit, through the worker", async () => {
    const code = await codeOf(render({ type: "html", format: "png", source: HUNG }, { browser: browserPath, timeoutMs: 4000 }));
    expect(code).toBe("E_TIMEOUT");
    expect(leftovers()).toEqual({ folders: [], processes: [] });
  }, 60000);

  test("a page that floods the request guard, through the worker", async () => {
    const code = await codeOf(render({ type: "html", format: "png", source: FLOOD }, { browser: browserPath, timeoutMs: 8000 }));
    expect(code).toBe("E_TIMEOUT");
    expect(leftovers()).toEqual({ folders: [], processes: [] });
  }, 60000);

  test("a worker that crashes while its browser runs", async () => {
    const moduleUrl = new URL("../support/stubs/stub-browser-crash.ts", import.meta.url).href;
    const job = {
      moduleUrl,
      backend: "stub/browser-crash",
      request: { type: "html" as const, format: "png" as const, source: "", options: { crashAfterMs: 4000 }, settings: testSettings({ browser: browserPath }) },
    };
    const code = await codeOf(runInWorker(job, { timeoutMs: 60000, maxMemoryMb: 512 }));
    expect(code).toBe("E_INTERNAL");
    expect(leftovers()).toEqual({ folders: [], processes: [] });
  }, 90000);

  test("two renders in a row: a hung page, then a normal page", async () => {
    const first = render({ type: "html", format: "png", source: HUNG }, { browser: browserPath, timeoutMs: 4000 });
    const second = render({ type: "html", format: "png", source: "<p>x</p>" }, { browser: browserPath });
    expect(await codeOf(first)).toBe("E_TIMEOUT");
    expect(await codeOf(second)).toBe("ok");
    expect(leftovers()).toEqual({ folders: [], processes: [] });
  }, 90000);

  test.skipIf(!process.env.SCIENG_TEX_BUNDLE_DIR)("tikz to pdf at a time limit that ends in the browser stage", async () => {
    const source = "\\begin{tikzpicture}\\draw (0,0) -- (1,1);\\end{tikzpicture}";
    const code = await codeOf(render({ type: "tikz", format: "pdf", source }, { browser: browserPath, timeoutMs: 3000 }));
    expect(["ok", "E_TIMEOUT"]).toContain(code);
    expect(leftovers()).toEqual({ folders: [], processes: [] });
  }, 90000);
});

describe.skipIf(!haveBrowser)("browser stage: a page that navigates away rejects at once", () => {
  const cases: Record<string, string> = {
    "a script redirect": '<p>r</p><script>location.href="http://127.0.0.1:9/js"</script>',
    "an auto-submitted form": '<form id="f" action="http://127.0.0.1:9/form" method="post"></form><script>document.getElementById("f").submit()</script>',
    "a meta refresh": '<meta http-equiv="refresh" content="0;url=http://127.0.0.1:9/meta"><p>m</p>',
  };
  for (const [name, source] of Object.entries(cases)) {
    test(name, async () => {
      const started = Date.now();
      let error: unknown;
      try {
        await render({ type: "html", format: "png", source }, { browser: browserPath, timeoutMs: 40000 });
      } catch (err) {
        error = err;
      }
      expect(error).toMatchObject({ code: "E_INPUT" });
      expect((error as Error).message).toContain("navigated away");
      expect(Date.now() - started).toBeLessThan(15000);
    }, 60000);
  }

  test("a navigation inside the document still renders", async () => {
    const source = '<p id="a">a</p><script>location.hash="a";history.pushState({}, "", "#b")</script>';
    const result = await render({ type: "html", format: "png", source }, { browser: browserPath });
    expect(result.mime).toBe("image/png");
  }, 60000);
});

describe.skipIf(!haveBrowser)("browser stage: the diagram crop applies only to engine pages", () => {
  test("a user page with the engine id keeps its page size", async () => {
    const source =
      "<h1>a</h1>" + "<p>line</p>".repeat(100) +
      '<div id="sciengjs-diagram"><svg width="100" height="50"><rect width="100" height="50" fill="red"/></svg></div>';
    const result = await render({ type: "html", format: "pdf", source }, { browser: browserPath });
    const text = Buffer.from(result.bytes).toString("latin1");
    const boxes = [...text.matchAll(/\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/g)].map((m) => [Number(m[1]), Number(m[2])]);
    expect(boxes.length).toBeGreaterThan(0);
    for (const [w, h] of boxes) {
      expect(w).toBeGreaterThan(500);
      expect(h).toBeGreaterThan(700);
    }
  }, 60000);
});
