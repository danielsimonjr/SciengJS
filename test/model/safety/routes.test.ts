import { expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { routes, helpers, fileExports } from "../routes.ts";
import { hostile, run } from "./validator.ts";

const src = new URL("../../../src/", import.meta.url);

test("every model export belongs to the file API, a validator route or an internal helper", () => {
  const found: string[] = [];
  const scanner = new Bun.Transpiler({ loader: "ts" });
  for (const path of readdirSync(src, { recursive: true, encoding: "utf8" })) {
    if (!path.endsWith(".ts")) continue;
    const file = path.replaceAll("\\", "/");
    const text = readFileSync(new URL(file, src), "utf8");
    const { imports, exports } = scanner.scan(text);
    if (!file.startsWith("model/")) {
      for (const dependency of imports) {
        // MDZ needs duplicate-key rejection and JCS for manifest digests. Allow just the two pure helpers.
        if (file === "mdz/manifest.ts" && dependency.path === "../model/json.ts") {
          expect(dependency.kind).toBe("import-statement");
          expect(imports.filter(item => item.path === dependency.path)).toHaveLength(1);
          expect(text).toContain('import { parseModelJson, writeModelJson } from "../model/json.ts";');
          continue;
        }
        if (["outline/model.ts", "interchange/files.ts", "interchange/backend.ts"].includes(file) && dependency.path === "../model/index.ts") {
          expect(dependency.kind).toBe("import-statement");
          continue;
        }
        expect(dependency.path, file).not.toMatch(/(?:^|\/)model\//);
      }
      if (file === "limits.ts" || file === "errors.ts") {
        for (const dependency of imports) expect(dependency.path).toMatch(/^\.\/(?:limits|errors)\.ts$/);
      }
      continue;
    }
    for (const dependency of imports) {
      expect(dependency.kind).toBe("import-statement");
      expect(dependency.path, file).toMatch(/^(?:\.\/[a-z]+\.ts|\.\.\/(?:limits|errors)\.ts|node:(?:crypto|zlib))$/);
    }
    expect(text, file).not.toMatch(/\b(?:eval|Function|fetch|WebSocket|require|import)\s*\(/);
    for (const name of exports) found.push(file + "#" + name);
  }
  expect(found.sort()).toEqual([...fileExports, ...helpers, ...routes.map(route => route.entry)].sort());
});

for (const route of routes) {
  test(route.entry + " rejects an attempt to change the network policy in document data", async () => {
    const doc = { ...hostile, request: { "test:allowNetwork": "all" } };
    await expect(run(route, doc)).rejects.toMatchObject({ code: "E_INPUT" });
  });

  test(route.entry + " keeps the fixed URL and active media as data under the no-network policy", async () => {
    expect(route.format).toBe("validate");
    const report = await run(route, hostile);
    expect(report).toEqual({ network: 0, scripts: 0, warnings: [], unchanged: true });
  });
}
