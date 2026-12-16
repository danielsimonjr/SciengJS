/**
 * Writes the expected SVG of each SMILES, Molfile and SD file corpus source. Run it with bun after a change to the chem stage,
 * to the version of the toolkit or to a corpus source. Then look at each image and commit the files.
 */
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chemToSvg } from "../../src/chem/draw.ts";
import { sdfToSvg } from "../../src/chem/sdf-draw.ts";

for (const [folder, extension] of [["smiles", ".smiles"], ["mol", ".mol"]] as const) {
  const corpus = fileURLToPath(new URL(`./${folder}`, import.meta.url));
  for (const file of readdirSync(corpus).filter((name) => name.endsWith(extension)).sort()) {
    const drawing = await chemToSvg(folder, readFileSync(join(corpus, file), "utf8"));
    writeFileSync(join(corpus, file.slice(0, -extension.length) + ".expected.svg"), drawing.svg);
    console.log(`${folder}/${file}: ${drawing.svg.length} characters, warnings ${JSON.stringify(drawing.warnings)}`);
  }
}

/** The options of the grid file of each SD file. The test of the corpus holds the same table. */
const GRIDS: Record<string, { columns: number; label?: string }> = {
  "one.sdf": { columns: 1, label: "FORMULA" },
  "three.sdf": { columns: 2, label: "NAME" },
  "five.sdf": { columns: 3, label: "NAME" },
};
const sdfCorpus = fileURLToPath(new URL("./sdf", import.meta.url));
for (const file of readdirSync(sdfCorpus).filter((name) => name.endsWith(".sdf")).sort()) {
  const source = readFileSync(join(sdfCorpus, file), "utf8");
  const one = await sdfToSvg(source);
  writeFileSync(join(sdfCorpus, file.slice(0, -4) + ".expected.svg"), one.svg);
  const grid = await sdfToSvg(source, GRIDS[file]);
  writeFileSync(join(sdfCorpus, file.slice(0, -4) + ".grid.expected.svg"), grid.svg);
  console.log(`sdf/${file}: ${one.svg.length} and ${grid.svg.length} characters, warnings ${JSON.stringify([...one.warnings, ...grid.warnings])}`);
}
