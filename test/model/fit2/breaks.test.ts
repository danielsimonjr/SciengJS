import { expect, test } from "bun:test";
import type { Entry } from "../../../src/model/manifest.ts";
import type { Snapshot } from "../history.ts";
import { cumulative, enforce, validateTags } from "./breaks.ts";

function entry(key: string, type = "text"): Entry {
  return { key, name: key, type, required: false, default: null, formula: null, since: "0.1" };
}

function tree(core: Entry[], base: Entry[] = [], container: Entry[] = []): Snapshot {
  const parts = [
    { part: "core", version: "0.1", entries: core },
    { part: "graph", version: "0.1", entries: base },
    { part: "container", version: "0.1", entries: container },
  ];
  return { parts, entries: parts.flatMap(p => p.entries), results: { file: { model: "old" } }, vectors: {} };
}

const record = (units: string[], adds: string[] = []) => ({ units, adds, note: "Update", results: [] });

test("a revert retains core, container and base breaks and the earlier additions", () => {
  const first = tree([entry("name")], [entry("graph")], [entry("chunk")]);
  const edited = tree([{ ...entry("name"), name: "renamed" }, entry("order")]);
  const counts = cumulative(first, [
    { sha: "a", tree: edited, records: { edit: record(["name", "graph", "chunk"], ["order"]) } },
    { sha: "b", tree: first, records: { revert: record(["name", "graph", "chunk"], ["order"]) } },
  ]);
  expect(counts.p1b).toEqual({ units: ["chunk", "name"], adds: ["order"] });
  expect(counts.base).toEqual({ units: ["graph"], adds: [] });
  expect(counts.slice).toEqual({ units: [], adds: [] });
});

test("declared behaviour changes, errata and changes to a named rule count once per key", () => {
  const first = tree([entry("rule", "vector"), entry("check")], [entry("key")]);
  first.vectors.rule = [{ input: "a", expected: "x" }, { input: "b", expected: "y" }];
  const second = structuredClone(first);
  second.vectors.rule = [];
  const counts = cumulative(first, [
    { sha: "a", tree: second, records: { rule: record(["check", "rule"]) } },
    { sha: "b", tree: second, records: { repair: { ...record(["check", "key"]), repairs: "rule" } } },
  ]);
  expect(counts.p1b.units).toEqual(["check", "rule"]);
  expect(counts.base.units).toEqual(["key"]);
});

test("P1b starts a new core row and retains the base row and its original start", () => {
  const first = tree([entry("name")], [entry("kind")]);
  const second = tree([entry("name"), entry("order")], [entry("kind"), entry("label")]);
  const last = tree([entry("name")], [entry("kind")]);
  const counts = cumulative(first, [
    { sha: "second", tree: second, records: { a: record(["name", "kind"], ["order", "label"]) } },
    { sha: "tip", tree: last, records: { b: record(["name"]) } },
  ], "second");
  expect(counts.p1b).toEqual({ units: ["name"], adds: ["order"] });
  expect(counts.slice).toEqual({ units: ["name", "order"], adds: [] });
  expect(counts.base).toEqual({ units: ["kind"], adds: ["label"] });
});

test("a changed result of the start tree promotes a new key to a unit", () => {
  const first = tree([entry("name")]);
  const next = tree([entry("name"), entry("order")]);
  next.results.file.model = "new";
  const results = [{ id: "file", old: first.results.file, next: next.results.file, link: "order" }];
  const counts = cumulative(first, [{ sha: "tip", tree: next, records: {
    event: { ...record([], ["order"]), results },
  } }]);
  expect(counts.p1b.units).toEqual(["order"]);
});

test("a limit default and a new vector appear as additions", () => {
  const first = tree([entry("size", "limit"), entry("rule", "vector")]);
  const changed = structuredClone(first);
  changed.entries[0].default = 100;
  changed.vectors.rule = [{ input: "a", expected: "a" }];
  const counts = cumulative(first, [{ sha: "tip", tree: changed, records: {} }]);
  expect(counts.p1b).toEqual({ units: [], adds: ["rule", "size"] });
});

test("unknown record keys and moves between core and base fail closed", () => {
  const first = tree([entry("name")]);
  expect(() => cumulative(first, [{ sha: "a", tree: first, records: { bad: record(["missing"]) } }])).toThrow();
  expect(() => cumulative(first, [{ sha: "a", tree: tree([], [entry("name")]), records: {} }])).toThrow();
  expect(() => cumulative(first, [], "missing")).toThrow();
});

test("the stop conditions apply above 5, 3 and 10 distinct units", () => {
  const row = (n: number) => ({ units: Array.from({ length: n }, (_, i) => "key" + i), adds: ["extra"] });
  const boundary = { p1b: row(5), slice: row(3), base: row(10) };
  expect(() => enforce(boundary)).not.toThrow();
  for (const name of ["p1b", "slice", "base"] as const) {
    expect(() => enforce({ ...boundary, [name]: row(boundary[name].units.length + 1) })).toThrow(name);
  }
});

test("only ordered snapshot tags on the first-parent chain are valid", () => {
  const chain = ["p1", "second", "a", "b"];
  expect(() => validateTags(chain, { p1b: "second", "slice-end-01": "a", "slice-end-02": "b" })).not.toThrow();
  for (const tags of [
    { accidental: "a" }, { "slice-end-01": "a" }, { p1b: "second", "slice-end-02": "b" },
    { p1b: "a", "slice-end-01": "second" }, { p1b: "second", "slice-end-01": "other" },
  ]) expect(() => validateTags(chain, tags)).toThrow();
});

test("an added kind and its required field stay additions, even across separate changes", () => {
  const original = entry("core:original", "kind");
  const kind = entry("core:new", "kind");
  const field = { ...entry("core:new.name"), required: true };
  const other = { ...entry("core:original.name"), required: true };
  const first = tree([original]);
  const second = tree([original, kind]);
  const last = tree([original, kind, field, other]);
  const counts = cumulative(first, [
    { sha: "a", tree: second, records: { a: record([], [kind.key]) } },
    { sha: "b", tree: last, records: { b: record([other.key], [field.key]) } },
  ]);
  expect(counts.p1b).toEqual({ units: [other.key], adds: [kind.key, field.key] });
});

test("a sixth break still stops the row after a full revert", () => {
  const first = tree(["a", "b", "c", "d", "e", "f"].map(k => entry(k)));
  const counts = cumulative(first, [
    { sha: "change", tree: tree([]), records: {} },
    { sha: "revert", tree: first, records: {} },
  ]);
  expect(() => enforce(counts)).toThrow("p1b has 6 breaks");
});
