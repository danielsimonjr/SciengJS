import { describe, expect, test } from "bun:test";
import { parse } from "parse5";
import { RenderError } from "../../src/errors.ts";
import { render } from "../../src/index.ts";
import { LIMITS } from "../support/limits.ts";
import { PAYLOADS as SVG_PAYLOADS } from "../support/svg-invariant.ts";

// The output safety rule of the html writers: a text of the source stays text. The page of each payload has the same
// elements and the same attribute names as the page of a plain text. parse5 reads each page, so
// the check does not use a reader of the engine.

interface Node {
  nodeName: string;
  tagName?: string;
  value?: string;
  attrs?: { name: string; value: string }[];
  childNodes?: Node[];
}

/** The payloads of the SVG matrix, and the ways out of a title, a script, a style, a pre and a text area of an HTML page. */
const PAYLOADS: readonly string[] = [
  ...SVG_PAYLOADS,
  "</title><script>alert(1)</script>",
  "</script ><img src=x onerror=alert(1)>",
  "<!--<script >",
  "</style></pre></code></textarea><iframe src=javascript:alert(1)>",
];

const dec = new TextDecoder();
const line = (p: string): string => p.replace(/[\r\n]/g, " ");

/** Each element of a page in document order, with its attribute names. */
function elements(page: string): { name: string; attrs: { name: string; value: string }[] }[] {
  const out: { name: string; attrs: { name: string; value: string }[] }[] = [];
  const walk = (node: Node): void => {
    if (node.tagName !== undefined) out.push({ name: node.tagName, attrs: node.attrs ?? [] });
    for (const child of node.childNodes ?? []) walk(child);
  };
  walk(parse(page) as unknown as Node);
  return out;
}

const shape = (page: string): string[] => elements(page).map((e) => `${e.name} ${e.attrs.map((a) => a.name).join(" ")}`);

type Make = (p: string) => { type: string; source: string; options?: Record<string, unknown> };

/** The writers where a text of the source can never give an element. */
const TEXT_ONLY: Record<string, Make> = {
  plot: (p) => ({
    type: "plot",
    source: JSON.stringify({
      data: [{ type: "scatter", mode: "lines+markers", name: p, x: [1, 2], y: [1, 2], text: [p, p] }],
      layout: { title: { text: p }, xaxis: { title: { text: p } } },
    }),
  }),
  csv: (p) => ({ type: "csv", source: `x,"${line(p).replace(/"/g, '""')}"\n1,2\n2,3\n` }),
  jcamp: (p) => ({
    type: "jcamp",
    source: `##TITLE=${line(p)}\n##JCAMP-DX=4.24\n##DATA TYPE=INFRARED SPECTRUM\n##XUNITS=1/CM\n##YUNITS=${line(p)}\n##XFACTOR=1\n##YFACTOR=1\n##FIRSTX=1\n##LASTX=3\n##NPOINTS=3\n##XYDATA=(X++(Y..Y))\n1 1 2 3\n##END=\n`,
  }),
  xyz: (p) => ({ type: "xyz", source: `2\n${line(p)}\nO 0 0 0\nH 0 0 0.96\n` }),
  "ipynb code": (p) => ({
    type: "ipynb",
    source: JSON.stringify({
      nbformat: 4, nbformat_minor: 5, metadata: { language_info: { name: p } },
      cells: [{
        cell_type: "code", id: "a", metadata: {}, execution_count: 1, source: p,
        outputs: [
          { output_type: "stream", name: "stdout", text: p },
          { output_type: "error", ename: p, evalue: p, traceback: [p] },
          { output_type: "execute_result", execution_count: 1, metadata: {}, data: { "text/plain": p } },
        ],
      }],
    }),
  }),
  "markdown code": (p) => ({ type: "markdown", source: `~~~~js ${line(p)}\n${line(p)}\n~~~~\n` }),
};

