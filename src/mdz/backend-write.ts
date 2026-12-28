import { RenderError } from "../errors.ts";
import { sourceText } from "../graph/text.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { writeMdz } from "./write.ts";

async function toMarkdown(request: WorkerJob["request"]): Promise<BackendOutput> {
  const md = { ...request, format: "md" as const };
  switch (request.type) {
    case "html": return (await import("../html/backend-md.ts")).render(request);
    case "ipynb": return (await import("../ipynb/backend-md.ts")).render(md);
    case "cad": return (await import("../mesh/backend-dfm.ts")).render(md);
    case "dmn": return (await import("../dmn/backend-md.ts")).render(md);
    case "lean": case "yaml": return (await import("../outline/backend.ts")).render(md);
    default: throw new RenderError("E_UNSUPPORTED", "the input has no Markdown writer");
  }
}

/** Package the source text or the existing Markdown result, including any extracted HTML images. */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  if (request.type === "markdown") {
    const { title } = request.options;
    return { bytes: writeMdz(sourceText(request.source), typeof title === "string" ? { title } : {}) };
  }
  const out = await toMarkdown(request);
  const markdown = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(out.bytes);
  const bytes = writeMdz(markdown, out.assets ? { assets: out.assets } : {});
  return { bytes, warnings: out.warnings ?? [] };
}
