import { describe, expect, test } from "bun:test";
import { renderSysmlSvg } from "../../src/sysml/render.ts";
import { rejectionOf } from "../support/rejections.ts";
import { renderIsolated } from "../support/test-registry.ts";

// The bdd node of a part def shows the attributes of its whole base chain after its own attributes. An inherited
// attribute has the text "(from Base)" and a lighter colour. A redefined attribute shows once, as the child's.

const LIGHT = 'fill="#7f7f7f"';

interface Text {
  text: string;
  tag: string;
}

/** The text elements of an SVG, in document order, with the attributes of each element. */
function texts(svg: string): Text[] {
  return [...svg.matchAll(/<text\b([^>]*)>([^<]*)<\/text>/g)].map((m) => ({ tag: m[1]!, text: m[2]! }));
}

async function bdd(source: string): Promise<Text[]> {
  return texts((await renderSysmlSvg(source, {})).svg);
}

const FAMILY = [
  "part def Vehicle { attribute mass : Real; }",
  "part def Truck :> Vehicle { attribute payload : Real = 8000; }",
  "part def Pickup :> Truck { attribute bed = 2; }",
].join("\n");

describe("the bdd node shows the inherited attributes", () => {
  test("a node shows its own attributes, then the attributes of the base chain, nearest base first", async () => {
    const rows = (await bdd(FAMILY)).map((t) => t.text);
    const pickup = rows.indexOf("bed = 2");
    expect(pickup).toBeGreaterThanOrEqual(0);
    expect(rows.slice(pickup, pickup + 3)).toEqual(["bed = 2", "payload : Real = 8000 (from Truck)", "mass : Real (from Vehicle)"]);
    const truck = rows.indexOf("payload : Real = 8000");
    expect(rows.slice(truck, truck + 2)).toEqual(["payload : Real = 8000", "mass : Real (from Vehicle)"]);
  });

  test("an inherited row has a lighter colour than an own row", async () => {
    const all = await bdd(FAMILY);
    const from = all.filter((t) => t.text.includes("(from "));
    expect(from).toHaveLength(3);
    for (const row of from) expect(row.tag).toContain(LIGHT);
    for (const row of all.filter((t) => ["bed = 2", "payload : Real = 8000", "mass : Real"].includes(t.text))) {
      expect(row.tag).not.toContain(LIGHT);
    }
  });

  test("a node of a def with no base, and a def whose bases have no attribute, show no inherited row", async () => {
    const all = await bdd("part def Plain { attribute a : Real; }\npart def Empty;\npart def Child :> Empty { attribute b : Real; }");
    expect(all.some((t) => t.text.includes("(from "))).toBe(false);
    expect(all.map((t) => t.text)).toContain("b : Real");
  });

  test("a redefined attribute shows once, as the child's", async () => {
    const all = await bdd("part def Vehicle { attribute mass : Real; }\npart def Truck :> Vehicle { attribute mass : Real = 9000; }");
    const rows = all.map((t) => t.text);
    expect(rows.filter((r) => r.startsWith("mass"))).toEqual(["mass : Real", "mass : Real = 9000"]);
    expect(rows.some((r) => r.includes("(from "))).toBe(false);
  });

  test("an attribute that a middle base redefines shows once, as the nearest base's", async () => {
    const source = [
      "part def Vehicle { attribute mass : Real; }",
      "part def Truck :> Vehicle { attribute mass : Real = 9000; }",
      "part def Pickup :> Truck;",
    ].join("\n");
    const rows = (await bdd(source)).map((t) => t.text);
    expect(rows.filter((r) => r.includes("(from "))).toEqual(["mass : Real = 9000 (from Truck)"]);
  });

  test("the text of an attribute is escaped in the label", async () => {
    const rows = (await bdd('part def A { attribute s = "a<b&c"; }\npart def B :> A;')).map((t) => t.text);
    expect(rows).toContain("s = &quot;a&lt;b&amp;c&quot; (from A)");
  });

  test("the ports of a base stay out of the node of the child", async () => {
    const source = [
      "port def P;",
      "part def Base { attribute a : Real; port p : P; }",
      "part def Child :> Base;",
    ].join("\n");
    const rows = (await bdd(source)).map((t) => t.text);
    expect(rows.filter((r) => r.startsWith("port p"))).toHaveLength(1);
    expect(rows).toContain("a : Real (from Base)");
  });
});

describe("a cycle of specialization", () => {
  test("rejects with E_INPUT that names the part def, and no node is drawn", async () => {
    const err = await rejectionOf(renderIsolated({ type: "sysml", format: "svg", source: "part def A :> B;\npart def B :> A;" }, { allowNetwork: "none" }));
    expect(err.code).toBe("E_INPUT");
    expect(err.message).toMatch(/specialization of [AB] is a cycle/);
  });

  test("a part def that specializes itself rejects with E_INPUT", async () => {
    const err = await rejectionOf(renderIsolated({ type: "sysml", format: "svg", source: "part def A :> A;" }, { allowNetwork: "none" }));
    expect(err.code).toBe("E_INPUT");
    expect(err.message).toContain("specialization of A is a cycle");
  });
});
