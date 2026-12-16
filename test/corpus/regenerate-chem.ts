/**
 * Writes the expected SVG of each SMILES and Molfile corpus source. Run it with bun after a change to the chem stage,
 * to the version of the toolkit or to a corpus source. Then look at each image and commit the files.
 */
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chemToSvg } from "../../src/chem/draw.ts";

for (const [folder, extension] of [["smiles", ".smiles"], ["mol", ".mol"]] as const) {
  const corpus = fileURLToPath(new URL(`./${folder}`, import.meta.url));
  for (const file of readdirSync(corpus).filter((name) => name.endsWith(extension)).sort()) {
    const drawing = await chemToSvg(folder, readFileSync(join(corpus, file), "utf8"));
    writeFileSync(join(corpus, file.slice(0, -extension.length) + ".expected.svg"), drawing.svg);
    console.log(`${folder}/${file}: ${drawing.svg.length} characters, warnings ${JSON.stringify(drawing.warnings)}`);
  }
}
