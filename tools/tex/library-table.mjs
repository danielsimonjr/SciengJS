// The table of the TikZ and pgf libraries: which bundles a library needs, and which libraries the engine rejects.
//   node library-table.mjs <records.json> <sources-dir> [libraries.json]
// <records.json> is the output of `record-library-files.ts`: for each library, whether a render with the full tree works
// and which files of the tree the render read. The tool
//   1. checks that each library that fails is covered by a `bundles.libraries.rejected` rule of config.json,
//   2. sets the `include` lists of the two library bundles in config.json (a file that only the libraries of
//      `extraPrefixes` read goes to the extra bundle, any other new file goes to the common bundle),
//   3. writes the table that `src/tex/detect.ts` reads (default `src/tex/libraries.json`).
// The pure functions are exported so that a test can call them with synthetic records.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

/**
 * Whether a library name is a name or a dotted child of a prefix: `shapes.gates` holds `shapes.gates.logic.US`.
 * The comparison ignores the case, as the tree does.
 * @param {string} name
 * @param {string} prefix
 */
export function hasPrefix(name, prefix) {
  const n = name.toLowerCase(), p = prefix.toLowerCase();
  return n === p || n.startsWith(`${p}.`);
}

/**
 * The libraries that the file names of a tree define. A file `tikzlibrary<name>.code.tex` is the TikZ library `<name>`, and
 * a file `pgflibrary<name>.code.tex` is the pgf library `<name>`. The name keeps the case of the file on disk.
 * @param {Iterable<string>} paths the paths of the files
 * @returns {{ kind: 'tikz' | 'pgf', name: string }[]}
 */
export function librariesOf(paths) {
  const seen = new Set();
  const out = [];
  for (const p of paths) {
    const m = /^(tikz|pgf)library(.+)\.code\.tex$/.exec(path.basename(p));
    if (m === null || seen.has(`${m[1]}:${m[2].toLowerCase()}`)) continue;
    seen.add(`${m[1]}:${m[2].toLowerCase()}`);
    out.push({ kind: m[1], name: m[2] });
  }
  return out.sort((a, b) => (a.kind + a.name.toLowerCase() < b.kind + b.name.toLowerCase() ? -1 : 1));
}

/**
 * Builds the table and the file lists of the two library bundles.
 * @param {{
 *   records: Record<string, { ok: boolean, message?: string, read: string[] }>,
 *   held: Map<string, string[]>,
 *   libraries: { common: string, extra: string, extraPrefixes: string[], rejected: { prefix: string, reason: string }[] },
 * }} input `held` maps a bundle name to its `include` list; the two library bundles are not in it
 * @returns {{ table: { tikz: Record<string, string[]>, pgf: Record<string, string[]>, rejected: { prefix: string, reason: string }[] }, include: Record<string, string[]> }}
 */
export function buildLibraryTable({ records, held, libraries }) {
  const rejectedBy = (name) => libraries.rejected.find((r) => hasPrefix(name, r.prefix));
  const owner = new Map();
  for (const [bundle, names] of held) for (const n of names) if (!owner.has(n)) owner.set(n, bundle);
  const readers = new Map();
  const table = { tikz: {}, pgf: {}, rejected: libraries.rejected.map((r) => ({ prefix: r.prefix, reason: r.reason })) };
  const failures = [];
  const needs = {};
  for (const [key, rec] of Object.entries(records).sort(([a], [b]) => (a.toLowerCase() < b.toLowerCase() ? -1 : 1))) {
    const [kind, name] = [key.slice(0, key.indexOf(':')), key.slice(key.indexOf(':') + 1)];
    if (!rec.ok) {
      if (rejectedBy(name) === undefined) failures.push(`${key}: ${rec.message ?? 'the render failed'}`);
      continue;
    }
    if (rejectedBy(name) !== undefined) throw new Error(`${key} renders, but a rejected rule names it`);
    const bundles = new Set();
    needs[key] = new Set();
    for (const file of rec.read) {
      const have = owner.get(file);
      if (have === undefined) {
        needs[key].add(file);
        if (!readers.has(file)) readers.set(file, new Set());
        readers.get(file).add(name);
      } else if (have !== 'core') bundles.add(have);
    }
    table[kind][name] = { bundles, key };
  }
  if (failures.length > 0) throw new Error(`libraries that fail and that no rejected rule covers:\n${failures.join('\n')}`);
  const include = { [libraries.common]: [], [libraries.extra]: [] };
  const where = new Map();
  for (const [file, names] of readers) {
    const extra = [...names].every((n) => libraries.extraPrefixes.some((p) => hasPrefix(n, p)));
    const bundle = extra ? libraries.extra : libraries.common;
    include[bundle].push(file);
    where.set(file, bundle);
  }
  for (const list of Object.values(include)) list.sort();
  for (const kind of ['tikz', 'pgf']) {
    for (const [name, { bundles, key }] of Object.entries(table[kind])) {
      for (const file of needs[key]) bundles.add(where.get(file));
      table[kind][name] = [...bundles].sort();
    }
  }
  return { table, include };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const configPath = process.env.TEX_BUILD_CONFIG ? path.resolve(process.env.TEX_BUILD_CONFIG) : path.join(here, 'config.json');
  const [recordsFile, srcDir, outArg] = process.argv.slice(2);
  if (!recordsFile || !srcDir) {
    console.error('usage: library-table.mjs <records.json> <sources-dir> [libraries.json]');
    process.exit(2);
  }
  const out = outArg ? path.resolve(outArg) : path.join(here, '..', '..', 'src', 'tex', 'libraries.json');
  const cfg = JSON.parse(fs.readFileSync(configPath, 'utf8'));
  const libs = cfg.bundles.libraries;
  const { collectTree } = await import(pathToFileURL(path.join(here, 'bundle-tree.mjs')).href);
  const tree = collectTree([path.join(path.resolve(srcDir), 'texmf'), path.join(path.resolve(srcDir), 'texmf-bundles')]);
  const held = new Map(cfg.bundles.outputs.filter((b) => b.name !== libs.common && b.name !== libs.extra).map((b) => [b.name, b.include]));
  const records = JSON.parse(fs.readFileSync(recordsFile, 'utf8'));
  const known = new Set(librariesOf([...tree.values()]).map((l) => `${l.kind}:${l.name}`));
  for (const key of known) if (!(key in records)) throw new Error(`the records have no entry for ${key}`);
  for (const key of Object.keys(records)) if (!known.has(key)) throw new Error(`the records name ${key}, and the tree has no such library`);
  const { table, include } = buildLibraryTable({ records, held, libraries: libs });
  for (const b of cfg.bundles.outputs) if (b.name in include) b.include = include[b.name];
  fs.writeFileSync(configPath, JSON.stringify(cfg, null, 2) + '\n');
  fs.writeFileSync(out, JSON.stringify(table, null, 2) + '\n');
  const count = (k) => Object.keys(table[k]).length;
  console.log(`libraries: ${count('tikz')} tikz, ${count('pgf')} pgf; ${libs.common}: ${include[libs.common].length} files, ${libs.extra}: ${include[libs.extra].length} files`);
}
