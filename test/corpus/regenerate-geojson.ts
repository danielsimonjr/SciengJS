/**
 * Writes the expected outputs of each GeoJSON corpus source: the SVG with the default options, the SVG with the label,
 * the graticule and the scale bar, the SVG of the mercator projection, and the json. Run it with bun after a change to
 * the reader, to the drawing or to a corpus source. Then look at each image and commit the files.
 */
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { geoJsonToMap } from "../../src/geojson/backend-json.ts";
import { readGeoJson } from "../../src/geojson/reader.ts";
import { readMapOptions, renderGeoJsonSvg } from "../../src/geojson/render.ts";
import { writeStructure } from "../../src/structure/write.ts";

/** The options of the three drawings of each source, by the ending of the expected file. */
export const VARIANTS: Record<string, Record<string, unknown>> = {
  ".expected.svg": {},
  ".full.svg": { label: "name", graticule: true, scaleBar: true },
  ".mercator.svg": { projection: "mercator", label: "name", graticule: true },
};

if (import.meta.main) {
  const corpus = fileURLToPath(new URL("./geojson", import.meta.url));
  for (const file of readdirSync(corpus).sort()) {
    if (!file.endsWith(".geojson")) continue;
    const source = readFileSync(join(corpus, file), "utf8");
    for (const [ending, options] of Object.entries(VARIANTS)) {
      writeFileSync(join(corpus, file.replace(/\.geojson$/, ending)), renderGeoJsonSvg(source, readMapOptions(options)).svg);
    }
    const json = writeStructure(geoJsonToMap(readGeoJson(source), "equirectangular"), 64).bytes;
    writeFileSync(join(corpus, file.replace(/\.geojson$/, ".expected.json")), json);
    console.log(`geojson/${file}: ${json.length} bytes of json`);
  }
}
