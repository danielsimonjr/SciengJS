// Write the `include` lists of the bundles in config.json from the output of record-bundle-files.ts.
//   node set-bundle-includes.mjs <read.json> <sources-dir>
// core    = the files the core sample reads, plus every Computer Modern, LaTeX symbol and line font (the TFM file and
//           the PFB file) so that any text or math size has an outline.
// others  = the files that their own sample reads and the core sample does not read, plus the AMS font families of
//           the math bundle (msam, msbm, eufm, eusm and the other eu* fonts, TFM and PFB), plus the Latin Modern fonts,
//           the font map and the encoding files of the lmodern bundle.
// Each name is a flat lower-case tree name. The tool fails when a name is missing in the tree.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { collectTree } from './bundle-tree.mjs';
import { FONT_MAP_FILES, parseFontMap } from '../../src/tex/fontmap.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const configPath = process.env.TEX_BUILD_CONFIG ? path.resolve(process.env.TEX_BUILD_CONFIG) : path.join(here, 'config.json');
const [readFile, srcDir] = process.argv.slice(2);
if (!readFile || !srcDir) {
  console.error('usage: set-bundle-includes.mjs <read.json> <sources-dir>');
  process.exit(2);
}
const read = JSON.parse(fs.readFileSync(readFile, 'utf8'));
// The renderer looks for the font map of the Latin Modern fonts in every render, so each sample reads it when the tree holds it.
// Only the lmodern bundle holds the map, and `latinModernFiles` adds it there. A recorded read of a map file counts for no bundle.
for (const key of Object.keys(read)) read[key] = read[key].filter((n) => !FONT_MAP_FILES.includes(n));
const tree = collectTree([path.join(srcDir, 'texmf'), path.join(srcDir, 'texmf-bundles')]);
const fontsOf = (re) => {
  const out = [];
  for (const n of tree.keys()) {
    if (!n.endsWith('.pfb')) continue;
    const base = n.slice(0, -4);
    if (!re.test(base)) continue;
    out.push(n);
    if (tree.has(`${base}.tfm`)) out.push(`${base}.tfm`);
  }
  return out;
};
const core = new Set([...read.core, ...fontsOf(/^(cm|lasy|line|lcircle|lcmss)/)]);

// The Latin Modern fonts. The font definition files of `lmodern` name each TFM file of a family (ec-lmr10, rm-lmr10, ts1-lmr10, lmmi10).
// The font map `lm.map` names the outline file and the encoding file of each TFM name. The bundle holds every font of the
// families lmr, lmss and lmtt in the T1, OT1 and TS1 encodings, and the math fonts, so that any size and any shape has an outline.
const LM_DEFINITIONS = ['t1lmr', 'ot1lmr', 'ts1lmr', 't1lmss', 'ot1lmss', 'ts1lmss', 't1lmtt', 'ot1lmtt', 'ts1lmtt', 'omllmm', 'omslmsy', 'omxlmex'];
const LM_FONT_NAME = /\b((?:ec|rm|ts1)-lm[a-z]+[0-9]+|lm(?:mi|mib|sy|bsy|ex)[0-9]+)\b/g;
const latinModernFiles = () => {
  const map = parseFontMap(fs.readFileSync(tree.get('lm.map'), 'utf8'));
  const out = new Set(['lm.map', 'lmodern.sty']);
  for (const def of LM_DEFINITIONS) {
    const file = `${def}.fd`;
    if (!tree.has(file)) throw new Error(`lmodern: no file ${file} in the tree`);
    out.add(file);
    for (const [, font] of fs.readFileSync(tree.get(file), 'utf8').replace(/%.*$/gm, '').matchAll(LM_FONT_NAME)) {
      const entry = map.get(font);
      if (entry === undefined) throw new Error(`lmodern: ${file} names the font ${font}, and lm.map has no line for it`);
      out.add(`${font}.tfm`);
      out.add(entry.pfb);
      if (entry.encoding !== null) out.add(entry.encoding);
    }
  }
  return out;
};
const lists = {
  core,
  diagrams: new Set(read.diagrams),
  science: new Set(read.science),
  math: new Set([...read.math, ...fontsOf(/^(ms|eu)/)]),
  lmodern: new Set([...read.lmodern, ...latinModernFiles()]),
};
const cfg = JSON.parse(fs.readFileSync(configPath, 'utf8'));
for (const b of cfg.bundles.outputs) {
  // The library bundles and the colour bundle have their own tools (library-table.mjs) and a fixed list.
  if (!(b.name in lists)) continue;
  const names =[...lists[b.name]].filter((n) => b.name === 'core' || !core.has(n)).sort();
  for (const n of names) if (!tree.has(n)) throw new Error(`bundle ${b.name}: no file ${n} in the tree`);
  b.include = names;
}
fs.writeFileSync(configPath, JSON.stringify(cfg, null, 2) + '\n');
console.log(cfg.bundles.outputs.map((b) => `${b.name}: ${b.include.length} files`).join(', '));
