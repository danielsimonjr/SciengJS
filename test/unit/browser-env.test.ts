import { expect, test } from "bun:test";
import { join } from "node:path";
import { browserEnv } from "../../src/browser/render.ts";

test("the browser environment keeps each variable and puts the crash database in the profile", () => {
  const env = browserEnv(join("job", "profile"), { PATH: "/bin", KEEP: "1" });
  expect(env).toEqual({ PATH: "/bin", KEEP: "1", BREAKPAD_DUMP_LOCATION: join("job", "profile", "Crashpad") });
});
