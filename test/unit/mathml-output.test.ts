// The output format mathml of the input type math: presentation MathML from the TeX parse, with nothing that links, acts or tracks.
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { readXml } from "../../src/xml/strict.ts";
import { MATHML_ATTRIBUTES, MATHML_NAMESPACE, mathmlValueAllowed, readMathml } from "../../src/math/mathml.ts";
import { mathToMathml } from "../../src/math/mathml-write.ts";
import { render as renderMathml } from "../../src/math/backend-mathml.ts";
import { MHCHEM_ALIASES } from "../../src/math/font-ranges.ts";
import { FORBIDDEN_CHAR_WARNING } from "../../src/svg/safe.ts";
import type { XmlElement } from "../../src/xml/strict.ts";
import type { WorkerJob } from "../../src/worker/protocol.ts";
import { rejectionOf } from "../support/rejections.ts";
import { testSettings } from "../support/settings.ts";
import { renderIsolated } from "../support/test-registry.ts";

const CORPUS = fileURLToPath(new URL("../corpus/math", import.meta.url));
const sources = readdirSync(CORPUS).filter((f) => f.endsWith(".tex")).sort();
const expectedOf = (file: string): string => file.replace(/\.tex$/, ".expected.mml");
const NONE = { allowNetwork: "none" as const };
/** The corpus sources that hold a tag. */
const TAGGED: readonly string[] = ["align-tags.tex", "tag-star.tex", "tag.tex"];
const reject = (source: string): Promise<{ mathml: string; warnings: string[] }> => mathToMathml(source, { display: true });

/** The MathML of a source that the stage must accept. A rejection fails an assertion with its message. */
async function write(source: string): Promise<{ mathml: string; warnings: string[] }> {
  try {
    return await mathToMathml(source, { display: true });
  } catch (err) {
    expect(String(err)).toBe("no rejection");
    throw err;
  }
}

/** Each element of a tree, the root first. */
function elementsOf(root: XmlElement): XmlElement[] {
  const all: XmlElement[] = [];
  const stack = [root];
  while (stack.length > 0) {
    const element = stack.pop()!;
    all.push(element);
    stack.push(...element.children);
  }
  return all;
}

/** The sources of the measure of issue 223 that hold an item which the output must not keep. */
const HARD: Record<string, string> = {
  reference: String.raw`\begin{align}a&=b\label{q}\\c&=d\end{align} \eqref{q} \ref{q}`,
  tag: String.raw`\begin{equation}a=b\tag{1}\end{equation}`,
  variants: String.raw`\mathcal{A}\mathbb{R}\mathfrak{g}\boldsymbol{x}\mathit{ab}\mathtt{c}\mathsf{d}\mathrm{e}`,
  colour: String.raw`\color{red}{y}\textcolor{blue}{z}\colorbox{yellow}{x}\fcolorbox{red}{blue}{x}`,
  boxes: String.raw`\boxed{x}\phantom{x}\smash{x}\rule{1em}{2pt}\mathstrut\llap{x}\raise 2pt {x}`,
  stretch: String.raw`\left(\frac{a}{b}\right)\bigl(\Bigr)\underbrace{a+b}_{n}\xrightarrow{k}\sqrt[3]{x}`,
  array: String.raw`\begin{array}{|c|r|}\hline a&b\\ \hline\end{array}\begin{cases}1&x>0\\0&\text{else}\end{cases}`,
  chemistry: String.raw`\ce{A <=> B} \ce{A ->[x] B} \ce{^{227}_{90}Th+} \ce{H2O ^ v}`,
  operator: String.raw`\operatorname{foo}\lim_{x\to0}\not=\substack{a\\b}\mathchoice{a}{b}{c}{d}{a \over b}`,
};

describe("the mathml output of the math corpus", () => {
  test("each source has an expected MathML file, and each expected file has a source", () => {
    expect(readdirSync(CORPUS).filter((f) => f.endsWith(".expected.mml")).sort()).toEqual(sources.map(expectedOf));
  });

  for (const file of sources) {
    test(`${file}: the public render is byte-exact with its expected MathML and gives no warning`, async () => {
      const source = readFileSync(join(CORPUS, file), "utf8");
      const result = await renderIsolated({ type: "math", source, format: "mathml" }, NONE);
      expect(new TextDecoder().decode(result.bytes)).toBe(readFileSync(join(CORPUS, expectedOf(file)), "utf8"));
      expect(result.warnings).toEqual([]);
      expect(result.mime).toBe("application/mathml+xml");
      expect(result.backend).toBe("math/mathjax");
    }, 60000);
  }
});

