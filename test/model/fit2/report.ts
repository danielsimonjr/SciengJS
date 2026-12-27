import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readModel } from "../../../src/model/reader.ts";
import { manifest } from "../../../src/model/manifest.ts";
import { LIMITS } from "../../../src/limits.ts";
import { fixture, inventory } from "./fixtures.ts";
import { readers, positions, caps, generate, method, targets, minimum } from "./inventory.ts";
import { encode, decode } from "./mapping.ts";
import { account, scan } from "./audit.ts";

type Sample = { source: number; json: number; arrays: number };
const sizes: Record<string, Sample[]> = JSON.parse(readFileSync(new URL("sizes.json",import.meta.url), "utf8"));
const bytes = (s: Sample) => s.json + s.arrays;

export function validate(type: string, samples: Sample[]) {
  assert.equal(samples.length, 2);
  const limits = targets(type);
  for (const [i,s] of samples.entries()) {
    assert([s.source, s.json, s.arrays].every(Number.isSafeInteger));
    assert(s.json > 0 && s.arrays >= 0 && s.source > 0 && s.source <= limits[i]);
    assert(s.source >= limits[i] * (type === "smiles" ? 0.6 : 0.89));
  }
  const [low,high] = samples;
  const cap = caps[type];
  if (cap) assert.equal(high.source, cap.bytes);
  assert(high.source > low.source && bytes(high) > bytes(low), "no growth for " + type);
  const ratio = (bytes(high) - bytes(low)) / (high.source - low.source);
  return { counted: !cap || Boolean(cap.key), ratio };
}

export function summarize(rows: { counted: boolean; ratio: number }[]) {
  const eligible = rows.filter(r => r.counted);
  assert(eligible.length >= minimum, "minimum number of measured types");
  const over = eligible.filter(r => r.ratio > 16).length;
  assert(over <= 3, "size stop on more than three types");
  return { counted: eligible.length, over };
}

export async function report() {
  const types = [...inventory.keys()].sort();
  for (const source of [readers, generate, method, sizes]) assert.deepEqual(Object.keys(source).sort(), types);
  const rows = [];
  const lines = [];
  const core = new Set<string>();
  for (const type of types) {
    const source = fixture(type);
    const native = await readers[type](source);
    const { doc, registry } = encode(type, source.length, native);
    const checked = readModel(JSON.stringify(doc), {}, registry);
    const keys = scan(checked);
    for (const k of keys) core.add(k);
    const { leaves } = account(native, decode(checked.model.root));
    const row = validate(type,sizes[type]);
    rows.push(row);
    const [a,b] = sizes[type];
    const cap = caps[type];
    const key = cap?.key as keyof typeof LIMITS | undefined;
    const state = cap ? "capped at " + cap.bytes + " bytes" + (key ? " (" + key + " " + LIMITS[key].default + ")" : "") : "measured";
    const yes = (flag: boolean) => flag ? "yes" : "no";
    lines.push("| " + [type, leaves, yes(positions.has(type)), state, yes(row.counted), a.source, b.source,
      bytes(a), bytes(b), row.ratio.toFixed(3)].join(" | ") + " |");
  }
  const { counted, over } = summarize(rows);
  const parts = manifest();
  const entries = parts.find(p => p.part === "core")!.entries;
  const fields = entries.filter(e => core.has(e.key)).map(e => e.key + " " + e.name);
  const storage = entries.filter(e => ["f070","f088","f089","f090","f091","f092","f097","f098"].includes(e.key))
    .map(e => e.key + " " + e.name);
  const container = parts.find(p => p.part === "container")!.entries.map(e => e.key + " " + e.name);
  return [
    "# Second fit results", "",
    "The [protocol](fit2.md) sets the minimum at " + minimum + " types. The test counted " + counted + ".",
    "Of these, " + over + " have a ratio above 16. The size row does not stop the work.",
    "All " + types.length + " fixture mappings have zero loss leaves and zero opaque bytes.",
    "The sizes are bytes. The leaf count and source positions refer to the [original files](size-inventory.md).",
    "The two model sizes include canonical JSON and array payloads. The ratio uses their difference.",
    "The [raw measurements](../../../test/model/fit2/sizes.json) separate the two parts.", "",
    "| Input | Leaves | Positions | State | Count | Small source | Large source | Small model | Large model | Ratio |",
    "|---|---:|---|---|---|---:|---:|---:|---:|---:|", ...lines, "",
    "## Sources above the ratio", "",
    "For math, SMILES, Newick and WaveDrom the large sample is the last whole input before the native cap.",
    "The last HTML sample under the model limit has 2425077 input bytes and 67097531 model bytes.",
    "The next section gives 2426529 input bytes and an error at maxModelBytes.", "",
    "## Manifest fields", "",
    "The checked fixture documents use the following core fields.", "",
    ...fields.map(v => "- " + v), "", "The larger probes also use these storage fields and container rules.", "",
    ...[...storage,...container].map(v => "- " + v), "",
    "## Generators", "", ...types.map(type => "- `" + type + "` " + method[type]), "",
  ].join("\n");
}

if (import.meta.main) process.stdout.write(await report());
