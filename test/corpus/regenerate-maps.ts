/**
 * Writes the expected outputs of each WKT and GPX corpus source: the SVG with the default options, the SVG with the
 * label, the graticule and the scale bar, and the json. Run it with bun after a change to a reader, to the drawing or
 * to a corpus source. Then look at each image and commit the files.
 */
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { geoJsonToMap } from "../../src/geojson/backend-json.ts";
import { readMapOptions, renderGeoJsonSvg } from "../../src/geojson/render.ts";
import { readMapSource } from "../../src/geojson/source.ts";
import { writeStructure } from "../../src/structure/write.ts";

/** The two input types that share the map stage. The name of a type is its corpus folder and the ending of its sources. */
export const MAP_TYPES = ["wkt", "gpx"] as const;

/** The options of the two drawings of each source, by the ending of the expected file. */
export const MAP_VARIANTS: Record<string, Record<string, unknown>> = {
  ".expected.svg": {},
  ".full.svg": { label: "name", graticule: true, scaleBar: true },
};

if (import.meta.main) {
  for (const type of MAP_TYPES) {
    const corpus = fileURLToPath(new URL(`./${type}`, import.meta.url));
    const extension = `.${type}`;
    for (const file of readdirSync(corpus).sort()) {
      if (!file.endsWith(extension)) continue;
      const source = readFileSync(join(corpus, file), "utf8");
      const stem = file.slice(0, -extension.length);
      for (const [ending, options] of Object.entries(MAP_VARIANTS)) {
        writeFileSync(join(corpus, stem + ending), renderGeoJsonSvg(source, readMapOptions(options), type).svg);
      }
      const json = writeStructure(geoJsonToMap(readMapSource(type, source), "equirectangular", type), 64).bytes;
      writeFileSync(join(corpus, `${stem}.expected.json`), json);
      console.log(`${type}/${file}: ${json.length} bytes of json`);
    }
  }
}
