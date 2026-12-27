import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { dotToModel } from "./dot/route.ts";
import { observe, recordSlice } from "./recorder.ts";

test("scanning the tree does not count a read and restores the original fields", async () => {
  const model = await dotToModel("digraph D { a -> b; }");
  const before = Object.getOwnPropertyDescriptor(model, "root");
  const idle = await observe(model, () => {});
  expect(idle.read).toEqual([]);
  expect(idle.emitted).toContain("f041");
  expect(idle.emitted).not.toContain("core-032");
  const result = await observe(model, () => model.root.children?.length);
  expect(result.read).toEqual(["f003", "f022"]);
  expect(result.unread).toContain("f041");
  await expect(observe(model, () => { throw Error("stop"); })).rejects.toThrow("stop");
  expect(Object.getOwnPropertyDescriptor(model, "root")).toEqual(before);
});

test("the six prototype observations match the recorded manifest keys", async () => {
  const result = await recordSlice();
  expect(result.dot.read).toContain("f041");
  expect(result.markdown.read).toContain("core-019");
  expect(result.fits.read).toContain("f070");
  expect(result.fits.unread).toContain("f088");
  expect(result.fits.unread).toContain("core-002");
  expect(result.gpx.emitted).toContain("f072");
  expect(result.gpx.read).toContain("f077");
  expect(result.drawing.read).toContain("f035");
  expect(result.drawing.read).toContain("f027");
  expect(result.dxf.read).toContain("core-032");
  expect(result.dxf.read).toContain("core-034");
  expect(result.dxf.read).toContain("f031");
  expect(result.dxf.read).toContain("f084");
  expect(result.dxf.unread).toContain("f029");
  expect(result).toEqual(JSON.parse(readFileSync(new URL("./observed.json", import.meta.url), "utf8")));
});

test("every emitted field without a recorded read is on the section 9 keep-list", () => {
  const { total } = JSON.parse(readFileSync(new URL("./observed.json", import.meta.url), "utf8"));
  // Narrow to the keep-list groups encountered in these fixtures. In particular,
  // document.root and the non-position fields on an element need a real read.
  const kept = new Set([
    "core-001", "core-002", // comment
    "f001", "f002", "f004", "f006", "f007", // document headers, source and losses
    "f008", "f009", "f011", "f012", "f013", "f014", // header and bindings
    "f016", "f017", "f018", // source
    "f029", "f050", "f052", "f053", "f054", // position
    "f055", "f056", "f057", "f058", "f059", "f060", "f061", "f063", // loss and its path
    "f088", "f089", "f090", "f091", "f092", "f093", // chunk
  ]);
  expect(total.emitted.filter((key: string) => !total.read.includes(key) && !kept.has(key))).toEqual([]);
});
