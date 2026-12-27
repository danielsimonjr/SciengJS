import assert from "node:assert/strict";
import { readModel } from "../../../../src/model/reader.ts";
import { structuresSize } from "../../fit2/structures-size.ts";
import { targets } from "../../fit2/inventory.ts";
import { measure } from "../../fit2/measure.ts";
import { scan } from "../../fit2/audit.ts";
import { dotToModel, registry } from "./route.ts";

/** A repeat probe on the same generator after the DOT reader acquires positions. */
export async function positionedDot() {
  const sizes = [];
  for (const target of targets("dot")) {
    const source = await structuresSize.dot(target);
    const doc = await dotToModel(new TextDecoder().decode(source));
    const checked = readModel(JSON.stringify(doc), {}, registry);
    scan(checked);
    assert(checked.model.root.children!.every(node => node.position));
    sizes.push({ source: source.length, ...measure(doc,registry) });
  }
  return sizes;
}

if (import.meta.main) console.log(JSON.stringify(await positionedDot()));
