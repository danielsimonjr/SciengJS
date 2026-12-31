// The fit check: for each sample, toCore, the strict validator, fromCore, the lossless return and the "no cheating" walk.
import { readFileSync, writeFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { validate, isArray, isQuantity, isOpaque, type CoreDoc, type CoreNode, type End } from "./core.ts";
import { MAPPINGS, schemaOf } from "./mappings.ts";
import { VOCABS } from "./vocab.ts";

const F = import.meta.dir;

// leaves that become structure (nesting or an end to a generated id), and are proved by the lossless return only
const STRUCTURAL: Record<string, string[]> = {
  graph: [".groups[].parent"],
  sequence: [".messages[].blocks[].type", ".messages[].blocks[].label"],
  solid: [".nodes[].children[]", ".nodes[].type"],
  tree: [".nodes[].children[]"],
  waveform: [".scopes[].parent", ".variables[].scope"],
  decision: [".edges[].source", ".edges[].target", ".tables[].node"],
  molecule: [".bonds[][]"],
};
const TRANSFORMED: Record<string, string[]> = { waveform: [".signals[].wave"] };
// maps whose keys are content
const KEYED = [".nodes[].attributes", ".edges[].attributes", ".groups[].attributes", ".geometries", ".counts.elements"];

const k = (v: unknown) => `${typeof v}:${String(v)}`;

function typedPlaces(d: CoreDoc) {
  const bag = new Map<string, number>();
  const add = (v: unknown) => bag.set(k(v), (bag.get(k(v)) ?? 0) + 1);
  const problems: string[] = [];
  const opaque: string[] = [];
  const value = (v: any, path: string) => {
    if (v === null || v === undefined) { problems.push(`${path}: null value`); return; }
    if (typeof v === "string") {
      const t = v.trim();
      if ((t.startsWith("{") || t.startsWith("[")) && (() => { try { const x = JSON.parse(t); return typeof x === "object" && x !== null; } catch { return false; } })()) problems.push(`${path}: a JSON text in a string`);
      add(v); return;
    }
    if (typeof v === "number" || typeof v === "boolean") { add(v); return; }
    if (isQuantity(v)) { add(v.value); add(v.unit); return; }
    if (isArray(v)) { for (const x of v.values) { if (typeof x === "object") problems.push(`${path}: an object in an array`); add(x); } if (v.unit) add(v.unit); return; }
    if (isOpaque(v)) { opaque.push(`${path} (${v.language})`); add(v.text); return; }
    problems.push(`${path}: an untyped object ${JSON.stringify(v).slice(0, 60)}`);
  };
  const walk = (n: CoreNode, path: string) => {
    if (n.id !== undefined) add(n.id);
    if (n.position) add(n.position.start.line);
    if (n.type.endsWith(":opaque")) opaque.push(`${path}: opaque element`);
    for (const [key, v] of Object.entries(n.props ?? {})) {
      if (key === "ends") { for (const e of v as End[]) { add(e.ref); if (e.port !== undefined) add(e.port); } continue; }
      value(v, `${path}.props.${key}`);
    }
    for (const [key, v] of Object.entries(n.data ?? {})) {
      const ns = key.slice(0, key.indexOf(":"));
      if (VOCABS[ns]?.open) add(key.slice(ns.length + 1)); // the key of an open slot is content
      value(v, `${path}.data.${key}`);
    }
    n.children?.forEach((c, i) => walk(c, `${path}.children[${i}]`));
  };
  walk(d.root, "root");
  add(d.source.type);
  for (const [key, v] of Object.entries(d.request ?? {})) value(v, `request.${key}`);
  for (const l of d.losses) { add(l.code); add(l.detail); }
  return { bag, problems, opaque };
}

function leaves(x: any, path: string, out: Array<[string, unknown]>) {
  if (Array.isArray(x)) { x.forEach((v) => leaves(v, path + "[]", out)); return; }
  if (typeof x === "object" && x !== null) {
    const keyed = KEYED.includes(path);
    for (const [key, v] of Object.entries(x)) {
      if (keyed) out.push([path + "{key}", key]);
      leaves(v, `${path}.${key}`, out);
    }
    return;
  }
  out.push([path, x]);
}

/** Account for each source leaf in the typed representation or the conversion rules. */
export function noCheating(schema: string, original: any, d: CoreDoc) {
  const { bag, problems, opaque } = typedPlaces(d);
  const all: Array<[string, unknown]> = [];
  leaves(original, "", all);
  const counts = { leaves: all.length, typed: 0, structural: 0, transformed: 0, constant: 0, unaccounted: 0 };
  const missing: string[] = [];
  for (const [p, v] of all) {
    if (p === ".schema" || p === ".version") { counts.constant++; continue; }
    if (STRUCTURAL[schema]?.includes(p)) { counts.structural++; continue; }
    if (TRANSFORMED[schema]?.includes(p)) { counts.transformed++; continue; }
    const n = bag.get(k(v)) ?? 0;
    if (n > 0) { bag.set(k(v), n - 1); counts.typed++; } else { counts.unaccounted++; if (missing.length < 5) missing.push(`${p}=${JSON.stringify(v)}`); }
  }
  return { counts, problems, opaque, missing };
}

function firstDiff(a: any, b: any, path = ""): string | undefined {
  if (isDeepStrictEqual(a, b)) return undefined;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null || Array.isArray(a) !== Array.isArray(b)) return `${path}: ${JSON.stringify(a)?.slice(0, 80)} != ${JSON.stringify(b)?.slice(0, 80)}`;
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) { const r = firstDiff(a[key], b[key], `${path}.${key}`); if (r) return r; }
  return `${path}: differ`;
}

