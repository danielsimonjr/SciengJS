import { isArray, isQuantity, isOpaque, type CoreDoc, type CoreNode } from "./core.ts";
import { VOCABS } from "./vocab.ts";

// The round trip checks source values represented by nesting or a link to a generated id.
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
  const ids = new Map<string,string>();
  const nodes = [d.root];
  for (const node of nodes) {
    if (node.id !== undefined) ids.set(node.id,node.key ?? node.id);
    nodes.push(...(node.children ?? []));
  }
  const walk = (n: CoreNode, path: string) => {
    for (const e of n.ends ?? []) { add(ids.get(e.ref) ?? e.ref); if (e.port !== undefined) add(e.port); }
    if (n.id !== undefined) add(n.key ?? n.id);
    if (n.position) add(n.position.start.line);
    if (n.type.endsWith(":opaque")) opaque.push(`${path}: opaque element`);
    for (const [key, v] of Object.entries(n.props ?? {})) {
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
