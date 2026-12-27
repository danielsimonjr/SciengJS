import type { Checked, Element } from "../../../src/model/reader.ts";
import { manifest } from "../../../src/model/manifest.ts";
import { object } from "../../../src/model/fields.ts";

function walk(value: unknown, visit: (leaf: unknown) => void) {
  if (Array.isArray(value)) {
    for (const item of value) walk(item, visit);
  } else if (object(value)) {
    for (const item of Object.values(value)) walk(item, visit);
  } else visit(value);
}

/** Match each leaf at its native place. A warning moved to a label is still a loss. */
export function account(native: unknown, decoded: unknown) {
  let leaves = 0;
  function compare(before: unknown, after: unknown): void {
    if (before instanceof Map || after instanceof Map) {
      if (!(before instanceof Map && after instanceof Map)) throw Error("changed map");
      compare([...before.entries()], [...after.entries()]);
    } else if (before instanceof Set || after instanceof Set) {
      if (!(before instanceof Set && after instanceof Set)) throw Error("changed set");
      compare([...before], [...after]);
    } else if (Array.isArray(before) || Array.isArray(after)) {
      if (!Array.isArray(before) || !Array.isArray(after)) throw Error("changed list");
      if (before.length !== after.length) throw Error(before.length > after.length ? "missing items" : "extra items");
      for (let i = 0; i < before.length; i++) compare(before[i], after[i]);
    } else if (object(before) && object(after)) {
      if ((ArrayBuffer.isView(before) || ArrayBuffer.isView(after)) && before.constructor !== after.constructor) {
        throw Error("changed array type");
      }
      const names = Object.keys(before);
      for (const name of names) {
        if (!Object.hasOwn(after, name)) throw Error("missing native field " + name);
        compare(before[name], after[name]);
      }
      if (Object.keys(after).length !== names.length) throw Error("extra model fields");
    } else {
      if (!Object.is(before, after)) throw Error("changed model leaf");
      leaves++;
    }
  }
  compare(native, decoded);
  if (!leaves) throw Error("missing native leaves");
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
