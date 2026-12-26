import { writeFileSync } from "node:fs";
import { tile } from "../support/las.ts";

writeFileSync(new URL("./las/tile.las", import.meta.url), tile());
