import { limitError } from "../errors.ts";
import { LIMITS } from "../limits.ts";
import { drawBlock } from "../markdown/blocks.ts";
import { buildDocument, type DocumentPage } from "../markdown/document.ts";
import { IMAGE_WARNING } from "../markdown/inline.ts";
import { MAX_DOCUMENT_WARNINGS, readMarkdown, type OfflineDocument } from "../markdown/reader.ts";
import type { BackendSettings } from "../worker/protocol.ts";
import type { MdzDocument } from "./archive.ts";
import { archiveImages } from "./page-images.ts";

/** Read only simple directive attributes. No value is inserted as markup or treated as a command. */
function attributes(text: string): Map<string, string> {
  const result = new Map<string, string>();
  for (const match of text.matchAll(/[\s[{]([a-z_]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s}\]]+))/gi)) {
    result.set(match[1], match[2] ?? match[3] ?? match[4]);
  }
  return result;
}

function offlineDocument(doc: MdzDocument): OfflineDocument {
  const media = archiveImages(doc);
  let cells = 0;
  return {
    ...media,
    table(count, line) {
      cells += count;
      if (cells > LIMITS.maxMdzCells.default) throw limitError("maxMdzCells", "too many table cells in the MDZ page", { line });
    },
    directive(text, warn) {
      const name = /^::([a-z]+)\b/.exec(text)?.[1];
      if (name === "cell") return { literalNext: true };
      if (name === "include") {
        const attr = attributes(text);
        const target = attr.get("path") ?? attr.get("target") ?? text;
        warn("the page shows the include target without reading it");
        return { inline: { kind: "text", text: `[Included: ${target}]` } };
      }
      if (name === "output") {
        const attr = attributes(text);
        const src = attr.get("src");
        if (!src) return { literalNext: true };
        if (attr.get("type") === "image") {
          const inline = media.image(src, attr.get("alt") ?? "", warn);
          if (inline) return { inline };
          warn(IMAGE_WARNING);
          return { inline: { kind: "text", text: attr.get("alt") || "[Image output]" } };
        }
      }
      // Unsupported directives remain visible as escaped text. Do not parse Markdown inside their attributes.
      return { inline: { kind: "text", text } };
    },
  };
}

/** Render the primary MDZ document in memory. The page never loads external resources or starts a kernel. */
export async function mdzPage(doc: MdzDocument, strict: boolean, settings: BackendSettings): Promise<DocumentPage> {
  // Check the expanded text before the Markdown reader allocates an object for every line.
  const breaks = /\r\n?|\n/g;
  let line = 1;
  while (breaks.test(doc.markdown) && breaks.lastIndex < doc.markdown.length) {
    if (++line > LIMITS.maxMdzLines.default) throw limitError("maxMdzLines", "too many lines in the MDZ page", { line });
  }
  const parsed = readMarkdown(doc.markdown, offlineDocument(doc));
  const warnings = [...doc.warnings, ...parsed.warnings];
  parsed.warnings = warnings.slice(0, MAX_DOCUMENT_WARNINGS);
  parsed.hidden += warnings.length - parsed.warnings.length;
  return buildDocument(parsed, strict, settings, (language, source, backend) => drawBlock(language, source, backend, false));
}
