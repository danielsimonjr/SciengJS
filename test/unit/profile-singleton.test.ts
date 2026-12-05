import { describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, rmdirSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { removeProfile, singletonFolder } from "../../src/browser/profile.ts";

// Symbolic links need a privilege on Windows, and Chrome on Windows makes no singleton socket.
describe.skipIf(process.platform === "win32")("the singleton folder of a browser profile", () => {
  /** A profile with a SingletonSocket link into a singleton folder of a separate temporary folder, as Chrome makes it. */
  function makeCase(): { base: string; profile: string; singleton: string } {
    const base = mkdtempSync(join(tmpdir(), "sciengjs-singleton-test-"));
    const profile = join(base, "profile");
    const singleton = join(base, "tmp", "com.google.Chrome.AbC123");
    mkdirSync(profile);
    mkdirSync(singleton, { recursive: true });
    writeFileSync(join(singleton, "SingletonSocket"), "");
    symlinkSync(join(singleton, "SingletonSocket"), join(profile, "SingletonSocket"));
    return { base, profile, singleton };
  }

  test("singletonFolder names the folder of the SingletonSocket link", async () => {
    const { base, profile, singleton } = makeCase();
    try {
      expect(singletonFolder(profile)).toBe(singleton);
    } finally {
      await removeProfile(join(base, "tmp"), 0);
      await removeProfile(base, 0);
    }
  });

  test("removeProfile removes the singleton folder and the profile", async () => {
    const { base, profile, singleton } = makeCase();
    await removeProfile(profile, 0);
    expect(existsSync(singleton)).toBe(false);
    expect(existsSync(profile)).toBe(false);
    rmdirSync(join(base, "tmp"));
    rmdirSync(base);
  });

  test("a profile with no link has no singleton folder", () => {
    const base = mkdtempSync(join(tmpdir(), "sciengjs-singleton-test-"));
    expect(singletonFolder(base)).toBeUndefined();
    rmdirSync(base);
  });
});
