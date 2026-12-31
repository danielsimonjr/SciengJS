import { afterEach, describe, expect, test } from "bun:test";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { RenderError } from "../../src/errors.ts";
import { JOB_PREFIX, setProfileRoot } from "../../src/browser/profile.ts";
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

/**
 * Removes the job folder that holds the profile, and only a folder of the job prefix: a profile in any other folder (the
 * temporary folder of the system) goes alone, so that a wrong path never removes a shared folder.
 */
function removeOwnJob(profile: string): void {
  if (profile === "") return;
  const folder = basename(dirname(profile)).startsWith(JOB_PREFIX) ? dirname(profile) : profile;
  rmSync(folder, { recursive: true, force: true });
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
    // The seam replaced the removal of the profile, but the render owns its job folder and its reap removes the folder.
    cleanups.push(() => removeOwnJob(profile()));
    expect(basename(dirname(profile())).startsWith(JOB_PREFIX)).toBe(true);
    expect(existsSync(dirname(profile()))).toBe(false);
  }, 30000);

  test("a direct caller gets a reap of its own job folder, and a reap problem is reported with the path of the folder", async () => {
    const { request, profile } = requestWithNoBrowser();
    const reaped: string[] = [];
    const err = await rejectionOf(
      renderHtmlPage(request, {
        reapJob: async (folder) => {
          reaped.push(folder);
          return ["the folder is held"];
        },
      }),
    );
    cleanups.push(() => removeOwnJob(profile()));
    expect(err.code).toBe("E_STAGE_MISSING");
    expect(reaped).toEqual([dirname(profile())]);
    expect(err.cause).toBeInstanceOf(Error);
    expect((err.cause as Error).message).toBe(`cleanup of the job folder ${dirname(profile())} failed: the folder is held`);
  }, 30000);

  test("a missing executable leaves a job folder to reap but no process to sweep", async () => {
    const { request, profile } = requestWithNoBrowser();
    const sweeps: Array<boolean | undefined> = [];
    const err = await rejectionOf(
      renderHtmlPage({ ...request, browser: request.browser + ".missing" }, {
        reapJob: async (_folder, _waitMs, deps) => (sweeps.push(deps?.mustSweep), []),
      }),
    );
    cleanups.push(() => removeOwnJob(profile()));
    expect(err.code).toBe("E_STAGE_MISSING");
    expect(sweeps).toEqual([false]);
  }, 30000);

  test("a direct caller whose browser process started asks its reap for the sweep, on each system", async () => {
    // The node program exits at once on the flags of a browser, but its process started, so a helper can name the job folder.
    const { request, profile } = requestWithNoBrowser();
    const sweeps: Array<boolean | undefined> = [];
    await rejectionOf(
      renderHtmlPage({ ...request, browser: process.execPath }, {
        reapJob: async (_folder, _waitMs, deps) => (sweeps.push(deps?.mustSweep), []),
      }),
    );
    cleanups.push(() => removeOwnJob(profile()));
    expect(sweeps).toEqual([true]);
  }, 30000);

  test("a render in a worker leaves the reap to the parent", async () => {
    const jobDir = mkdtempSync(join(tmpdir(), "sciengjs-job-"));
    cleanups.push(() => rmSync(jobDir, { recursive: true, force: true }));
    setProfileRoot(jobDir);
    const { request } = requestWithNoBrowser();
    const reaped: string[] = [];
    await rejectionOf(renderHtmlPage(request, { reapJob: async (folder) => (reaped.push(folder), []) }));
    expect(reaped).toEqual([]);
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
