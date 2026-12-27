import { writeModelJson } from "../../src/model/json.ts";

const scieng = { version: "0.1", minVersion: "0.1" };

// The test vocabulary permits a chain that ends with an embedded document.
// It needs no runtime dependency and no public input type.
export const registry = {
  test: { name: "test", kinds: { group: { props: {}, children: ["test:group", "core:embed"] } } },
};
export const options = { maxModelDepth: 1024 };

export function nested(embeds: number, depth: number): string {
  const vocabularies = { test: { ...scieng, id: "test", required: true } };
  let root: object = { type: "test:group" };
  for (let i = 0; i <= embeds; i++) {
    if (i) root = { type: "core:embed", scieng, vocabularies, source: { type: "test", bytes: 0 }, root };
    for (let level = 1; level < depth; level++) root = { type: "test:group", children: [root] };
  }
  return writeModelJson({ scieng, vocabularies, root });
}

export function opaqueText(): string {
  const header = JSON.stringify({ scieng, vocabularies: { x: { ...scieng, id: "org.example", required: false } } });
  const before = header.slice(0,-1) + ',"root":{"type":"x:item","props":{"detail":';
  const text = before + "[".repeat(32765) + "]".repeat(32765) + "}}}";
  return text;
}
