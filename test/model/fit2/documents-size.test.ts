import { expect, test } from "bun:test";
import { documents } from "./documents.ts";
import { documentsCaps, documentsNotes, documentsSize } from "./documents-size.ts";

test("document generators and notes cover each reader", () => {
  expect(Object.keys(documentsSize).sort()).toEqual(Object.keys(documents).sort());
  expect(Object.keys(documentsNotes).sort()).toEqual(Object.keys(documents).sort());
});

for (const type of ["math", "mathml", "html", "markdown", "ipynb", "tikz"]) {
  test(type + " repeats full structures up to the target or reader cap", async () => {
    const target = Math.min(16384, documentsCaps[type]?.bytes ?? Infinity);
    const source = await documentsSize[type](target);
    expect(source.length).toBeGreaterThan(target * 0.8);
    expect(source.length).toBeLessThanOrEqual(target);
    expect(await documents[type](source)).toBeDefined();
  });
}