if (import.meta.main) {
const list = JSON.parse(readFileSync(`${F}/sample-list.json`, "utf8")).filter((s: any) => s.schema);
const rows: any[] = [];
for (const s of list) {
  const original = JSON.parse(readFileSync(`${F}/samples/${s.sample}`, "utf8"));
  const m = MAPPINGS[original.schema]!;
  const r: any = { sample: s.sample, input: s.input, schema: original.schema };
  try {
    const core = m.to(original);
    const coreText = JSON.stringify(core);
    const reparsed = JSON.parse(coreText) as CoreDoc; // the check runs on the JSON text, not on objects in memory
    writeFileSync(`${F}/core/${s.sample}`, JSON.stringify(reparsed, null, 1));
    const v = validate(reparsed, VOCABS);
    r.validatorErrors = v.errors; r.localDims = v.localDims; r.axisDims = v.axisDims;
    r.schemaOf = schemaOf(reparsed) === original.schema;
    const back = m.from(reparsed);
    r.lossless = isDeepStrictEqual(back, original);
    if (!r.lossless) r.diff = firstDiff(back, original);
    r.cheat = noCheating(original.schema, original, reparsed);
    r.vocabs = reparsed.vocabularies.used;
    const words = new Set<string>();
    const wk = (n: CoreNode) => {
      const ns = n.type.split(":")[0]!;
      if (!VOCABS[ns]!.base) words.add(n.type);
      for (const key of Object.keys(n.data ?? {})) { const d = key.split(":")[0]!; if (!VOCABS[d]!.base) words.add(VOCABS[d]!.open ? `${d}:*` : key); }
      n.children?.forEach(wk);
    };
    wk(reparsed.root);
    for (const key of Object.keys(reparsed.request ?? {})) if (!VOCABS[key.split(":")[0]!]!.base) words.add(key);
    r.words = [...words];
    r.coreBytes = coreText.length; r.schemaBytes = JSON.stringify(original).length;
  } catch (e: any) { r.error = String(e.stack ?? e).slice(0, 300); }
  rows.push(r);
}
writeFileSync(`${F}/results.json`, JSON.stringify(rows, null, 1));

// the summary by schema
const by = new Map<string, any[]>();
for (const r of rows) by.set(r.schema, [...(by.get(r.schema) ?? []), r]);
let tv = 0, tl = 0, tc = 0, tn = 0;
for (const [schema, rs] of by) {
  const vpass = rs.filter((r) => r.validatorErrors?.length === 0 && r.schemaOf).length;
  const lpass = rs.filter((r) => r.lossless).length;
  const cpass = rs.filter((r) => r.cheat && r.cheat.problems.length === 0 && r.cheat.counts.unaccounted === 0).length;
  const vocabs = new Set(rs.flatMap((r) => r.vocabs ?? []));
  const words = new Set(rs.flatMap((r) => r.words ?? []));
  const opaque = rs.reduce((a, r) => a + (r.cheat?.opaque.length ?? 0), 0);
  const leaves = rs.reduce((a, r) => { for (const key of Object.keys(r.cheat?.counts ?? {})) a[key] = (a[key] ?? 0) + r.cheat.counts[key]; return a; }, {} as any);
  const dims = rs.reduce((a, r) => [a[0] + (r.localDims ?? 0), a[1] + (r.axisDims ?? 0)], [0, 0]);
  tv += vpass; tl += lpass; tc += cpass; tn += rs.length;
  console.log(`${schema} | ${rs.length} | ${vpass}/${rs.length} | ${lpass}/${rs.length} | ${cpass}/${rs.length} | ${[...vocabs].sort().join(" ")} | ${[...words].sort().join(" ")} | opaque ${opaque} | leaves ${JSON.stringify(leaves)} | dims local ${dims[0]} axis ${dims[1]}`);
  for (const r of rs) {
    if (r.error) console.log("   ERROR", r.sample, r.error);
    if (r.validatorErrors?.length) console.log("   INVALID", r.sample, r.validatorErrors.slice(0, 4));
    if (r.lossless === false) console.log("   LOSSY", r.sample, r.diff);
    if (r.cheat?.problems.length) console.log("   CHEAT", r.sample, r.cheat.problems.slice(0, 3));
    if (r.cheat?.counts.unaccounted) console.log("   UNACCOUNTED", r.sample, r.cheat.missing);
  }
}
console.log(`TOTAL samples ${tn}: validator ${tv}, lossless ${tl}, no-cheat ${tc}`);
}
