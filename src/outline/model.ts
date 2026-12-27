import { convertModelFile, type ModelFileFormat } from "../model/index.ts";
import type { BackendOutput } from "../worker/protocol.ts";
import type { Outline } from "./rows.ts";

/** Keep the original text and the machine-readable view together, using only the document vocabulary. */
export function saveOutline(doc: Outline, source: string, format: ModelFileFormat): BackendOutput {
  const version = { version: "0.1", minVersion: "0.1" };
  const document = {
    scieng: version,
    vocabularies: { doc: { ...version, id: "doc", required: true } },
    root: {
      type: "doc:document",
      props: { title: doc.schema === "lean" ? "Lean 4 module" : "YAML document" },
      children: [
        { type: "doc:code", props: { language: doc.source, text: source } },
        { type: "doc:code", props: { language: "json", text: JSON.stringify(doc) } },
      ],
    },
  };
  const { bytes, warnings } = convertModelFile("document.scng.json", JSON.stringify(document), format);
  return { bytes, warnings };
}