describe("what the output holds", () => {
  const all: [string, string][] = [...sources.map((file): [string, string] => [file, readFileSync(join(CORPUS, file), "utf8")]), ...Object.entries(HARD)];

  for (const [name, source] of all) {
    test(`${name}: strict XML, the MathML namespace, display block, and only attributes of the table`, async () => {
      const { mathml, warnings } = await write(source);
      expect(warnings).toEqual([]);
      const root = readXml(mathml).root;
      expect([root.local, root.namespace]).toEqual(["math", MATHML_NAMESPACE]);
      expect(mathml.startsWith(`<math xmlns="${MATHML_NAMESPACE}" display="block"`)).toBe(true);
      expect(root.attributes.map((a) => [a.name, a.value])).toContainEqual(["display", "block"]);
      for (const element of elementsOf(root)) {
        expect(element.namespace).toBe(MATHML_NAMESPACE);
        expect(["maction", "annotation", "annotation-xml", "merror", "script", "mglyph"]).not.toContain(element.local);
        for (const attribute of element.attributes) {
          expect([element.local, attribute.name, attribute.namespace, mathmlValueAllowed(attribute.local, attribute.value)]).toEqual([element.local, attribute.name, "", true]);
          expect(MATHML_ATTRIBUTES[attribute.local]).toBeDefined();
        }
      }
    }, 60000);

    test(`${name}: no href, no maction, no script, no data- attribute, no identity and no event`, async () => {
      const { mathml } = await write(source);
      expect(mathml).not.toMatch(/href/i);
      expect(mathml).not.toMatch(/maction/i);
      expect(mathml).not.toMatch(/<script|javascript:/i);
      expect(mathml).not.toMatch(/data-/i);
      expect(mathml).not.toMatch(/\s(?:id|class|style|on[a-z]+)=/i);
      // The text is ASCII, with no private-use character as a reference.
      expect(mathml).toMatch(/^[\x0a\x20-\x7e]*$/);
      expect(mathml).not.toMatch(/&#x(?:E[0-9A-F]{3}|F[0-8][0-9A-F]{2});/i);
    }, 60000);
  }

  test("each output of the corpus passes the checker of the mathml input", async () => {
    for (const [name, source] of all) {
      if (name === "tag" || name === "reference") continue;
      const { mathml } = await write(source);
      // A corpus source with a tag gives mlabeledtr, which the input does not read.
      if (mathml.includes("<mlabeledtr>")) {
        expect([name, TAGGED.includes(name)]).toEqual([name, true]);
        continue;
      }
      expect([name, readMathml(mathml, 8000).elements > 1]).toEqual([name, true]);
    }
  }, 60000);

  test("a tag gives mlabeledtr, which the mathml input does not read", async () => {
    const { mathml } = await write(HARD.tag!);
    expect(mathml).toContain("<mlabeledtr>");
    expect(() => readMathml(mathml, 8000)).toThrow("the element mlabeledtr is not permitted");
  });

  test("the measure: the tree of MathJax holds href, class, id and data- for a reference, and the output drops them", async () => {
    const { mathml } = await write(HARD.reference!);
    expect(mathml).toContain("<mrow>");
    expect(mathml).toContain("<mtd>");
    expect(mathml).not.toContain("MathJax_ref");
    expect(mathml).not.toContain("mjx-eqn");
  });

  test("a kept attribute keeps its value, and the internal variant names become standard names", async () => {
    const { mathml } = await write(HARD.variants!);
    expect(mathml).toContain('<mi mathvariant="script">A</mi>');
    expect(mathml).toContain('<mi mathvariant="double-struck">R</mi>');
    expect(mathml).toContain('<mi mathvariant="italic">ab</mi>');
    expect((await write(HARD.colour!)).mathml).toContain('mathcolor="red"');
  });

  test("a character outside ASCII is a numeric reference", async () => {
    expect((await write(String.raw`\alpha \leq \infty`)).mathml).toContain("<mi>&#x3B1;</mi>");
  });

  test("each mhchem arrow becomes the standard arrow that the SVG draws", async () => {
    const { mathml } = await write(String.raw`\ce{A -> B} \ce{A <=> B} \ce{A <- B} \ce{A <-> B} \ce{A <--> B} \ce{A <=>> B} \ce{A <<=> B}`);
    for (const real of ["27F6", "21CC", "27F5", "27F7", "21C6", "21CB"]) expect(mathml).toContain(`&#x${real};</mo>`);
    for (const [pua] of MHCHEM_ALIASES) expect(mathml).not.toContain(`&#x${pua.toString(16).toUpperCase()};`);
  });

  test("a private-use character with no standard arrow rejects with E_UNSUPPORTED", async () => {
    const err = await rejectionOf(reject(String.raw`\ce{A\bond{~-}B}`));
    expect(err.code).toBe("E_UNSUPPORTED");
    expect(err.message).toBe("the MathML output cannot hold the private-use character U+E411; the character has no meaning for another reader");
    expect((await rejectionOf(reject("\\text{\uE000}"))).message).toContain("U+E000");
    expect((await rejectionOf(reject("\\text{\uF8FF}"))).message).toContain("U+F8FF");
    expect((await rejectionOf(reject("\\text{\uE429\uE000}"))).message).toContain("U+E000");
    expect((await write("\\text{\uD7FF\uF900}")).mathml).toContain("&#xD7FF;&#xF900;");
  });

  test("a character that XML forbids becomes U+FFFD, with the warning of the rule", async () => {
    const out = await write("\\text{a\u0001b}");
    expect(out.mathml).toContain("a&#xFFFD;b");
    expect(out.warnings).toEqual([FORBIDDEN_CHAR_WARNING]);
    expect(readXml(out.mathml).root.local).toBe("math");
  });

  test("a character outside the Basic Multilingual Plane is one reference", async () => {
    const out = await write("\\text{\u{1D538}}");
    expect(out.mathml).toContain("&#x1D538;");
    expect(out.warnings).toEqual([]);
  });

  test("markup characters of the source are escaped", async () => {
    const out = await write(String.raw`a < b \text{<script>&"'</script>}`);
    expect(out.mathml).toContain("<mo>&lt;</mo>");
    expect(out.mathml).toContain("&lt;script&gt;&amp;&quot;'&lt;/script&gt;");
    expect(readXml(out.mathml).root.local).toBe("math");
  });
});

describe("the rejections of the math input apply", () => {
  test("a TeX error rejects with E_INPUT, and no merror element comes out", async () => {
    const err = await rejectionOf(reject(String.raw`\frac{a}{`));
    expect([err.code, err.message]).toEqual(["E_INPUT", "TeX input error: Missing close brace"]);
    expect((await rejectionOf(reject(String.raw`\cancel{x}`))).code).toBe("E_INPUT");
  });

  test("a package that the build does not hold rejects with E_UNSUPPORTED", async () => {
    expect((await rejectionOf(reject(String.raw`\require{html} x`))).code).toBe("E_UNSUPPORTED");
  });

  test("the nesting limit and the chemistry limit reject with E_LIMIT", async () => {
    expect((await rejectionOf(reject("{".repeat(300) + "}".repeat(300)))).code).toBe("E_LIMIT");
    expect((await rejectionOf(mathToMathml(`\\ce{${"A+".repeat(30)}}`, { display: true, maxChemChars: 20 }))).code).toBe("E_LIMIT");
  });
});

describe("the backend of the pair math to mathml", () => {
  const job = (source: string, options: Record<string, unknown> = {}, settings = {}): WorkerJob["request"] => ({
    type: "math",
    format: "mathml",
    source,
    options,
    settings: testSettings(settings),
  });

  test("the backend gives the MathML as UTF-8 bytes", async () => {
    const out = await renderMathml(job("x^2"));
    expect(new TextDecoder().decode(out.bytes)).toBe((await write("x^2")).mathml);
    expect(out.warnings).toEqual([]);
  });

  test("the backend takes no option", async () => {
    const err = await rejectionOf(renderMathml(job("x", { scale: 2 })));
    expect([err.code, err.message]).toEqual(["E_INPUT", "math to mathml takes no options; got scale"]);
  });

  test("the length limit applies before MathJax loads", async () => {
    const err = await rejectionOf(renderMathml(job("x".repeat(11), {}, { maxMathChars: 10 })));
    expect([err.code, err.message]).toEqual(["E_LIMIT", "the math source holds 11 characters; the limit is 10 (maxMathChars)"]);
  });

  test("the public call rejects an option with E_INPUT and a TeX error with E_INPUT", async () => {
    expect((await rejectionOf(renderIsolated({ type: "math", source: "x", format: "mathml", options: { scale: 2 } }, NONE))).code).toBe("E_INPUT");
    expect((await rejectionOf(renderIsolated({ type: "math", source: "\\frac{", format: "mathml" }, NONE))).code).toBe("E_INPUT");
  });

  test("the format mathml exists for the input type math only", async () => {
    const err = await rejectionOf(renderIsolated({ type: "dot", source: "digraph{a}", format: "mathml" }, NONE));
    expect(err.code).toBe("E_UNSUPPORTED");
  });
});
