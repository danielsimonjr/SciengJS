export const cases: Array<[string, (d: any) => void]> = [
  ["duplicate id", (d) => { d.root.children[1].id = d.root.children[0].id; }],
  ["end names no element", (d) => { const e = d.root.children.find((c: any) => c.type === "graph:edge"); e.props.ends[0].ref = "nope"; }],
  ["type not namespaced", (d) => { d.root.children[0].type = "node"; }],
  ["unknown core field", (d) => { d.root.children[0].extra = 1; }],
  ["prop not in vocabulary", (d) => { d.root.children[0].props = { colour: "red" }; }],
  ["nested object in a prop", (d) => { d.root.props.directed = { a: 1 }; }],
  ["data key of an absent vocabulary", (d) => { d.root.children[0].data = { "zzz:a": "b" }; }],
  ["array count != shape", (d) => { d.root.children.push({ type: "graph:node", id: "zz", props: { members: { dtype: "string", shape: [3], dims: ["member"], values: ["a"] } } }); }],
  ["dims count != rank", (d) => { d.root.children.push({ type: "graph:node", id: "zz", props: { members: { dtype: "string", shape: [1], dims: [], values: ["a"] } } }); }],
  ["wrong role", (d) => { const e = d.root.children.find((c: any) => c.type === "graph:edge"); e.props.ends[0].role = "from"; }],
  ["derived mark names no prop", (d) => { d.root.derived = ["nothing"]; }],
  ["required vocab not used", (d) => { d.vocabularies.required.push("chem@1"); }],
];
