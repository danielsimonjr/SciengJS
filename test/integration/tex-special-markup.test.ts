import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { describe, expect, test } from "bun:test";
import { render } from "../../src/index.ts";
import { rejectionOf } from "../support/rejections.ts";
import { invariantFaults } from "../support/svg-invariant.ts";
import { BUNDLE_DIR_VAR, texConfig } from "../support/tikz-corpus.ts";

/**
 * The SVG of the TeX stage holds only the markup of the shared allow-list, whatever the specials of the source write.
 * Each payload goes through the public render to svg, png and (with a browser) pdf. A listener on 127.0.0.1 counts the
 * requests that the payloads aim at it: the count must stay 0.
 */
const bundleDir = process.env[BUNDLE_DIR_VAR];
if (!bundleDir) console.log(`SKIP test/integration/tex-special-markup.test.ts: ${BUNDLE_DIR_VAR} is not set.`);
const browser = process.env.SCIENG_BROWSER;
const run = bundleDir ? test : test.skip;

/** Sources whose specials write markup that the sanitiser removes. */
const removed = (origin: string): Record<string, string> => ({
  "script, remote image, handler and script link in a raw special":
    `\\begin{tikzpicture}\\draw (0,0)--(1,1);\\special{dvisvgm:raw <script>document.title="ran"</script><image href="${origin}/x.png" width="5" height="5"/><a xlink:href="javascript:alert(1)"><rect width="5" height="5" onclick="alert(1)"/></a>}\\end{tikzpicture}`,
  "foreignObject with a remote img in a node":
    `\\begin{tikzpicture}\\node{\\special{dvisvgm:raw <foreignObject><body xmlns="http://www.w3.org/1999/xhtml"><img src="${origin}/y"/></body></foreignObject>}x};\\end{tikzpicture}`,
  "script that loops in a rawdef": "\\begin{tikzpicture}\\draw (0,0)--(1,1);\\special{dvisvgm:rawdef <script>for(;;){}</script>}\\end{tikzpicture}",
  "remote use through rawset and rawput":
    `\\begin{tikzpicture}\\draw (0,0)--(1,1);\\special{dvisvgm:rawset a}\\special{dvisvgm:raw <use href="${origin}/s.svg#a"/>}\\special{dvisvgm:endrawset}\\special{dvisvgm:rawput a}\\end{tikzpicture}`,
  "animation of href to a script URL": '\\begin{tikzpicture}\\draw (0,0)--(1,1);\\special{dvisvgm:raw <animate attributeName="href" to="javascript:alert(1)"/>}\\end{tikzpicture}',
});

/** Sources whose specials write markup that is not well-formed: the render rejects with E_INPUT. */
const malformed: Record<string, string> = {
  "close of the root and a script after it": "\\begin{tikzpicture}\\draw (0,0)--(1,1);\\special{dvisvgm:raw </g></svg><script>x</script>}\\end{tikzpicture}",
  "stray color pop": "\\begin{tikzpicture}\\draw (0,0)--(1,1);\\special{color pop}\\special{color pop}\\end{tikzpicture}",
};

async function withListener(fn: (origin: string) => Promise<void>): Promise<number> {
  let hits = 0;
  const server = createServer((_req, res) => {
    hits += 1;
    res.end("x");
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    await fn(`http://127.0.0.1:${(server.address() as AddressInfo).port}`);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
  return hits;
}

const cfg = () => ({ ...texConfig(bundleDir!), timeoutMs: 60000, ...(browser ? { browser } : {}) });

describe("the specials of a TeX source cannot write markup outside the allow-list", () => {
  for (const format of ["svg", "png", "pdf"] as const) {
    const runFormat = format === "pdf" && !browser ? test.skip : run;
    runFormat(`tikz:${format}: each payload is removed or rejected, and the listener sees no request`, async () => {
      const hits = await withListener(async (origin) => {
        for (const [label, source] of Object.entries(removed(origin))) {
          const out = await render({ type: "tikz", format, source }, cfg());
          expect([label, out.warnings.length > 0]).toEqual([label, true]);
          if (format === "svg") {
            const svg = new TextDecoder().decode(out.bytes);
            expect([label, invariantFaults(svg)]).toEqual([label, []]);
            expect(svg).not.toContain("127.0.0.1");
          }
        }
        for (const [label, source] of Object.entries(malformed)) {
          const err = await rejectionOf(render({ type: "tikz", format, source }, cfg()));
          expect([label, err.code]).toEqual([label, "E_INPUT"]);
        }
      });
      expect(hits).toBe(0);
    }, 600000);
  }

  run("the animation, transparency group, shading, fading, pattern and color markup of the pgf driver keeps its bytes", async () => {
    const P = (s: string): string => `\\begin{tikzpicture}${s}\\end{tikzpicture}`;
    const sources = [
      "\\usetikzlibrary{animations}\n" + P('\\node :fill={0s="red",2s="blue"} [fill=blue!20,draw] {A};\\draw :rotate={0s="0",2s="90"} (0,0)--(1,0);'),
      "\\usetikzlibrary{animations}\n" + P('\\node :opacity={0s="1",2s="0"} {C};\\node [draw] :shift={along={(0,0) circle (1)} sloped in 2s} {D};'),
      P("\\begin{scope}[transparency group,opacity=.5]\\fill (0,0) circle(1);\\end{scope}\\shade[ball color=red] (3,0) circle (1);"),
      "\\color{blue}" + P("\\draw (0,0)--(1,1);\\node {\\textcolor{red}{x}};"),
      "\\usetikzlibrary{fadings,patterns,arrows.meta}\n" +
        P("\\shade[left color=red,right color=blue] (0,0) rectangle (2,1);\\begin{scope}\\clip (0,0) circle (1);\\fill[green,opacity=0.5] (-1,-1) rectangle (1,1);\\end{scope}\\draw[dashed,-{Stealth}] (0,0) -- (2,2);\\fill[blue,path fading=east] (3,0) rectangle (4,1);\\fill[pattern=north east lines] (5,0) rectangle (6,1);"),
    ];
    for (const source of sources) {
      const out = await render({ type: "tikz", format: "svg", source }, { ...texConfig(bundleDir!), timeoutMs: 60000 });
      expect([source, out.warnings]).toEqual([source, []]);
      expect(invariantFaults(new TextDecoder().decode(out.bytes))).toEqual([]);
    }
  }, 300000);
});

run("TikZ replaces a control character in a raw SVG title and warns", async () => {
  const source = "\\catcode1=12 \\begin{tikzpicture}\\draw (0,0)--(1,1);\\special{dvisvgm:raw <title>a\u0001b</title>}\\end{tikzpicture}";
  const out = await render({ type: "tikz", format: "svg", source }, texConfig(bundleDir!));
  const svg = new TextDecoder().decode(out.bytes);
  expect(svg).toContain("a\uFFFDb");
  expect(svg).not.toContain("\u0001");
  expect(out.warnings).toContain("each character outside the XML 1.0 range is shown as U+FFFD");
  expect(invariantFaults(svg)).toEqual([]);
}, 120000);
