import { FOURJS_MODULES } from "../browser/pinned.ts";
import { escapeHtmlText } from "../svg/safe.ts";
import { VIEWER_SCRIPT } from "./viewer-script.ts";

/** The options of a viewer page. */
export interface ViewerOptions {
  /** The page title. */
  title?: string;
  /** True shows the panel with the section and exploded view controls. A png render hides the panel. */
  controls?: boolean;
}

const PAGE_STYLE = "html,body{margin:0;height:100%;overflow:hidden;background:#f2f4f7}";

/**
 * The JSON text of a value for the body of a script element. Each < becomes the six characters backslash, u, 0, 0, 3 and
 * c, so that no text of the value can close the element or open a comment. A JSON reader returns the same value.
 */
export function jsonForScript(value: unknown): string {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

/**
 * Build a viewer page from the binary glTF of the mesh writer. Pin every module in the import map and in a
 * preload link. The browser stage serves these exact URLs from the checked local copies.
 */
export function viewerPageHtml(glb: Uint8Array, options: ViewerOptions = {}): string {
  const imports: Record<string, string> = {};
  const integrity: Record<string, string> = {};
  for (const m of FOURJS_MODULES) {
    imports[m.path.replace("dist/", "fourjs/")] = m.url;
    integrity[m.url] = m.sri;
  }
  const importMap = jsonForScript({ imports, integrity });
  const preload = FOURJS_MODULES.map(
    (m) => `<link rel="modulepreload" href="${m.url}" integrity="${m.sri}" crossorigin="anonymous">`,
  ).join("");
  const script = VIEWER_SCRIPT.replace("@@GLB@@", Buffer.from(glb).toString("base64"))
    .replace("@@CONTROLS@@", options.controls === false ? "false" : "true");
  return (
    '<!DOCTYPE html><html><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">' +
    `<title>${escapeHtmlText(options.title ?? "model")}</title><style>${PAGE_STYLE}</style>` +
    `<script type="importmap">${importMap}</script>${preload}</head><body>` +
    `<script type="module">${script}</script></body></html>`
  );
}
