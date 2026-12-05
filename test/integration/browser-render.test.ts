import { describe, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type Socket } from "node:net";
import { basename, dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { render } from "../../src/index.ts";
import { RenderError } from "../../src/errors.ts";
import { MAX_BLOCKED_URLS, renderHtmlPage } from "../../src/browser/render.ts";
import { JOB_PREFIX, PROFILE_PREFIX, removeProfile, setProfileRoot } from "../../src/browser/profile.ts";
import { processesHolding as processesOf } from "../../src/browser/processes.ts";
import { TEST_PROFILE_REMOVE_MS } from "../support/settings.ts";
import { withPrivateTmp } from "../support/private-tmp.ts";
import { LIMITS } from "../support/limits.ts";

const browserPath = process.env.SCIENG_BROWSER ?? "";
const haveBrowser = browserPath !== "" && existsSync(browserPath);

// CI must name a browser and must never skip these tests. Locally a missing browser skips them with a reason.
if (process.env.CI && !haveBrowser) {
  throw new Error(`SCIENG_BROWSER must name an existing browser in CI, got "${browserPath}"`);
}
if (!haveBrowser) {
  console.log(`browser render tests skipped: SCIENG_BROWSER is ${browserPath === "" ? "not set" : `not an existing file (${browserPath})`}`);
}

// A page that asks for one image and one script on an address that no route reaches.
const NETWORK_PAGE = `<!DOCTYPE html><html><body><p id="drawing">x</p>
<img src="http://t4.sciengjs.invalid/image.png">
<script src="http://t4.sciengjs.invalid/script.js"></script></body></html>`;

// A page that fills a canvas of 2000 by 1500 CSS pixels with noise, so that the screenshot is large.
const BIG_PAGE = `<!DOCTYPE html><html><body style="margin:0"><canvas id="c" width="2000" height="1500"></canvas>
<script>
const c = document.getElementById("c").getContext("2d");
const img = c.createImageData(2000, 1500);
let s = 2463534242;
for (let i = 0; i < img.data.length; i++) { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; img.data[i] = s & 255; }
c.putImageData(img, 0, 0);
</script></body></html>`;

/** Reads the width and height that the IHDR chunk of a PNG holds. */
function pngSize(bytes: Uint8Array): { width: number; height: number } {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

/**
 * The render limit of the tests that a loaded machine slows down. The screenshot of 4000 by 3000 pixels ended E_TIMEOUT after
 * 50 s once on a loaded machine (the default render limit of 60 s, of which the page gets 80 percent). The test limit is 10 s
 * more, so the render ends first and its cleanup runs inside the test.
 */
const RENDER_LIMIT_MS = LIMITS.browserRenderMs;
const TEST_LIMIT_MS = LIMITS.browserTestMs;

describe.skipIf(!haveBrowser)("browser stage", () => {
  test("renders a page to png at the requested device pixels", async () => {
    const result = await render(
      { type: "html", format: "png", source: NETWORK_PAGE, options: { width: 400, height: 300, scale: 1 } },
      { browser: browserPath },
    );
    expect(result.mime).toBe("image/png");
    expect(pngSize(result.bytes)).toEqual({ width: 400, height: 300 });
  }, 60000);

  test("a 4000 by 3000 device pixel screenshot arrives whole", async () => {
    const result = await render(
      { type: "html", format: "png", source: BIG_PAGE, options: { width: 2000, height: 1500, scale: 2 } },
      { browser: browserPath, timeoutMs: RENDER_LIMIT_MS },
    );
    expect(pngSize(result.bytes)).toEqual({ width: 4000, height: 3000 });
    // A complete PNG ends with the IEND chunk: a 4-byte length (zero), the type, then a 4-byte CRC.
    const end = result.bytes.length;
    expect(Buffer.from(result.bytes.subarray(end - 8, end - 4)).toString("latin1")).toBe("IEND");
  }, TEST_LIMIT_MS);

  test("renders a page to pdf", async () => {
    const result = await render(
      { type: "html", format: "pdf", source: NETWORK_PAGE },
      { browser: browserPath },
    );
    expect(result.mime).toBe("application/pdf");
    expect(Buffer.from(result.bytes.subarray(0, 5)).toString("latin1")).toBe("%PDF-");
  }, 60000);

  test("refuses the two requests of the network page and still draws it", async () => {
    const result = await renderHtmlPage({ html: NETWORK_PAGE, width: 400, height: 300, scale: 1, format: "png", browser: browserPath, timeoutMs: 60000, profileRemoveMs: TEST_PROFILE_REMOVE_MS });
    expect(result.blocked.length).toBe(2);
    expect(result.blocked.every((url) => url.includes("t4.sciengjs.invalid"))).toBe(true);
    expect(result.blockedCount).toBe(2);
    expect(pngSize(result.bytes)).toEqual({ width: 400, height: 300 });
  }, 60000);

  test("a flood of refused requests keeps at most MAX_BLOCKED_URLS addresses and counts them all", async () => {
    const flood = MAX_BLOCKED_URLS + 200;
    const html = `<!DOCTYPE html><p id="drawing">x</p><script>for (let i = 0; i < ${flood}; i++) new Image().src = "http://flood.sciengjs.invalid/" + i;</script>`;
    const result = await renderHtmlPage({ html, width: 100, height: 100, scale: 1, format: "png", browser: browserPath, timeoutMs: 110000, profileRemoveMs: TEST_PROFILE_REMOVE_MS });
    expect(result.blocked.length).toBe(MAX_BLOCKED_URLS);
    expect(result.blockedCount).toBe(flood);
    expect(result.blocked[0]).toBe("http://flood.sciengjs.invalid/0");
  }, 120000);

  test("leaves no job folder and no profile folder behind", async () => {
    // A private temporary folder holds only what this render makes, so another test or process cannot change the count.
    // withPrivateTmp throws with the names of each folder that the render left.
    await withPrivateTmp(async (folder) => {
      await render({ type: "html", format: "png", source: NETWORK_PAGE, options: { width: 200, height: 100 } }, { browser: browserPath, timeoutMs: RENDER_LIMIT_MS });
      expect(readdirSync(folder)).toEqual([]);
    });
  }, TEST_LIMIT_MS);

  // The hung-page and flood cases run through the public render and the real worker: test/integration/browser-lifetime.test.ts.

  test("a page cannot reach a local server by fetch, WebSocket, frame or window.open", async () => {
    const connections: Socket[] = [];
    const server = createServer((socket) => { connections.push(socket); socket.destroy(); });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const port = (server.address() as { port: number }).port;
    const local = `http://127.0.0.1:${port}`;
    try {
      const result = await renderHtmlPage({
        html: `<!DOCTYPE html><iframe src="${local}/frame"></iframe><script>
fetch("${local}/fetch").catch(() => {});
try { new WebSocket("ws://127.0.0.1:${port}/ws"); } catch {}
window.open("${local}/popup");
</script>`,
        format: "png", width: 200, height: 100, scale: 1, browser: browserPath, timeoutMs: 60000, profileRemoveMs: TEST_PROFILE_REMOVE_MS,
      });
      // The WebSocket goes to the refusing proxy, not to the Fetch domain. The page settles before the capture ends.
      expect(result.blocked).toContain(`${local}/frame`);
      expect(result.blocked).toContain(`${local}/fetch`);
      await new Promise((resolve) => setTimeout(resolve, 500));
      expect(connections.length).toBe(0);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  }, 60000);

  test("a profile that cannot be removed rejects a render that has no parent to reap it", async () => {
    let profile = "";
    const failing = async (): Promise<void> => {
      throw new RenderError("E_INTERNAL", "cannot remove the browser profile: EBUSY");
    };
    try {
      await expect(
        renderHtmlPage({ html: "<p>x</p>", format: "pdf", browser: browserPath, timeoutMs: 60000, profileRemoveMs: TEST_PROFILE_REMOVE_MS, onProfile: (dir) => { profile = dir; } }, { removeProfile: failing }),
      ).rejects.toMatchObject({ code: "E_INTERNAL", message: "cannot remove the browser profile: EBUSY" });
    } finally {
      // The removal was replaced, so the profile of the render is still here. A browser can hold it for a moment.
      if (profile !== "") await removeProfile(profile, TEST_PROFILE_REMOVE_MS);
    }
  }, 60000);

  test("in a worker, a profile that cannot be removed leaves the result alone and the folder to the reap of the parent", async () => {
    const jobDir = mkdtempSync(join(tmpdir(), "sciengjs-job-"));
    const failing = async (): Promise<void> => {
      throw new RenderError("E_INTERNAL", "cannot remove the browser profile: EBUSY");
    };
    setProfileRoot(jobDir);
    try {
      const out = await renderHtmlPage({ html: "<p>x</p>", format: "pdf", browser: browserPath, timeoutMs: 60000, profileRemoveMs: TEST_PROFILE_REMOVE_MS }, { removeProfile: failing });
      expect(out.bytes.length).toBeGreaterThan(0);
      // The browser exited, so its record is gone. The profile stays for the parent.
      const left = readdirSync(jobDir);
      expect(left.filter((name) => name.startsWith(PROFILE_PREFIX))).toHaveLength(1);
      expect(left.filter((name) => name.endsWith(".pid"))).toEqual([]);
    } finally {
      setProfileRoot(undefined);
      await removeProfile(jobDir, TEST_PROFILE_REMOVE_MS);
    }
  }, 60000);

  test("removes the exact profile folder of the render", async () => {
    let profile = "";
    await renderHtmlPage({ html: "<p>x</p>", format: "pdf", browser: browserPath, timeoutMs: 60000, profileRemoveMs: TEST_PROFILE_REMOVE_MS, onProfile: (dir) => { profile = dir; } });
    // A direct caller has no parent, so the render owns a job folder in the temporary folder and removes it too.
    expect(dirname(profile).startsWith(join(tmpdir(), JOB_PREFIX))).toBe(true);
    expect(basename(profile).startsWith(PROFILE_PREFIX)).toBe(true);
    expect(existsSync(dirname(profile))).toBe(false);
    expect(processesOf(profile)).toEqual([]);
  }, 60000);
});

test("a file that is not a browser rejects with E_STAGE_MISSING and leaves no profile", async () => {
  const notABrowser = join(tmpdir(), `sciengjs-not-a-browser-${process.pid}.txt`);
  writeFileSync(notABrowser, "not a program");
  let profile = "";
  try {
    await expect(
      renderHtmlPage({ html: "<p>x</p>", format: "pdf", browser: notABrowser, timeoutMs: 20000, profileRemoveMs: TEST_PROFILE_REMOVE_MS, onProfile: (dir) => { profile = dir; } }),
    ).rejects.toMatchObject({ code: "E_STAGE_MISSING" });
    expect(profile).not.toBe("");
    expect(existsSync(profile)).toBe(false);
  } finally {
    rmSync(notABrowser, { force: true });
  }
}, 30000);
