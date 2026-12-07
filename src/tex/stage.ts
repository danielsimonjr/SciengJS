import { RenderError } from "../errors.ts";
import type { BackendSettings } from "../worker/protocol.ts";
import { findBundle, loadBundleBytes, loadBundles, requestBundles, unpackBundle, type BundlePort, type BundleSettings } from "./bundles.ts";
import { detectBundles, sanitize, type BundleName } from "./detect.ts";
import { splitPreamble } from "./preamble.ts";
import { renderTex, type RenderTexResult, type TexEngine } from "./render.ts";
import { TexTree } from "./vfs.ts";

/** The packages that the format holds. A wrapped source does not load them again. */
const FORMAT_PACKAGES: ReadonlySet<string> = new Set(["tikz", "pgf", "xcolor", "circuitikz", "standalone"]);

/** The loaded engine of the core bundle: the module, the format and the tree of the core files. */
export interface LoadedCore {
  engine: TexEngine;
  format: { name: string; bytes: Uint8Array };
  tree: TexTree;
}

let loadedCore: { sha256: string; value: LoadedCore } | undefined;

/** The names in the core bundle that are the engine, not tree files. */
const ENGINE_FILES = new Set(["engine.wasm", "engine.symbols.json", "tex.pool", "scieng.fmt"]);

async function wasmModule(bytes: Uint8Array): Promise<object> {
  const api = (globalThis as unknown as { WebAssembly: { compile(b: Uint8Array): Promise<object> } }).WebAssembly;
  return api.compile(bytes);
}

/**
 * Loads the core bundle once per process. The loaded value is reused while the pinned hash is the same. When the
 * parent process gives the files in `settings.texCore`, the worker uses them, reads no bundle file and keeps no copy.
 */
export async function loadCore(
  settings: BundleSettings & Pick<BackendSettings, "texCore" | "texCoreError">,
): Promise<LoadedCore> {
  if (settings.texCore !== undefined) return coreOf(settings.texCore);
  if (settings.texCoreError !== undefined) throw new RenderError(settings.texCoreError.code, settings.texCoreError.message);
  const entry = findBundle("core");
  if (loadedCore?.sha256 === entry.sha256) return loadedCore.value;
  const value = await coreOf(unpackBundle(await loadBundleBytes(entry, settings)));
  loadedCore = { sha256: entry.sha256, value };
  return value;
}

/** Builds the loaded core from the files of the core bundle. */
async function coreOf(files: ReadonlyMap<string, Uint8Array>): Promise<LoadedCore> {
  const need = (name: string): Uint8Array => {
    const f = files.get(name);
    if (f === undefined) throw new RenderError("E_INTEGRITY", `the core TeX bundle has no file ${name}`);
    return f;
  };
  const tree = new TexTree();
  for (const [name, bytes] of files) if (!ENGINE_FILES.has(name)) tree.add(name, bytes);
  const value: LoadedCore = {
    engine: {
      module: await wasmModule(need("engine.wasm")),
      symbols: JSON.parse(new TextDecoder().decode(need("engine.symbols.json"))),
      pool: need("tex.pool"),
    },
    format: { name: "scieng.fmt", bytes: need("scieng.fmt") },
    tree,
  };
  return value;
}

/** The default families of the Latin Modern fonts, as in the first lines of `lmodern.sty`. */
const LATIN_MODERN_DEFAULTS = "\\renewcommand{\\rmdefault}{lmr}\\renewcommand{\\sfdefault}{lmss}\\renewcommand{\\ttdefault}{lmtt}";

/** The first `\documentclass` of a clean text, with its option list and its class name. */
const DOCUMENT_CLASS = /\\documentclass\s*(?:\[([^\]]*)\])?(\s*\{[^}]*\})?/;

/**
 * Makes a standalone document from a TikZ source. The wrapper adds no line break, so a line of TeX is a line of the source.
 *
 * A source with a `\documentclass` is a document: the function adds the class option `dvisvgm`, which selects the DVI
 * driver of the format. Any other source is the body: the function adds the `standalone` class and one `\usepackage`
 * for each detected package that the format does not hold and that the source does not load itself, in front of the first
 * line. The `document` environment starts after the leading preamble statements of the source (see `splitPreamble`).
 *
 * `colorTables` lists the xcolor name tables that the source asks for. The format holds xcolor, so the options of a class
 * or of `\PassOptionsToPackage` do not reach it. The function loads xcolor again with the tables.
 *
 * `latinModern` is true for a source that asks for the T1 or TS1 encoding. The `fontenc` package loads the font of its
 * encoding at once, in the default family. The family `cmr` of T1 needs the EC metric files, and no bundle holds them.
 * So the wrapper sets the Latin Modern families as the defaults, right after the class line and the colour tables and before
 * any line of the source. This is the setting that the first lines of `lmodern.sty` make. The math fonts stay as they are,
 * unless the source loads the package `lmodern` itself.
 */
