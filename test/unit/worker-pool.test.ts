import { describe, expect, test } from "bun:test";
import { render, renderAll } from "../../src/index.ts";
import { mathToMathml, mathToSvg } from "../../src/math/index.ts";
import { canPoolBackend } from "../../src/worker/pool.ts";
import { rejectionOf } from "../support/rejections.ts";

const NONE = { allowNetwork: "none" as const };
const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

describe("warm worker pool safety and isolation", () => {
  test("canPoolBackend accepts built-in stateless backends and refuses browser, tex, model, and external modules", () => {
    const builtIn = new URL("../../src/math/backend-svg.ts", import.meta.url).href;
    expect(canPoolBackend("math/mathjax", builtIn)).toBe(true);
    expect(canPoolBackend("math/mathjax+raster/resvg", builtIn)).toBe(true);
    expect(canPoolBackend("graph/viz", builtIn)).toBe(true);
    expect(canPoolBackend("chem/openchemlib", builtIn)).toBe(true);
    expect(canPoolBackend("markdown/document", builtIn)).toBe(true);
    expect(canPoolBackend("markdown/mdz", builtIn)).toBe(true);
    expect(canPoolBackend("html/md", builtIn)).toBe(true);
    expect(canPoolBackend("html/md", builtIn, { browser: false })).toBe(true);
    expect(canPoolBackend("html/md", builtIn, { browser: true })).toBe(false);
    expect(canPoolBackend("markdown/mdz+browser/chromium", builtIn)).toBe(false);
    expect(canPoolBackend("mesh/obj+glb", builtIn)).toBe(true);
    expect(canPoolBackend("outline/yaml", builtIn)).toBe(true);
    expect(canPoolBackend("fits/png", builtIn)).toBe(true);
    expect(canPoolBackend("outline/yaml+browser/chromium", builtIn)).toBe(false);
    expect(canPoolBackend("netcdf/pdf", builtIn)).toBe(false);
    expect(canPoolBackend("browser/chromium", builtIn)).toBe(false);
    expect(canPoolBackend("tex/etex", builtIn)).toBe(false);
    expect(canPoolBackend("model/source", builtIn)).toBe(false);
    expect(canPoolBackend("math/mathjax", "file:///tmp/external-stub.js")).toBe(false);
  });

  test("TeX labels, tags, user colors, and declared operators never leak across reused documents", async () => {
    const first = await render({ type: "math", format: "svg", source: "\\begin{equation}\\label{eq:pool}\\tag{1} x = 1\\end{equation}" }, NONE);
    expect(new TextDecoder().decode(first.bytes)).toContain("<svg");
    const second = await render({ type: "math", format: "svg", source: "\\begin{equation}\\label{eq:pool}\\tag{1} x = 1\\end{equation}" }, NONE);
    expect(second.bytes).toEqual(first.bytes);

    // User-defined colors must not leak into subsequent mathToSvg calls.
    const withColor = await mathToSvg("\\definecolor{leakred}{rgb}{1,0,0}\\color{leakred}{x}", { display: true });
    expect(withColor).toContain("#ff0000");
    const afterColor = await mathToSvg("\\color{leakred}{x}", { display: true });
    expect(afterColor).not.toContain("#ff0000");

    // User-defined operators via \DeclareMathOperator must not leak into subsequent calls.
    const withOp = await mathToSvg("\\DeclareMathOperator{\\myop}{MyOp}\\myop(x)", { display: true });
    expect(withOp).toContain("<svg");
    const afterOp = await rejectionOf(mathToSvg("\\myop(x)", { display: true }));
    expect(afterOp.code).toBe("E_INPUT");

    // Errors in reused TeX documents must not poison subsequent mathToSvg or mathToMathml calls.
    const bad = await rejectionOf(mathToSvg("\\unknowncommandxyz", { display: true }));
    expect(bad.code).toBe("E_INPUT");
    const okSvg = await mathToSvg("x + 1", { display: true });
    expect(okSvg).toContain("<svg");
    const badMml = await rejectionOf(mathToMathml("\\unknowncommandxyz", { display: true }));
    expect(badMml.code).toBe("E_INPUT");
    const okMml = await mathToMathml("x + 1", { display: true });
    expect(okMml.mathml).toContain("<math");
  });

  test("on-demand dynamic font loading works across repeated math and mathml renders", async () => {
    const plain = await render({ type: "math", format: "svg", source: "x^2 + y^2 = z^2" }, NONE);
    expect(new TextDecoder().decode(plain.bytes)).toContain("<path");

    const dynamic = await render({ type: "math", format: "svg", source: "\\mathbb{R}^n \\subset \\mathcal{L} + \\text{héllo}" }, NONE);
    const dynamicSvg = new TextDecoder().decode(dynamic.bytes);
    expect(dynamicSvg).toContain("<path");
    expect(dynamicSvg).not.toContain("<text");

    const mml = await render(
      {
        type: "mathml",
        format: "svg",
        source: '<math xmlns="http://www.w3.org/1998/Math/MathML"><mrow><mi mathvariant="double-struck">R</mi><mo>+</mo><mtext>héllo</mtext></mrow></math>',
      },
      NONE,
    );
    const mmlSvg = new TextDecoder().decode(mml.bytes);
    expect(mmlSvg).toContain("<path");
    expect(mmlSvg).not.toContain("<text");

    const missing = await rejectionOf(render({ type: "math", format: "svg", source: "\\text{中}" }, NONE));
    expect(missing.code).toBe("E_UNSUPPORTED");

    const afterError = await render({ type: "math", format: "png", source: "\\frac{a}{b}" }, NONE);
    expect(Array.from(afterError.bytes.subarray(0, 8))).toEqual(PNG_SIG);
  });

  test("errors in pooled workers discard the worker and leave subsequent renders clean", async () => {
    const badDot = await rejectionOf(render({ type: "dot", format: "svg", source: "digraph { -> }" }, NONE));
    expect(badDot.code).toBe("E_INPUT");
    const goodDot = await render({ type: "dot", format: "svg", source: "digraph { a -> b }" }, NONE);
    expect(new TextDecoder().decode(goodDot.bytes)).toContain("<svg");

    const badSmiles = await rejectionOf(render({ type: "smiles", format: "svg", source: "not a smiles ((" }, NONE));
    expect(badSmiles.code).toBe("E_INPUT");
    const goodSmiles = await render({ type: "smiles", format: "png", source: "CCO" }, NONE);
    expect(Array.from(goodSmiles.bytes.subarray(0, 8))).toEqual(PNG_SIG);
  });

  test("parallel renderAll works across pooled stages and mixed svg/png outputs", async () => {
    const results = await renderAll(
      [
        { type: "math", format: "svg", source: "\\int_0^1 x\\,dx" },
        { type: "math", format: "png", source: "\\sum_{n=1}^\\infty \\frac{1}{n^2}" },
        { type: "mathml", format: "png", source: '<math xmlns="http://www.w3.org/1998/Math/MathML"><mfrac><mi>a</mi><mi>b</mi></mfrac></math>' },
        { type: "dot", format: "png", source: "digraph { a -> b -> c }" },
        { type: "smiles", format: "svg", source: "c1ccccc1" },
      ],
      NONE,
    );
    expect(results.every((r) => r.ok)).toBe(true);
  });
});
