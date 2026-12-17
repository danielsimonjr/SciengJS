import { join } from "node:path";
import { render } from "../../src/index.ts";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
const D = join(import.meta.dir, "own-cad");
const list = JSON.parse(readFileSync(D + "/../sample-list.json", "utf8"));
for (const f of readdirSync(D)) {
  try {
    const r = await render({ type: "cad", source: readFileSync(D + "/" + f, "utf8"), format: "json" });
    const name = `cad--own--${f}.json`;
    writeFileSync(D + "/../samples/" + name, new TextDecoder().decode(r.bytes));
    list.push({ type: "cad", input: `own-cad/${f}`, schema: "solid", sample: name, warnings: r.warnings.length });
  } catch (e: any) { console.log("ERR", f, e.code, e.message); }
}
writeFileSync(D + "/../sample-list.json", JSON.stringify(list, null, 1));