export function wrapSource(source: string, packages: readonly string[], colorTables: readonly string[] = [], latinModern = false): string {
  const clean = sanitize(source);
  const tables =
    (colorTables.length === 0 ? "" : `\\usepackage[${colorTables.join(",")}]{xcolor}`) + (latinModern ? LATIN_MODERN_DEFAULTS : "");
  const doc = DOCUMENT_CLASS.exec(clean);
  if (doc !== null) {
    const list = (doc[1] ?? "").split(",").map((s) => s.trim()).filter((s) => s !== "");
    const head = `\\documentclass[${[...new Set([...list, "dvisvgm"])].join(",")}]${(doc[2] ?? "").trim()}${tables}`;
    const kept = "\n".repeat((source.slice(doc.index, doc.index + doc[0].length).match(/\n/g) ?? []).length);
    return source.slice(0, doc.index) + head + kept + source.slice(doc.index + doc[0].length);
  }
  const { bodyStart, loaded } = splitPreamble(clean);
  const uses = packages.filter((p) => !FORMAT_PACKAGES.has(p) && !loaded.includes(p)).map((p) => `\\usepackage{${p}}`);
  return `\\documentclass[dvisvgm]{standalone}${tables}${uses.join("")}${source.slice(0, bodyStart)}\\begin{document}${source.slice(bodyStart)}\n\\end{document}\n`;
}

/** What a tikz render gives: the SVG text and the warnings. */
export interface TikzSvg {
  svg: string;
  warnings: string[];
}

/**
 * Loads the extra bundles of a source. With the port of the bundle service, the parent loads each bundle once for all
 * workers. Without a port (a direct call, not a render of the public API), this thread loads them.
 */
export async function loadExtra(
  names: readonly Exclude<BundleName, "core">[],
  settings: BundleSettings,
  port: BundlePort | undefined,
): Promise<ReadonlyMap<BundleName, ReadonlyMap<string, Uint8Array>>> {
  if (names.length === 0) return new Map();
  return port === undefined ? loadBundles(names, settings) : requestBundles(port, names);
}

/** Renders one tikz source to SVG: detects the bundles, loads them, wraps the source and runs the engine. */
export async function renderTikzSvg(
  source: string,
  options: Record<string, unknown>,
  settings: Pick<BackendSettings, "cacheDir" | "texBundleUrl" | "allowNetwork" | "timeoutMs" | "texCore" | "texCoreError" | "texBundles">,
): Promise<TikzSvg> {
  const detected = detectBundles(source);
  const bundleSettings: BundleSettings = {
    cacheDir: settings.cacheDir,
    texBundleUrl: settings.texBundleUrl,
    allowNetwork: settings.allowNetwork,
    timeoutMs: settings.timeoutMs,
  };
  const base = await loadCore({
    ...bundleSettings,
    ...(settings.texCore === undefined ? {} : { texCore: settings.texCore }),
    ...(settings.texCoreError === undefined ? {} : { texCoreError: settings.texCoreError }),
  });
  const extra = detected.bundles.filter((b): b is Exclude<BundleName, "core"> => b !== "core");
  const tree = base.tree.fork();
  for (const files of (await loadExtra(extra, bundleSettings, settings.texBundles)).values()) {
    for (const [name, bytes] of files) tree.add(name, bytes);
  }
  const margin = options.margin;
  if (margin !== undefined && (typeof margin !== "number" || !Number.isFinite(margin) || margin < 0)) {
    throw new RenderError("E_INPUT", "option margin must be a number that is zero or more");
  }
  const result: RenderTexResult = await renderTex({
    engine: base.engine,
    format: base.format,
    tree,
    source: wrapSource(source, detected.packages, detected.colorTables, detected.latinModern),
    jobName: "job",
    timeoutMs: settings.timeoutMs,
    ...(margin === undefined ? {} : { margin }),
  });
  const warnings: string[] = [...result.warnings];
  if (result.missing.length > 0) warnings.push(`${result.missing.length} glyph(s) have no outline in the bundled fonts`);
  return { svg: result.svg, warnings };
}
