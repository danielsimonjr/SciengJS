// The summary of an OBJ or a 3MF sample through the public render path, for the corpus test and its script.
import { renderWithRegistry } from "../../src/core.ts";
import { DEFAULT_REGISTRY } from "../../src/registry.ts";
import type { OutputFormat, RenderResult } from "../../src/types.ts";
import { stlSummary } from "./mesh-file-corpus.ts";
import { dxfPolylines, glbSummary } from "./mesh-summary.ts";
import { ISOLATED_CONFIG_DEPS } from "./test-registry.ts";

/** Renders a file of the corpus. An OBJ file goes in as text, a 3MF file as bytes. */
export function renderMeshFile(type: "obj" | "3mf", bytes: Uint8Array, format: OutputFormat): Promise<RenderResult> {
  const source = type === "obj" ? new TextDecoder().decode(bytes) : bytes;
  return renderWithRegistry({ type, source, format }, {}, DEFAULT_REGISTRY, ISOLATED_CONFIG_DEPS);
}

/** The facts of a sample that the corpus approves: its glb and stl summaries, its dxf contours and the warnings of its glb render. */
export async function meshFileSummary(type: "obj" | "3mf", bytes: Uint8Array): Promise<Record<string, unknown>> {
  const glb = await renderMeshFile(type, bytes, "glb");
  const stl = await renderMeshFile(type, bytes, "stl");
  const dxf = await renderMeshFile(type, bytes, "dxf");
  return { glb: glbSummary(glb.bytes), stl: stlSummary(stl.bytes), dxfPolylines: dxfPolylines(dxf.bytes), warnings: glb.warnings };
}