/** The writers where a text of the source is Markdown, so it can give a harmless element. */
const MARKDOWN: Record<string, Make> = {
  "markdown text": (p) => ({ type: "markdown", source: `# ${line(p)}\n\n${line(p)}\n\n| ${line(p).replace(/\|/g, "")} |\n|---|\n| b |\n\n[a](<${line(p).replace(/[<>]/g, "")}> "t")\n` }),
  "ipynb markdown": (p) => ({ type: "ipynb", source: JSON.stringify({ nbformat: 4, nbformat_minor: 5, metadata: {}, cells: [{ cell_type: "markdown", id: "a", metadata: {}, source: `# ${line(p)}\n\n${p}` }] }) }),
};

/** The page of a request, or undefined for a clean rejection. Any other error is a fault. */
async function pageOf(req: ReturnType<Make>, faults: string[]): Promise<string | undefined> {
  try {
    return dec.decode((await render({ type: req.type, format: "html", source: req.source, options: req.options } as never)).bytes);
  } catch (err) {
    if (!(err instanceof RenderError) || !["E_INPUT", "E_LIMIT"].includes(err.code)) faults.push(`unexpected ${String(err).slice(0, 160)}`);
    return undefined;
  }
}

describe("the html payload matrix", () => {
  for (const [writer, make] of Object.entries(TEXT_ONLY)) {
    test(`${writer}: each payload gives the elements of a plain text, or a clean rejection`, async () => {
      const faults: string[] = [];
      // Two words, because one word is a valid name of a language, and a code element takes a class for that name.
      const plain = await pageOf(make("two words"), faults);
      expect(faults).toEqual([]);
      const expected = shape(plain!);
      let rendered = 0;
      for (const p of PAYLOADS) {
        const page = await pageOf(make(p), faults);
        if (page === undefined) continue;
        rendered++;
        const found = shape(page);
        if (found.join("\n") !== expected.join("\n")) faults.push(`${JSON.stringify(p.slice(0, 40))}: ${found.filter((e, i) => e !== expected[i]).slice(0, 3).join(" | ")}`);
        if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(page)) faults.push(`${JSON.stringify(p.slice(0, 40))}: a control character`);
      }
      expect(faults).toEqual([]);
      // The strict JSON and table readers can reject a payload with a forbidden character or a payload that is too long.
      expect(rendered).toBeGreaterThanOrEqual(PAYLOADS.length - 1);
    }, LIMITS.payloadMatrixTestMs);
  }

  for (const [writer, make] of Object.entries(MARKDOWN)) {
    test(`${writer}: no payload gives a script, a frame, a form, an event handler or a script link`, async () => {
      const faults: string[] = [];
      const scripts = elements((await pageOf(make("word"), faults))!).filter((e) => e.name === "script").length;
      let rendered = 0;
      for (const p of PAYLOADS) {
        const page = await pageOf(make(p), faults);
        if (page === undefined) continue;
        rendered++;
        const found = elements(page);
        const at = JSON.stringify(p.slice(0, 40));
        if (found.filter((e) => e.name === "script").length !== scripts) faults.push(`${at}: a script`);
        for (const e of found) {
          if (["iframe", "form", "object", "embed", "base", "foreignobject", "animate", "set"].includes(e.name)) faults.push(`${at}: element ${e.name}`);
          for (const a of e.attrs) {
            if (/^on/i.test(a.name)) faults.push(`${at}: event handler ${a.name}`);
            const url = a.value.replace(/[\u0000- ]/g, "").toLowerCase();
            if (["href", "src", "xlink:href"].includes(a.name) && /^(javascript|data:text|vbscript|file):?/.test(url)) faults.push(`${at}: ${a.name}=${url.slice(0, 40)}`);
          }
        }
        if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(page)) faults.push(`${at}: a control character`);
      }
      expect(faults).toEqual([]);
      expect(rendered).toBe(PAYLOADS.length);
    }, LIMITS.payloadMatrixTestMs);
  }
});
