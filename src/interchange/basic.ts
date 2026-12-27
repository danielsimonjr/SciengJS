import { RenderError } from "../errors.ts";
import { sourceText } from "../graph/text.ts";
import { jsonNumber, outlineRows } from "../outline/rows.ts";
import { drawing } from "../outline/views.ts";
import { DEFAULT_REGISTRY, registryKey } from "../registry.ts";
import type { InputType } from "../types.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import type { SourceFormat } from "./files.ts";
import { fromSvg, pngSvg, renderMedia } from "./media.ts";

type Request = WorkerJob<SourceFormat>["request"];
const encoder = new TextEncoder();

function sourceRecord({ source, type }: Request): BackendOutput {
  const text = typeof source === "string";
  const record = {
    schema: "source-file", version: 1, source: type,
    bytes: text ? Buffer.byteLength(source) : source.byteLength,
    encoding: text ? "utf8" : "base64",
    data: text ? source : Buffer.from(source).toString("base64"),
  };
  return {
    bytes: encoder.encode(JSON.stringify(record) + "\n"),
    warnings: ["No structure writer for this source. The JSON source record includes the complete original file."],
  };
}

async function jsonView(request: Request): Promise<BackendOutput> {
  const text = sourceText(request.source);
  let value;
  try {
    value = JSON.parse(text, request.format === "json" ? undefined : jsonNumber);
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    throw new RenderError("E_INPUT", "invalid JSON source");
  }
  if (request.format === "json") return { bytes: encoder.encode(text) };
  const warnings: string[] = [];
  const rows = outlineRows({ schema: "json", value, warnings });
  const view = drawing("JSON document", rows);
  const result = await fromSvg(view.text, request);
  return { ...result, warnings: [...warnings, ...view.warnings, ...(result.warnings ?? [])] };
}

// Reuse a native writer with its default options inside the same worker and time budget.
async function drawingView(type: InputType, request: Request): Promise<BackendOutput> {
  const via = request.drawing;
  if (via !== "png" && via !== "svg") throw new RenderError("E_INTERNAL", "missing basic view");
  const entry = DEFAULT_REGISTRY[registryKey(type, via)];
  const writer = await import(entry.moduleUrl) as { render(req: WorkerJob["request"]): BackendOutput | Promise<BackendOutput> };
  const image = await writer.render({ ...request, type, format: via });
  const svg = via === "png" ? pngSvg(image.bytes) : new TextDecoder().decode(image.bytes);
  const result = await fromSvg(svg, request);
  const warnings = via === "png" ? ["The view embeds a raster image of the source."] : [];
  return { ...result, warnings: [...warnings, ...(image.warnings ?? []), ...(result.warnings ?? [])] };
}

/** Render one of the basic outputs after the parent has ruled out a native pair. */
export async function render(request: Request): Promise<BackendOutput> {
  const { type, format } = request;
  if (type === "json") return jsonView(request);
  if (format === "json") return sourceRecord(request);
  switch (type) {
    case "html": case "ipynb": case "md": case "markdown":
      return (await import("./documents.ts")).renderDocument(type === "md" ? "markdown" : type, request);
    case "png": case "svg": case "webp": case "jpeg": {
      const result = await renderMedia(type, request);
      if (type !== "svg" && (format === "svg" || format === "pdf" || format === "html")) {
        result.warnings = ["The view embeds a raster image of the source.", ...(result.warnings ?? [])];
      }
      return result;
    }
    case "pdf": case "pdf3d": case "u3d": case "prc":
      return (await import("./binary.ts")).renderBinary(type, request);
    default: return drawingView(type, request);
  }
}
