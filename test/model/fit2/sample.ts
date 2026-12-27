import { readers, generate, targets } from "./inventory.ts";
import { encode } from "./mapping.ts";
import { measure } from "./measure.ts";

/** Run one sample at a time so each reader and the OCCT heap have a bounded lifetime. */
export async function sample(type: string, target: number) {
  const source = await generate[type](target);
  if (!source.length || source.length > target) throw Error("invalid generated length for " + type);
  const native = await readers[type](source);
  const { doc, registry } = encode(type, source.length, native);
  return { source: source.length, ...measure(doc, registry) };
}

if (import.meta.main) {
  const type = process.argv[2];
  const rows = [];
  for (const target of targets(type)) rows.push(await sample(type, target));
  console.log(JSON.stringify(rows));
}
