import { expect, test } from "bun:test";
import { LIMITS, type LimitId } from "../../../src/limits.ts";
import { routes } from "../routes.ts";
import { hostile, pack, run, version } from "./validator.ts";

const vocab = (id: string) => ({ ...version, id, required: true });
function doc(id: string, root: object) {
  return { scieng: version, vocabularies: { [id]: vocab(id) }, root };
}
const group = (...children: object[]) => doc("test", { type: "test:group", children });
const embed = (child: object) => ({ type: "core:embed", source: { type: "test", bytes: 0 }, ...child });
const axis = (name: string) => ({ type: "core:axis", props: { name, length: 2 } });
const array = (rank: number) => doc("data", {
  type: "data:column", props: { values: {
    dtype: "uint8", shape: [2, ...Array(rank - 1).fill(1)], dims: Array(rank).fill("_i"), values: [1, 2],
  } },
});
const links = (count: number) => ({
  scieng: version, root: { type: "core:comment", levels: [{
    name: "layout", origin: "lowering", digest: "sha256:" + "0".repeat(64),
    node: { type: "core:comment", from: Array.from({ length: count }, (_, i) => ({ id: "absent" + i })) },
  }] },
});
const use = (ref: string) => ({ type: "core:use", ends: [{ role: "definition", ref }] });
const drawing = doc("draw", { type: "draw:drawing", children: [
  { type: "draw:block", id: "a", children: [{ type: "draw:line" }] },
  { type: "draw:block", id: "b", children: [use("a")] }, use("b"),
] });
const edge = doc("graph", { type: "graph:graph", children: [
  { type: "graph:node", id: "n" },
  { type: "graph:edge", ends: [{ role: "tail", ref: "n" }, { role: "head", ref: "n" }] },
] });
let deep: unknown = [];
for (let i = 0; i < LIMITS.maxJsonDepth.default; i++) deep = [deep];

const cases: Partial<Record<LimitId, object>> = {
  maxModelBytes: hostile, maxJsonValues: hostile, maxModelDepth: hostile, maxModelElements: hostile,
  maxStringBytes: hostile, maxSourceBytes: hostile, maxEnds: edge,
  maxVocabularies: { ...hostile, vocabularies: { ...hostile.vocabularies, graph: vocab("graph") } },
  maxAxes: group(axis("x"), axis("y")), maxArrayDim: array(1), maxArrayElements: array(1),
  maxInlineBytes: array(1), maxArrayRank: array(LIMITS.maxArrayRank.default + 1),
  maxUseDepth: drawing, maxExpansion: drawing,
  maxEmbeds: group(embed(group()), embed(group())), maxEmbedDepth: group(embed(group(embed(group())))),
  maxFromLinks: links(LIMITS.maxFromLinks.default + 1),
  maxJsonDepth: { scieng: version, root: { type: "core:comment", props: { text: deep } } },
};

test("every validator limit is exercised or has a specific non-rejection policy", () => {
  const ids = Object.keys(LIMITS).filter(id => LIMITS[id as LimitId].stage === "model" || id === "maxSourceBytes");
  // The validator stops at the first error. It has no report-producing route at P1.
  expect(ids.sort()).toEqual([...Object.keys(cases), "maxChunks", "maxArrayBytes", "maxWarnings", "maxReportErrors"].sort());
});

for (const route of routes) {
  for (const [limit, input] of Object.entries(cases)) {
    test(route.entry + " returns " + limit + " through the worker", async () => {
      const overrides = LIMITS[limit as LimitId].key ? { [limit]: 1 } : {};
      // A failure while creating the input must not count as a worker rejection.
      const binary = route.input === "scng" ? pack(input) : undefined;
      await expect(run(route, input, overrides, binary)).rejects.toMatchObject({ code: "E_LIMIT", limit });
    });
  }
  test(route.entry + " bounds warnings with one omission summary", async () => {
    expect((await run(route, links(3), { maxWarnings: 1 })).warnings).toEqual(["unresolved source link", "and 2 more"]);
  });
  if (route.input === "scng") {
    for (const limit of ["maxChunks", "maxArrayBytes"] as const) {
      test(route.entry + " returns " + limit + " for binary storage", async () => {
        const refs = [{}, {}];
        const doc = group(...refs.map(chunk => ({ type: "core:opaque", props: { mediaType: "image/png", chunk } })));
        const bytes = pack(doc, new Map(refs.map(ref => [ref, new Uint8Array(524288)])));
        await expect(run(route, doc, { [limit]: LIMITS[limit].minimum }, bytes)).rejects.toMatchObject({ code: "E_LIMIT", limit });
      });
    }
  }
}
