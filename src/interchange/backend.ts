import { isUtf8 } from "node:buffer";
import { isBinaryDxf } from "../dxf/binary.ts";
import { RenderError } from "../errors.ts";
import { convertModelFile } from "../model/index.ts";
import { isPlyPointCloud } from "../mesh/read-ply.ts";
import { routesToBrowser } from "../mermaid/common.ts";
import type { RenderInputType } from "../types.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { basicVia, isBasicFormat, isNativeSource } from "./basic-routes.ts";
import { isBinarySource, packSourceFile, unpackSourceFile } from "./files.ts";

/** Validate a model conversion or return checked source bytes to the parent for a normal render. */
export function render({ type, format, source, settings }: WorkerJob<RenderInputType>["request"]): BackendOutput {
  const budget = settings.model?.maxArrayBytes;
  if (type === "model" || type === "scng") {
    const path = type === "model" ? "source.scng.json" : "source.scng";
    if (format === "model" || format === "scng") return convertModelFile(path, source, format, budget);
    const file = unpackSourceFile(path, source, budget);
    if (!isNativeSource(file.type) && !isBasicFormat(format)) {
      throw new RenderError("E_UNSUPPORTED", `${file.type} has no such output. Use unpackSourceFile to recover the original file.`);
    }
    const bytes = typeof file.source === "string" ? new TextEncoder().encode(file.source) : file.source;
    const binary = isBinarySource(file.type) || (file.type === "dxf" && isBinaryDxf(bytes));
    if (file.type === "dxf" && !binary && !isUtf8(bytes)) throw new RenderError("E_INPUT", "invalid DXF text encoding");
    let via = isBasicFormat(format) ? basicVia(file.type, format) : "native" as const;
    // Only the three native diagram kinds have structure. Point clouds have no surface to draw.
    if (file.type === "mermaid" && format === "json" && routesToBrowser(new TextDecoder().decode(bytes))) via = "source";
    if (file.type === "ply" && (format === "svg" || format === "pdf") && isPlyPointCloud(bytes)) via = "png";
    // A record preserves the stored data kind. Text supplied as bytes stays in base64.
    const asBytes = via === "source" ? typeof file.source !== "string" : binary;
    return { bytes, restored: { type: file.type, binary: asBytes, via }, warnings: file.warnings };
  }
  if (format !== "model" && format !== "scng") throw new RenderError("E_UNSUPPORTED", "expected a model output");
  return packSourceFile(type, source, format, budget);
}
