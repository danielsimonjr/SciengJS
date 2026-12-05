import { afterEach, describe, expect, test } from "bun:test";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { RenderError } from "../../src/errors.ts";
import { setProfileRoot } from "../../src/browser/profile.ts";
import { renderHtmlPage, type HtmlPageRequest } from "../../src/browser/render.ts";
import { TEST_PROFILE_REMOVE_MS } from "../support/settings.ts";

const REMOVAL_FAILURE = "cannot remove the browser profile /x/profile: EBUSY: resource busy or locked";

/** A removal that always fails, as a profile does while a browser process still holds a file of it. */
const failingRemoval = async (): Promise<void> => {
  throw new RenderError("E_INTERNAL", REMOVAL_FAILURE);
};

const cleanups: Array<() => void> = [];
afterEach(() => {
  setProfileRoot(undefined);
  for (const cleanup of cleanups.splice(0)) cleanup();
});

/** A request whose browser is a file that is not a program. The render ends with E_STAGE_MISSING, after it made its profile. */
function requestWithNoBrowser(): { request: HtmlPageRequest; profile: () => string } {
  const notABrowser = join(tmpdir(), `sciengjs-cleanup-not-a-browser-${process.pid}.txt`);
  writeFileSync(notABrowser, "not a program");
  cleanups.push(() => rmSync(notABrowser, { force: true }));
  let profile = "";
  const request: HtmlPageRequest = {
    html: "<p>x</p>",
    format: "pdf",
    browser: notABrowser,
    timeoutMs: 20000,
    profileRemoveMs: TEST_PROFILE_REMOVE_MS,
    onProfile: (dir) => {
      profile = dir;
    },
  };
  return { request, profile: () => profile };
}

/** The error that the promise rejects with. */
async function rejectionOf(work: Promise<unknown>): Promise<RenderError> {
  try {
    await work;
  } catch (err) {
    return err as RenderError;
  }
  throw new Error("the promise did not reject");
}

describe("a failure of the cleanup of renderHtmlPage never replaces the error of the render", () => {
  test("control: with a removal that works the error has no cause and the profile is gone", async () => {
    const { request, profile } = requestWithNoBrowser();
    const err = await rejectionOf(renderHtmlPage(request));
    expect(err.code).toBe("E_STAGE_MISSING");
    expect(err.cause).toBeUndefined();
    expect(existsSync(profile())).toBe(false);
  }, 30000);

  test("a removal that fails leaves the code and the message and becomes the cause", async () => {
    const { request, profile } = requestWithNoBrowser();
    const err = await rejectionOf(renderHtmlPage(request, { removeProfile: failingRemoval }));
    expect(err.code).toBe("E_STAGE_MISSING");
    expect((err.cause as Error).message).toBe(REMOVAL_FAILURE);
    // The test seam replaced the removal, so the real profile is still there. The test removes it.
    cleanups.push(() => rmSync(profile(), { recursive: true, force: true }));
    expect(existsSync(profile())).toBe(true);
  }, 30000);

  test("the same holds in a worker, which has a profile root", async () => {
    const jobDir = mkdtempSync(join(tmpdir(), "sciengjs-job-"));
    cleanups.push(() => rmSync(jobDir, { recursive: true, force: true }));
    setProfileRoot(jobDir);
    const { request } = requestWithNoBrowser();
    const err = await rejectionOf(renderHtmlPage(request, { removeProfile: failingRemoval }));
    expect(err.code).toBe("E_STAGE_MISSING");
    expect((err.cause as Error).message).toBe(REMOVAL_FAILURE);
  }, 30000);
});
