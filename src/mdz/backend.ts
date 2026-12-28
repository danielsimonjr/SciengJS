import { blockedWarnings, browserPathOf } from "../browser/input.ts";
import { SVG_PAGE_POLICY } from "../browser/page.ts";
import { renderHtmlPage } from "../browser/render.ts";
import { withAddedWarnings } from "../diagnostics.ts";
import { RenderError } from "../errors.ts";
import { writeStructure } from "../structure/write.ts";
import type { RenderAsset } from "../types.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { MDZ_MAX_BYTES, readMdz, type MdzDocument } from "./archive.ts";
import { mdzPage } from "./page.ts";

function resources(doc: MdzDocument): RenderAsset[] {
  const types = new Map<string, string>();
  const inventory = doc.manifest.assets;
  if (inventory && typeof inventory === "object") {
    for (const group of Object.values(inventory)) {
      if (!Array.isArray(group)) continue;
      for (const item of group) {
        const mime = item.mime_type;
        if (typeof mime === "string" && /^[\w!#$&^.+-]+\/[\w!#$&^.+-]+$/.test(mime)) types.set(item.path, mime);
      }
    }
  }
  const result: RenderAsset[] = [];
  for (const [name, bytes] of doc.files) {
    if (name === "manifest.json" || name === doc.entryPoint) continue;
    result.push({ name, bytes, mime: types.get(name) ?? "application/octet-stream" });
  }
  return result;
}

/** Extract the primary Markdown, list the files or render the document offline. */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  const { source, settings, format } = request;
  if (typeof source === "string") throw new RenderError("E_INPUT", "MDZ takes bytes");
  const doc = readMdz(source, Math.min(MDZ_MAX_BYTES, settings.maxMemoryMb * 1048576));
  const { manifest, files, entryPoint, markdown, warnings } = doc;
  if (format === "md") return { bytes: files.get(entryPoint)!, assets: resources(doc), warnings };
  if (format === "json") {
    const out = writeStructure({
      schema: "mdz", version: 1, source: "mdz", manifest, entryPoint, markdown,
      files: Array.from(files, ([name, data]) => ({ name, bytes: data.length })),
    }, settings.maxMemoryMb);
    return { bytes: out.bytes, warnings };
  }
  const page = await mdzPage(doc, request.options.strict === true, { ...settings, allowNetwork: "none" });
  if (format === "html") return { bytes: new TextEncoder().encode(page.html), warnings: page.warnings };
  if (format !== "pdf") return (await import("../interchange/documents.ts")).captureDocument(page, request);
  const out = await renderHtmlPage({
    html: page.html, policy: SVG_PAGE_POLICY + "; sandbox", format, browser: browserPathOf(settings.browser),
    timeoutMs: settings.timeoutMs, profileRemoveMs: settings.profileRemoveMs,
  });
  return { bytes: out.bytes, warnings: withAddedWarnings(page.warnings, blockedWarnings(out.blocked, out.blockedCount)) };
}
