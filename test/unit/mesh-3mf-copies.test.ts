/**
 * The copy limit of the 3MF model reader (design section "OBJ and 3MF") on models that are small as text and very large
 * as a build. The reader rejects each one before it copies a mesh, so each test ends at once. These tests are in their
 * own file: a reader with no copy limit does not end on them.
 */
import { expect, test } from "bun:test";
import { read3mfModel } from "../../src/mesh/threemf-model.ts";
import { rejection } from "../support/rejections.ts";
import { modelOf } from "../support/threemf-files.ts";

const TRIANGLE =
  ' <object id="1">\n  <mesh>\n   <vertices>\n    <vertex x="0" y="0" z="0"/>\n    <vertex x="1" y="0" z="0"/>\n    <vertex x="0" y="1" z="0"/>\n   </vertices>\n' +
  '   <triangles>\n    <triangle v1="0" v2="1" v3="2"/>\n   </triangles>\n  </mesh>\n </object>\n';
const EMPTY = ' <object id="1">\n  <components>\n  </components>\n </object>\n';
/** The objects 2 to `last`. Each one holds the object before it two times. */
function doubles(last: number): string {
  let out = "";
  for (let id = 2; id <= last; id++) out += ` <object id="${id}">\n  <components>\n   <component objectid="${id - 1}"/>\n   <component objectid="${id - 1}"/>\n  </components>\n </object>\n`;
  return out;
}
const fault = (xml: string, maxFacets: number): string => {
  const err = rejection(() => read3mfModel(xml, maxFacets, 65536));
  return `${err.code}: ${err.message}`;
};
const COPIES = "E_LIMIT: the build of the 3mf model gives more than 65536 copies of objects; the limit is 65536";

test("21 objects that give 2097151 copies of one triangle reject before the reader copies a mesh", () => {
  const started = performance.now();
  expect(fault(modelOf(TRIANGLE + doubles(21), ' <item objectid="21"/>\n'), 100000000)).toBe(COPIES);
  expect(performance.now() - started).toBeLessThan(2000);
});

test("40 objects with no mesh that give 2^40 copies reject, though they hold no triangle", () => {
  const started = performance.now();
  expect(fault(modelOf(EMPTY + doubles(40), ' <item objectid="40"/>\n'), 1000)).toBe(COPIES);
  expect(performance.now() - started).toBeLessThan(2000);
});

test("200 objects in a chain of doubles give a count that is not an exact number, and the reader rejects", () => {
  expect(fault(modelOf(TRIANGLE + doubles(200), ' <item objectid="200"/>\n'), 1000)).toBe(COPIES);
});
