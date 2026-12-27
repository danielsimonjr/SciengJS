import type { Checked, Element } from "../../../src/model/reader.ts";
import { manifest } from "../../../src/model/manifest.ts";
import { object } from "../../../src/model/fields.ts";

function walk(value: unknown, visit: (leaf: unknown) => void) {
  if (value instanceof Map) {
    for (const [k,v] of value) { walk(k, visit); walk(v, visit); }
  } else if (value instanceof Set || Array.isArray(value)) {
    for (const item of value) walk(item, visit);
  } else if (object(value)) {
    for (const item of Object.values(value)) walk(item, visit);
  } else visit(value);
}

/** Require equal multiplicities, including null, absent, special numeric and map key values. */
export function account(native: unknown, decoded: unknown) {
  const bag = new Map<unknown, number>();
  const negativeZero = Symbol();
  let leaves = 0;
  const key = (v: unknown) => Object.is(v, -0) ? negativeZero : v;
  walk(native, v => {
    leaves++;
    bag.set(key(v), (bag.get(key(v)) ?? 0) + 1);
  });
  walk(decoded, v => {
    const n = bag.get(key(v));
    if (!n) throw Error("extra or changed model leaf");
    if (n === 1) bag.delete(key(v));
    else bag.set(key(v), n-1);
  });
  if (bag.size || !leaves) throw Error("missing native leaves");
  return { leaves };
}

const keys = new Map(manifest().flatMap(part => part.entries.map(e => [e.name,e.key] as const)));

/** P1b has no approved omissions or opaque slots. Reject either form before counting. */
export function scan(checked: Checked) {
  const {model, kinds} = checked;
  const ids = new Set<string>();
  const entries = new Set<string>();
  function record(section: string, value: object) {
    for (const name of Object.keys(value)) {
      const key = keys.get(section + "." + name);
      if (!key) throw Error("outside manifest " + section + "." + name);
      entries.add(key);
    }
  }
  if (model.losses) throw Error("unreviewed loss");
  record("document", model);
  record("header", model.scieng);
  record("source", model.source as object);
  for (const b of Object.values(model.vocabularies ?? {})) record("binding", b);
  const nodes: Element[] = [model.root];
  for (const node of nodes) {
    if (node.id) ids.add(node.id);
    if (node.children) for (const child of node.children) nodes.push(child);
  }
  for (const node of nodes) {
    record("element", node);
    if (node.type === "core:opaque" || node.type === "core:embed") throw Error("opaque source");
    const kind = kinds?.get(node);
    if (!kind) throw Error("missing kind");
    for (const [slot,value] of Object.entries(node.props ?? {})) {
      const spec = kind.props[slot];
      if (spec === "ref") continue;
      if (spec.includes("opaque")) throw Error("opaque property");
      if (object(value) && value.dtype) record("array", value);
      walk(object(value) && value.dtype ? value.values : value, leaf => {
        if (typeof leaf === "string" && ids.has(leaf)) throw Error("hidden reference in " + node.type + "." + slot);
      });
    }
  }
  return [...entries].sort();
}
