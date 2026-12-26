export const cases: Array<[string, string, (d: any) => void]> = [
  ["duplicate id", "duplicate or invalid id", (d) => { d.root.children[1].id = d.root.children[0].id; }],
  ["end names no element", "missing or cross-level target", (d) => { const e = d.root.children.find((c: any) => c.type === "graph:edge"); e.ends[0].ref = "nope"; }],
  ["type not namespaced", "undeclared vocabulary prefix", (d) => { d.root.children[0].type = "node"; }],
  ["unknown core field", "unknown field", (d) => { d.root.children[0].extra = 1; }],
  ["prop not in vocabulary", "undeclared property", (d) => { d.root.children[0].props = { colour: "red" }; }],
  ["nested object in a prop", "property type mismatch", (d) => { d.root.props.directed = { a: 1 }; }],
  ["data key of an absent vocabulary", "undeclared vocabulary prefix", (d) => { d.root.children[0].data = { "zzz:a": "b" }; }],
  ["array count != shape", "array shape mismatch", (d) => { d.root.children.push({ type: "graph:node", id: "zz", props: { members: { dtype: "string", shape: [3], dims: ["_member"], values: ["a"] } } }); }],
  ["dims count != rank", "dimension count differs from rank", (d) => { d.root.children.push({ type: "graph:node", id: "zz", props: { members: { dtype: "string", shape: [1], dims: [], values: ["a"] } } }); }],
  ["wrong role", "unknown end role", (d) => { const e = d.root.children.find((c: any) => c.type === "graph:edge"); e.ends[0].role = "from"; }],
  ["derived mark names no prop", "unknown derived field", (d) => { d.root.derived = ["nothing"]; }],
  ["required vocab unknown", "unknown required vocabulary", (d) => { d.vocabularies.missing = { id: "org.example.absent", required:true, version:"0.1",minVersion:"0.1" }; }],
];
