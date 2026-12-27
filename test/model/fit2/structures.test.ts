import { expect, test } from "bun:test";
import { fixture } from "./fixtures.ts";
import { structures, positions } from "./structures.ts";

test("the network reader keeps ordered attributes, end keys and warnings", async () => {
  const graph = await structures.graphml(fixture("graphml"));
  expect(graph).toMatchObject({
    nodes: [expect.objectContaining({ attributes: new Map([["name", "Pump"]]) }), expect.anything(), expect.anything()],
    edges: [expect.objectContaining({ source: 0, target: 1 }), expect.objectContaining({ source: 1, target: 2 })],
    warnings: expect.arrayContaining([expect.any(String)]),
  });
});

test("chemistry records carry the parsed atoms and bonds without a source copy", async () => {
  const molecule = await structures.mol(fixture("mol"));
  expect(molecule).toMatchObject({
    atoms: expect.arrayContaining([expect.objectContaining({ element: "N", charge: 1 }), expect.objectContaining({ element: "O", charge: -1 })]),
    bonds: expect.arrayContaining([expect.objectContaining({ order: 2 })]),
  });
  const records = await structures.sdf(fixture("sdf")) as object[];
  expect(records).toHaveLength(5);
  for (const record of records) {
    expect(record).not.toHaveProperty("molfile");
    expect(record).toHaveProperty("molecule.atoms.0.element");
  }
});

test("the structure mappings keep source lines apart from drawing coordinates", async () => {
  expect(Object.keys(structures)).toHaveLength(22);
  expect([...positions].sort()).toEqual([
    "cmmn", "dxf", "gexf", "graphml", "mermaid", "modelica", "scxml", "sdf", "sysml",
  ]);
  const model = await structures.mermaid(fixture("mermaid"));
  expect(model).toHaveProperty("model.events.0.branches.0.events.0", expect.objectContaining({
    from: "User", to: "Server", text: "Poll", line: 5,
  }));
  const sysml = await structures.sysml(fixture("sysml"));
  expect(sysml).toHaveProperty("partDefs.2.parts.0", { name: "brake", type: "Brake", line: 11, column: 3 });
  const drawing = await structures.dxf(fixture("dxf"));
  expect(drawing).toHaveProperty("entities.0.line", 15);
  expect(drawing).toHaveProperty("entities.0.vertices.0", { x: 20, y: 10, bulge: 0 });
});

test("a SMILES ring has indexed bonds and no source string", async () => {
  const caffeine = await structures.smiles(fixture("smiles"));
  expect(caffeine).toHaveProperty("atoms.length", 14);
  expect(caffeine).toHaveProperty("bonds.length", 15);
  expect(caffeine).not.toHaveProperty("text");
});
