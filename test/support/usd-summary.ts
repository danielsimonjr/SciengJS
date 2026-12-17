// The summary of a USD sample for the corpus: the facts of its outputs through the public render path.
import { renderWithRegistry } from "../../src/core.ts";
import { DEFAULT_REGISTRY } from "../../src/registry.ts";
import { stlSummary } from "./mesh-file-corpus.ts";
import { dxfPolylines, glbSummary } from "./mesh-summary.ts";
import { ISOLATED_CONFIG_DEPS } from "./test-registry.ts";

/** Renders a USD source to one format with the default registry and an isolated configuration. */
export async function renderUsd(type: "usda" | "usdz", source: string | Uint8Array, format: "glb" | "stl" | "dxf" | "usda" | "usdz" | "html" | "svg") {
  return renderWithRegistry({ type: type as never, source, format }, {}, DEFAULT_REGISTRY, ISOLATED_CONFIG_DEPS);
}

/** The summary of the glb output, of the stl output and of the dxf output of a USD source, with the warnings of the glb render. */
export async function usdSummary(type: "usda" | "usdz", source: string | Uint8Array): Promise<Record<string, unknown>> {
  const glb = await renderUsd(type, source, "glb");
  return {
    glb: glbSummary(glb.bytes),
    stl: stlSummary((await renderUsd(type, source, "stl")).bytes),
    dxfPolylines: dxfPolylines((await renderUsd(type, source, "dxf")).bytes),
    warnings: glb.warnings,
  };
}
