import { packSourceFile } from "../interchange/files.ts";
import { LIMITS } from "../limits.ts";
import { convertModelFile, type ModelFileFormat } from "../model/index.ts";
import type { BackendOutput } from "../worker/protocol.ts";
import type { Outline } from "./rows.ts";

/** Keep the original text and the machine-readable view together, using only the document vocabulary. */
export function saveOutline(doc: Outline, source: string, format: ModelFileFormat, maxArrayBytes?: number): BackendOutput {
  const version = { version: "0.1", minVersion: "0.1" };
  const title = doc.schema === "lean" ? "Lean 4 module" : "YAML document";
  const view = JSON.stringify(doc);
  // The source is authoritative. Rebuild the derived view on demand if both cannot fit.
  const size = Buffer.byteLength(source) + Buffer.byteLength(view) + title.length + doc.source.length + "json".length;
  if (size > LIMITS.maxSourceBytes.default) {
    const file = packSourceFile(doc.source, source, format, maxArrayBytes);
    return { bytes: file.bytes, warnings: [...file.warnings, "Only the source fits in the model. Render it to JSON to recover the structure."] };
  }
  const document = {
    scieng: version,
    vocabularies: { doc: { ...version, id: "doc", required: true } },
    root: {
      type: "doc:document",
      props: { title },
      children: [
        { type: "doc:code", props: { language: doc.source, text: source } },
        { type: "doc:code", props: { language: "json", text: view } },
      ],
    },
  };
  const { bytes, warnings } = convertModelFile("document.scng.json", JSON.stringify(document), format, maxArrayBytes);
  return { bytes, warnings };
}
