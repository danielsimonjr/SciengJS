import { expect, test } from "bun:test";
import { documents } from "./documents.ts";
import { documentsCaps, documentsNotes, documentsSize } from "./documents-size.ts";

test("document generators and notes cover each reader", () => {
  expect(Object.keys(documentsSize).sort()).toEqual(Object.keys(documents).sort());
  expect(Object.keys(documentsNotes).sort()).toEqual(Object.keys(documents).sort());
});

for (const type of ["math", "mathml", "html", "markdown", "mdz", "ipynb", "tikz", "lean", "yaml"]) {
  test(type + " repeats full structures up to the target or reader cap", async () => {
    const target = Math.min(16384, documentsCaps[type]?.bytes ?? Infinity);
    const source = await documentsSize[type](target);
    expect(source.length).toBeGreaterThan(target * 0.8);
    expect(source.length).toBeLessThanOrEqual(target);
    expect(await documents[type](source)).toBeDefined();
  });
}

test("the Lean probe stops at the last complete pair of declarations", async () => {
  const source = documentsSize.lean(1048576);
  expect(source.length).toBe(documentsCaps.lean.bytes);
  const outline = await documents.lean(source);
  expect(outline).toHaveProperty("imports", ["Std"]);
  expect(outline).toHaveProperty("declarations.length", 9998);
  const next = Buffer.concat([source, Buffer.from("def a := 1\ndef b := 2\n")]);
  const read = async () => documents.lean(next);
  await expect(read()).rejects.toMatchObject({ code: "E_LIMIT", limit: "maxLeanEntries" });
});
