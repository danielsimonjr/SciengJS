import { afterEach, describe, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { forgetBrowser, makeProfile, readBrowserRecords, recordBrowser, removeProfile, seedProfile, setProfileRoot } from "../../src/browser/profile.ts";
import { rejectionOf } from "../support/rejections.ts";

const roots: string[] = [];
const root = (): string => {
  const folder = mkdtempSync(join(tmpdir(), "scieng-profile-test-"));
  roots.push(folder);
  return folder;
};
afterEach(() => {
  setProfileRoot(undefined);
  for (const folder of roots.splice(0)) rmSync(folder, { recursive: true, force: true });
});

describe("the logon check of Chrome on Windows", () => {
  // Chrome logs on with an empty password when its profile does not know that the password is older than its last check.
  // Each such logon fails and counts for the lockout of the account, so ten renders could lock the account of the user.
  const NOW = Date.UTC(2026, 11, 23, 5, 0, 0);

  test("a new profile on Windows says that the password was checked now, in microseconds since 1601", () => {
    const folder = root();
    seedProfile(folder, "win32", NOW);
    expect(readdirSync(folder)).toEqual(["Local State"]);
    expect(JSON.parse(readFileSync(join(folder, "Local State"), "utf8"))).toEqual({
      password_manager: { os_password_blank: false, os_password_last_changed: "13442475600000000" },
    });
  });

  test("a new profile on another system stays empty", () => {
    for (const platform of ["linux", "darwin"] as const) {
      const folder = root();
      seedProfile(folder, platform, NOW);
      expect(readdirSync(folder)).toEqual([]);
    }
  });

  test("each profile of a render has the check of this moment on Windows, and each render has its own folder", () => {
    const folder = root();
    const before = Date.now();
    const profiles = Array.from({ length: 12 }, () => makeProfile(folder));
    expect(new Set(profiles).size).toBe(12);
    for (const profile of profiles) {
      if (process.platform !== "win32") {
        expect(readdirSync(profile)).toEqual([]);
        continue;
      }
      const state = JSON.parse(readFileSync(join(profile, "Local State"), "utf8")) as { password_manager: { os_password_last_changed: string } };
      expect(Number(state.password_manager.os_password_last_changed) / 1000 - 11644473600000).toBeGreaterThanOrEqual(before - 1);
    }
  });
});

describe("the record of a browser id", () => {
  test("recordBrowser writes the id and the image into the profile root, and forgetBrowser removes it", () => {
    const folder = root();
    setProfileRoot(folder);
    recordBrowser(4321, "chrome.exe");
    expect(readdirSync(folder)).toEqual(["browser-4321.pid"]);
    expect(JSON.parse(readFileSync(join(folder, "browser-4321.pid"), "utf8"))).toEqual({ pid: 4321, image: "chrome.exe" });
    forgetBrowser(4321);
    expect(readdirSync(folder)).toEqual([]);
    forgetBrowser(4321);
  });

  test("with no profile root nothing is written", () => {
    const folder = root();
    setProfileRoot(undefined);
    recordBrowser(4321, "chrome.exe");
    forgetBrowser(4321);
    expect(readdirSync(folder)).toEqual([]);
  });

  test("readBrowserRecords reads each record and names each file that it cannot read", () => {
    const folder = root();
    setProfileRoot(folder);
    recordBrowser(11, "chrome.exe");
    recordBrowser(12, "chrome");
    writeFileSync(join(folder, "browser-13.pid"), "not json");
    writeFileSync(join(folder, "browser-14.pid"), JSON.stringify({ pid: -1, image: "chrome" }));
    writeFileSync(join(folder, "browser-15.pid"), JSON.stringify({ pid: 15 }));
    writeFileSync(join(folder, "other-file"), "x");
    const { records, unreadable } = readBrowserRecords(folder);
    expect(records.map((record) => record.pid).sort()).toEqual([11, 12]);
    expect(unreadable.map((entry) => entry.file).sort()).toEqual(["browser-13.pid", "browser-14.pid", "browser-15.pid"]);
    for (const entry of unreadable) expect(entry.reason.length).toBeGreaterThan(0);
  });

  test("a folder that does not exist has no records", () => {
    expect(readBrowserRecords(join(tmpdir(), "scieng-no-such-folder-xyz"))).toEqual({ records: [], unreadable: [] });
  });
});

/** A remove function that throws the given code for the first `failures` calls, then works. */
function removeThat(failures: number, code: string): { remove: (path: string) => void; calls: () => number } {
  let calls = 0;
  return {
    remove: () => {
      calls += 1;
      if (calls <= failures) throw Object.assign(new Error(`${code}: held`), { code });
    },
    calls: () => calls,
  };
}

describe("removeProfile with its own retry window", () => {
  test("a folder that is free goes at the first try", async () => {
    const fake = removeThat(0, "EBUSY");
    await removeProfile("/x/profile", 5000, fake.remove);
    expect(fake.calls()).toBe(1);
  });

  test("a held folder is retried inside the window and then goes", async () => {
    const fake = removeThat(2, "EBUSY");
    await removeProfile("/x/profile", 5000, fake.remove);
    expect(fake.calls()).toBe(3);
  });

  test("a folder that stays held for the whole window rejects with E_INTERNAL after the window, not before", async () => {
    const fake = removeThat(1000, "EPERM");
    const started = Date.now();
    const err = await rejectionOf(removeProfile("/x/profile", 600, fake.remove));
    const took = Date.now() - started;
    expect(err).toMatchObject({ code: "E_INTERNAL" });
    expect(err.message).toContain("cannot remove the browser profile /x/profile");
    expect(took).toBeGreaterThanOrEqual(550);
    expect(took).toBeLessThan(5000);
    expect(fake.calls()).toBeGreaterThan(1);
  });

  test("a window of 0 tries once", async () => {
    const fake = removeThat(1000, "ENOTEMPTY");
    const err = await rejectionOf(removeProfile("/x/profile", 0, fake.remove));
    expect(err).toMatchObject({ code: "E_INTERNAL" });
    expect(fake.calls()).toBe(1);
  });

  test("an error that is not a hold rejects at once", async () => {
    const fake = removeThat(1000, "EACCES");
    const err = await rejectionOf(removeProfile("/x/profile", 5000, fake.remove));
    expect(err).toMatchObject({ code: "E_INTERNAL" });
    expect(fake.calls()).toBe(1);
  });

  test("a window that is not a number of milliseconds rejects with E_CONFIG and removes nothing", async () => {
    for (const bad of [Number.NaN, -1, undefined as unknown as number, Number.POSITIVE_INFINITY]) {
      const fake = removeThat(0, "EBUSY");
      const err = await rejectionOf(removeProfile("/x/profile", bad, fake.remove));
      expect(err).toMatchObject({ code: "E_CONFIG" });
      expect(fake.calls()).toBe(0);
    }
  });

  test("the real folder goes", async () => {
    const folder = root();
    writeFileSync(join(folder, "a"), "x");
    await removeProfile(folder, 1000);
    expect(existsSync(folder)).toBe(false);
  });
});
