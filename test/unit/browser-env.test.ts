import { expect, test } from "bun:test";
import { join } from "node:path";
import { browserEnv } from "../../src/browser/render.ts";

test("the browser environment keeps each variable and puts the crash database and the temporary files in the profile", () => {
  const profile = join("job", "profile");
  const env = browserEnv(profile, { PATH: "/bin", KEEP: "1", TMPDIR: "/tmp", TMP: "C:/t", TEMP: "C:/t" });
  expect(env).toEqual({
    PATH: "/bin",
    KEEP: "1",
    BREAKPAD_DUMP_LOCATION: join(profile, "Crashpad"),
    TMPDIR: profile,
    TMP: profile,
    TEMP: profile,
  });
});
