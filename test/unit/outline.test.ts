import { expect, test } from "bun:test";
import { check, render } from "../../src/index.ts";
import { parseYaml } from "../../src/yaml/index.ts";

const decode = (bytes: Uint8Array) => new TextDecoder().decode(bytes);

test("a YAML value preserves null and distinct escaped keys through JSON", async () => {
  const source = String.raw`{"a\u0000": null, "a�": 1}`;
  const json = await render({ type: "yaml", source, format: "json" });
  expect(JSON.parse(decode(json.bytes))).toEqual({ schema: "yaml", version: 1, source: "yaml", value: parseYaml(source) });
});

test("the public check reports bad input in each language", async () => {
  for (const [type, source] of [["lean", "def"], ["yaml", "a: 1\na: 2"]] as const) {
    const result = await check({ type, source });
    expect(result.diagnostics[0]?.code).toBe("E_INPUT");
  }
});

test("outline markup cannot insert script or break the Markdown block", async () => {
  const source = "unsafe: |\n  </pre><script>bad()</script>\n  ~~~\n  ```\n";
  for (const format of ["svg", "html", "mathml", "md"] as const) {
    const result = decode((await render({ type: "yaml", format, source })).bytes);
    if (format === "md") expect(result).toContain("      </pre>");
    else {
      expect(result).not.toContain("<script>");
      expect(result).toContain("&lt;script&gt;");
    }
  }
});

test("drawings report clipped text and reject excessive rows without restricting data exports", async () => {
  const long = await render({ type: "yaml", format: "svg", source: "a".repeat(1024) });
  expect(long.warnings.join(" ")).toContain("shortened");
  const source = "- item\n".repeat(200);
  for (const format of ["svg", "mathml", "stl"] as const) {
    await expect(render({ type: "yaml", source, format })).rejects.toMatchObject({ code: "E_LIMIT", limit: "maxOutlineRows" });
  }
  const result = await render({ type: "yaml", source, format: "json" });
  expect(JSON.parse(decode(result.bytes)).value).toHaveLength(200);
});
