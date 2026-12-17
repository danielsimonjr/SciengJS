// Writes the expected faults of the bad molecule sources and the expected json outputs again. Run it with bun after a
// change of a message or of the structure output, then read the difference of each file.
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const DIR = fileURLToPath(new URL("./molecule/", import.meta.url));
const { readMolecule } = await import("../../src/molecule/index.ts");
const { render: renderGlb } = await import("../../src/mesh/backend-glb.ts");
const { render: renderJson } = await import("../../src/molecule/backend-json.ts");
const { glbSummary } = await import("../support/mesh-summary.ts");
const { testSettings } = await import("../support/settings.ts");

const expected: Record<string, unknown> = {};
for (const file of readdirSync(DIR).filter((name) => /\.(xyz|pdb|cif)$/.test(name)).sort()) {
  const type = file.slice(-3) as "xyz" | "pdb" | "cif";
  const out = await renderGlb({ type: type as never, format: "glb", source: readFileSync(join(DIR, file), "utf8"), options: {}, settings: testSettings() });
  expected[file] = { glb: glbSummary(out.bytes), warnings: out.warnings ?? [] };
  const json = await renderJson({ type: type as never, format: "json", source: readFileSync(join(DIR, file), "utf8"), options: {}, settings: testSettings() });
  writeFileSync(join(DIR, `${file}.expected.json`), json.bytes);
}
writeFileSync(join(DIR, "expected.json"), JSON.stringify(expected, null, 2) + "\n");

const faults: Record<string, { code: string; message: string; line?: number }> = {};
for (const file of readdirSync(join(DIR, "bad")).filter((name) => /\.(xyz|pdb|cif)$/.test(name)).sort()) {
  try {
    readMolecule(file.slice(-3) as "xyz" | "pdb" | "cif", readFileSync(join(DIR, "bad", file), "utf8"));
    throw new Error(`${file} did not reject`);
  } catch (error) {
    const e = error as { code?: string; message: string; line?: number };
    if (e.code === undefined) throw error;
    faults[file] = { code: e.code, message: e.message, ...(e.line === undefined ? {} : { line: e.line }) };
  }
}
writeFileSync(join(DIR, "bad", "expected.json"), `{\n${Object.entries(faults).map(([file, fault]) => `  ${JSON.stringify(file)}: ${JSON.stringify(fault)}`).join(",\n")}\n}\n`);
