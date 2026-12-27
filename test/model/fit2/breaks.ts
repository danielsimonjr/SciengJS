import assert from "node:assert/strict";
import {
  changes, contractDigest, git, interimP1, lines, read, rowStarts, snapshot, taggedCommit,
  type Change, type Snapshot,
} from "../history.ts";

interface Step {
  sha: string;
  tree: Snapshot;
  records: Record<string, Change>;
}

type Row = "p1b" | "slice" | "base";
type Counts = Record<Row, { units: string[]; adds: string[] }>;
const limits = { p1b: 5, slice: 3, base: 10 };

function core(name: string) {
  return name === "core" || name === "container";
}

// Stable keys keep their row across removals, renames and reverts. Only the
// vocabularies bundled at P1 belong to the base row.
export function cumulative(first: Snapshot, steps: Iterable<Step>, p1b?: string): Counts {
  const base = new Set(first.parts!.map(p => p.part).filter(name => !core(name)));
  const owners = new Map<string, string>();
  function index(tree: Snapshot) {
    const seen = new Set<string>();
    for (const part of tree.parts!) {
      for (const { key } of part.entries) {
        assert(!seen.has(key), "duplicate stable key " + key);
        seen.add(key);
        const previous = owners.get(key);
        assert(!previous || previous === part.part, "changed owner for " + key);
        owners.set(key, part.part);
      }
    }
  }
  const row = () => ({ units: new Set<string>(), adds: new Set<string>() });
  const rows = { p1b: row(), slice: row(), base: row() };
  let active: Row = "p1b";
  let start = first;
  let before = first;
  index(first);
  for (const { sha, tree, records } of steps) {
    index(tree);
    const diff = changes(before, tree, start);
    const units = new Set(diff.units);
    const adds = new Set(diff.adds);
    for (const record of Object.values(records)) {
      for (const key of record.units) units.add(key);
      for (const key of record.adds) adds.add(key);
      for (const { id, link } of record.results) {
        if (typeof link !== "string") continue;
        const initial = core(owners.get(link)!) ? start : first;
        if (Object.hasOwn(initial.results, id) && !initial.entries.some(e => e.key === link)) units.add(link);
      }
    }
    for (const key of new Set([...units, ...adds])) {
      const part = owners.get(key);
      assert(part, "unknown stable key " + key);
      const target = core(part) ? rows[active] : base.has(part) ? rows.base : undefined;
      if (units.has(key)) target?.units.add(key);
      if (adds.has(key)) target?.adds.add(key);
    }
    // The P1b commit closes the first row. Its tree starts the next core row.
    if (sha === p1b) {
      active = "slice";
      start = { ...tree, entries: [
        ...tree.parts!.filter(p => core(p.part)).flatMap(p => p.entries),
        ...first.parts!.filter(p => base.has(p.part)).flatMap(p => p.entries),
      ] };
    }
    before = tree;
  }
  assert(!p1b || active === "slice", "missing P1b snapshot");
  const sorted = (r: ReturnType<typeof row>) => ({ units: [...r.units].sort(), adds: [...r.adds].sort() });
  return { p1b: sorted(rows.p1b), slice: sorted(rows.slice), base: sorted(rows.base) };
}

export function enforce(counts: Counts) {
  for (const row of Object.keys(limits) as Row[]) {
    const count = counts[row].units.length;
    assert(count <= limits[row], row + " has " + count + " breaks, above " + limits[row]);
  }
}

// rowStarts verifies the pinned P1 commit, digest and P1b boundary. Later
// snapshots must form the consecutive two-digit sequence in signatures/kill.md.
export function validateTags(history: string[], tags: Record<string, string | undefined>) {
  const ends = Object.keys(tags).filter(name => name !== "p1" && name !== "p1b").sort();
  let previous = history.indexOf(tags.p1b ?? "");
  for (const [i, name] of ends.entries()) {
    assert(i < 99 && name === "slice-end-" + String(i + 1).padStart(2, "0"), "unexpected snapshot tag " + name);
    const next = history.indexOf(tags[name]!);
    assert(previous >= 0 && next > previous, "unordered snapshot tag " + name);
    previous = next;
  }
}

function* steps(history: string[], p1b?: string): Generator<Step> {
  const folder = "test/model/changes/";
  let previous: string = interimP1.commit;
  let tree = snapshot(previous);
  for (const sha of history.slice(history.indexOf(previous) + 1)) {
    const files = git("diff", "--no-renames", "--name-status", "-z", previous, sha, "--",
      folder, "test/model/manifests", "test/model/vectors", "test/corpus/model").split("\0");
    previous = sha;
    if (files.length === 1 && sha !== p1b) continue;
    const records: Record<string, Change> = Object.create(null);
    let changed = false;
    for (let i = 0; i < files.length - 1; i += 2) {
      const path = files[i + 1];
      if (!path.startsWith(folder)) {
        changed = true;
        continue;
      }
      const name = path.slice(folder.length);
      assert(files[i] === "A" && /^[a-z0-9-]{1,64}\.json$/.test(name), "invalid record change " + path);
      records[name.slice(0, -5)] = JSON.parse(read(sha, path));
    }
    if (changed) tree = snapshot(sha);
    console.log(JSON.stringify({ sha, records }));
    yield { sha, tree, records };
  }
}

if (import.meta.main) {
  const [head] = process.argv.slice(2);
  assert(/^[0-9a-f]{40}$/.test(head), "expected a full candidate commit id");
  const history = lines(git("rev-list", "--reverse", "--first-parent", head));
  const names = lines(git("tag", "--list", "model-snapshot-*")).map(name => name.slice("model-snapshot-".length));
  const tags = Object.fromEntries(names.map(name => [name, taggedCommit(name)]));
  rowStarts(history, contractDigest(interimP1.commit), tags);
  validateTags(history, tags);
  console.log(JSON.stringify({ interimP1, p1b: tags.p1b ?? null, head }));
  const counts = cumulative(snapshot(interimP1.commit), steps(history, tags.p1b), tags.p1b);
  for (const row of Object.keys(limits) as Row[]) {
    console.log(JSON.stringify({ row, breaks: counts[row].units.length, limit: limits[row], ...counts[row] }));
  }
  enforce(counts);
}
