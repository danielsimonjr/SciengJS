// Two limits of the TeX stage, with the real bundles: a font that no bundle holds rejects with E_UNSUPPORTED that names the font,
// and the pgf rdf library draws its picture while the sanitiser removes the RDF attributes of the groups.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, describe, expect, test } from "bun:test";
import { render as renderPublic } from "../../src/index.ts";
import { rejectionOf } from "../support/rejections.ts";
import { renderTikzSvg } from "../support/tikz-corpus.ts";

const BUNDLE_DIR = process.env.SCIENG_TEX_BUNDLE_DIR;
if (BUNDLE_DIR === undefined || BUNDLE_DIR === "") {
  console.log("SKIP test/integration/tex-font-rdf.test.ts: SCIENG_TEX_BUNDLE_DIR is not set. It names the folder that `node tools/tex/bundles.mjs pack` wrote.");
}
/** A test that renders. It skips without the bundles. The limit is a guard against a hang: no test asserts a time. */
const run = (name: string, fn: () => Promise<void>, timeout = 120000): void => (BUNDLE_DIR ? test : test.skip)(name, fn, timeout);
const scratch = mkdtempSync(path.join(tmpdir(), "scieng-tex-font-rdf-"));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

const settings = () => ({ cacheDir: path.join(scratch, "cache"), texBundleUrl: pathToFileURL(BUNDLE_DIR!).href + "/", allowNetwork: "tex-bundles" as const, timeoutMs: 120000 });
const render = async (source: string): Promise<{ svg: string }> => ({ svg: await renderTikzSvg(source, settings()) });

describe("a font that no bundle holds", () => {
  const symbol = String.raw`\begin{tikzpicture}` + "\n" + String.raw`\node {20\textdegree};` + "\n" + String.raw`\end{tikzpicture}`;

  run("a TS1 text symbol rejects with E_UNSUPPORTED that names the font and the source line, not with the raw TeX error", async () => {
    const err = await rejectionOf(render(symbol));
    expect(err.code).toBe("E_UNSUPPORTED");
    expect(err.message).toContain("TS1/cmr/m/n/10");
    expect(err.message).toContain("tcrm1000.tfm");
    expect(err.message).not.toContain("TeX stopped");
    expect(err.line).toBe(2);
  });

  run("the same symbol after \\usepackage{textcomp} gives the same error", async () => {
    const err = await rejectionOf(render(String.raw`\usepackage{textcomp}` + "\n" + symbol));
    expect(err.code).toBe("E_UNSUPPORTED");
    expect(err.message).toContain("tcrm1000.tfm");
  });

  run("another TeX error keeps E_INPUT and its whole message", async () => {
    const err = await rejectionOf(render(String.raw`\begin{tikzpicture}\node {\nosuchcommandatall};\end{tikzpicture}`));
    expect(err.code).toBe("E_INPUT");
    expect(err.message).toContain("Undefined control sequence.");
  });
});

describe("the rdf library of pgf", () => {
  const draw = (source: string): Promise<{ svg: string; warnings: string[] }> =>
    renderPublic({ type: "tikz", format: "svg", source }, settings()).then((out) => ({ svg: new TextDecoder().decode(out.bytes), warnings: out.warnings ?? [] }));
  const RDF_ATTRIBUTES = /\s(about|property|resource|src|content|typeof|vocab|prefix|datatype|href|rel|rev|inlist)=/;

  run("a statement draws its picture, and the sanitiser removes the three attributes that the driver puts on the group, one warning each", async () => {
    const out = await draw(
      String.raw`\usetikzlibrary{rdf}` +
        "\n" +
        String.raw`\begin{tikzpicture}[rdf engine on]\node[draw, rdf engine={statement={subject={http://example.org/box}, predicate={dc:title}, object={Box}}}] {Box};\end{tikzpicture}`,
    );
    expect(out.svg).toContain("<path");
    expect(out.svg).not.toMatch(RDF_ATTRIBUTES);
    expect(out.warnings).toEqual(["an attribute about of g was removed", "an attribute property of g was removed", "an attribute resource of g was removed"]);
  });

  run("the src attribute of the driver, which the shared allow-list refuses, is removed with a warning, and the address is not in the SVG", async () => {
    const out = await draw(
      String.raw`\usetikzlibrary{rdf}\makeatletter` +
        "\n" +
        String.raw`\begin{tikzpicture}\pgfsys@rdf@about{http://example.org/box}\pgfsys@rdf@property{dc:title}\pgfsys@rdf@content{Box}\pgfsys@rdf@src{http://127.0.0.1:1/x}` +
        String.raw`\begin{scope}[rdf engine on]\draw (0,0) rectangle (1,1);\end{scope}\end{tikzpicture}`,
    );
    expect(out.svg).toContain("<path");
    expect(out.svg).not.toMatch(RDF_ATTRIBUTES);
    expect(out.svg).not.toContain("127.0.0.1");
    expect(out.warnings).toEqual([
      "an attribute about of g was removed",
      "an attribute property of g was removed",
      "an attribute src of g was removed",
      "an attribute content of g was removed",
    ]);
  });
});
