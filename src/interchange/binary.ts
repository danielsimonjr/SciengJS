import type { BackendOutput, WorkerInputType, WorkerJob } from "../worker/protocol.ts";
import { check, checkSize } from "./binary-check.ts";
import { meshPreview } from "./binary-mesh.ts";
import { pdfPreview } from "./binary-pdf.ts";
import { fromSvg } from "./media.ts";

/** Export an archived binary through a static SVG, or return a checked PDF container unchanged for PDF output. */
export async function renderBinary(type: "pdf" | "pdf3d" | "u3d" | "prc", request: WorkerJob<WorkerInputType>["request"]): Promise<BackendOutput> {
  const { source, settings } = request;
  check(source instanceof Uint8Array);
  const budget = Math.floor(settings.maxMemoryMb * 1048576);
  checkSize(source.byteLength, budget);
  const { svg, warning } = type === "u3d" || type === "prc"
    ? {
        svg: meshPreview(type, source, settings, budget),
        warning: "Static isometric view of mesh triangles with approximate depth order. Materials and assembly transforms are omitted.",
      }
    : pdfPreview(source, type === "pdf3d", request.format === "pdf", Math.min(budget, 64 * 1024 * 1024));
  if (!svg) return { bytes: source, warnings: [warning] };
  checkSize(Buffer.byteLength(svg), budget);
  const out = await fromSvg(svg, request);
  return { ...out, warnings: [warning, ...(out.warnings ?? [])] };
}
