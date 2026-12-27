import { isUtf8 } from "node:buffer";
import { isBinaryDxf } from "../dxf/binary.ts";
import { RenderError } from "../errors.ts";
import { convertModelFile } from "../model/index.ts";
import { BINARY_INPUT_TYPES, INPUT_TYPES, type InputType, type RenderInputType } from "../types.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { packSourceFile, unpackSourceFile } from "./files.ts";

/** Validate a model conversion or return native source bytes to the parent for a normal render. */
export function render({ type, format, source, settings }: WorkerJob<RenderInputType>["request"]): BackendOutput {
  const budget = settings.model?.maxArrayBytes;
  if (type === "model" || type === "scng") {
    const path = type === "model" ? "source.scng.json" : "source.scng";
    if (format === "model" || format === "scng") return convertModelFile(path, source, format, budget);
    const file = unpackSourceFile(path, source, budget);
    if (!(INPUT_TYPES as readonly string[]).includes(file.type)) {
      throw new RenderError("E_UNSUPPORTED", `${file.type} is output only. Use unpackSourceFile to recover the original file.`);
    }
    const native = file.type as InputType;
    const bytes = typeof file.source === "string" ? new TextEncoder().encode(file.source) : file.source;
    const binary = BINARY_INPUT_TYPES.includes(native) || (native === "dxf" && isBinaryDxf(bytes));
    if (native === "dxf" && !binary && !isUtf8(bytes)) throw new RenderError("E_INPUT", "invalid DXF text encoding");
    return { bytes, restored: { type: native, binary }, warnings: file.warnings };
  }
  if (format !== "model" && format !== "scng") throw new RenderError("E_UNSUPPORTED", "expected a model output");
  return packSourceFile(type, source, format, budget);
}
