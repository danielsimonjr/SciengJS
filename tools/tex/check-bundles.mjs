// Compare the bundle list of a build with the pinned list of the engine package. Exit 1 on any difference.
//   node check-bundles.mjs <built bundles.json> <pinned bundles.json> [<built release-sources.json> <pinned release-sources.json>]
// The two lists of release sources are optional. A release source is a file that a release carries beside the bundles.
// The comparison reads each file as JSON, so the line ends of a checkout do not matter.
import fs from 'node:fs';

const [builtPath, pinnedPath, builtSourcesPath, pinnedSourcesPath] = process.argv.slice(2);
if (!builtPath || !pinnedPath || (builtSourcesPath === undefined) !== (pinnedSourcesPath === undefined)) {
  console.error('usage: check-bundles.mjs <built bundles.json> <pinned bundles.json> [<built release-sources.json> <pinned release-sources.json>]');
  process.exit(2);
}
const read = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

/**
 * Compare one built list with its pinned list. Each entry has a name, a file, a sha256 and a size.
 * @param {string} kind The word for an entry in the messages.
 * @param {{ name: string, file: string, sha256: string, bytes: number }[]} built
 * @param {{ name: string, file: string, sha256: string, bytes: number }[]} pinned
 * @returns {string[]} The problems. An empty list means that the lists are equal.
 */
function compare(kind, built, pinned) {
  const problems = [];
  for (const p of pinned) {
    const b = built.find((x) => x.name === p.name);
    if (!b) { problems.push(`${p.name}: not built (${kind})`); continue; }
    for (const key of ['file', 'sha256', 'bytes']) if (b[key] !== p[key]) problems.push(`${p.name}: ${key} is ${b[key]}, pinned ${p[key]} (${kind})`);
  }
  for (const b of built) if (!pinned.some((p) => p.name === b.name)) problems.push(`${b.name}: built but not pinned (${kind})`);
  return problems;
}

const built = read(builtPath);
const problems = compare('bundle', built, read(pinnedPath));
let sources = [];
if (builtSourcesPath !== undefined) {
  sources = read(builtSourcesPath);
  problems.push(...compare('release source', sources, read(pinnedSourcesPath)));
}
if (problems.length) {
  console.error(`bundle check failed:\n${problems.join('\n')}`);
  process.exit(1);
}
const list = (items) => items.map((b) => `${b.name} ${b.sha256.slice(0, 12)}`).join(', ');
console.log(`bundle check ok: ${list(built)}`);
if (builtSourcesPath !== undefined) console.log(`release sources ok: ${sources.map((s) => `${s.file} ${s.sha256.slice(0, 12)}`).join(', ')}`);
