import { RenderError } from "../errors.ts";
import { sourceText } from "../graph/text.ts";
import { writeStructure } from "../structure/write.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { outlineRows, readOutline } from "./rows.ts";
import { isLeanDocument, leanToYaml, writeYaml, yamlToLean } from "./translate.ts";
import { drawing, html, markdown, mathml } from "./views.ts";

function output(text: string, warnings: string[] = []): BackendOutput {
  return { bytes: new TextEncoder().encode(text), warnings };
}

/** Parse once, then select the data writer or the drawing stage. Only drawings need rows. */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  const { type, format, settings } = request;
  if (type !== "lean" && type !== "yaml") throw new RenderError("E_UNSUPPORTED", "expected a Lean or YAML source");
  const source = sourceText(request.source);
  const doc = readOutline(type, source);
  const title = type === "lean" ? "Lean 4 module" : "YAML document";
  switch (format) {
    case "json": return writeStructure(doc, settings.maxMemoryMb);
    case "scng":
    case "model": return (await import("./model.ts")).saveOutline(doc, source, format, settings.model?.maxArrayBytes);
    case "lean":
      if (doc.schema === "lean") return output(source);
      return output(yamlToLean(doc.value), isLeanDocument(doc.value)
        ? ["Restored Lean source can contain arbitrary commands. Review it before running Lean."] : []);
    case "yaml": return output(doc.schema === "lean" ? leanToYaml(source, doc) : writeYaml(doc.value));
    case "md": return output(markdown(title, source));
  }

  const rows = outlineRows(doc);
  if (format === "mathml") {
    const table = mathml(rows);
    return output(table.text, table.warnings);
  }
  if (format === "png") {
    const { renderSvgStageToPng } = await import("../graph/backend-png.ts");
    return renderSvgStageToPng(request, async () => {
      const { text: svg, warnings } = drawing(title, rows);
      return { svg, warnings };
    });
  }
  if (format === "svg" || format === "html" || format === "pdf") {
    const svg = drawing(title, rows);
    if (format === "pdf") {
      const { drawSvgToPdf } = await import("../mermaid/browser.ts");
      const pdf = await drawSvgToPdf(svg.text, settings);
      return { bytes: pdf.bytes, warnings: [...svg.warnings, ...pdf.warnings] };
    }
    const view = format === "html" ? html(title, source, svg) : svg;
    return output(view.text, view.warnings);
  }
  return (await import("./mesh.ts")).renderOutlineMesh(request, rows);
}
