import { describe, expect, test } from "bun:test";
import { PAIRS } from "../../src/pairs.ts";
import type { RenderRequest } from "../../src/types.ts";
import { rejectionOf } from "../support/rejections.ts";
import { renderIsolated } from "../support/test-registry.ts";

// The options contract through the public call: a name that the pair does not take, and a value that the option does
// not allow, reject with E_INPUT before any stage runs. The source is empty on purpose: the check comes first.

const CONFIG = { allowNetwork: "none" } as const;

function request(type: string, format: string, options: Record<string, unknown>): RenderRequest {
  return { type, format, source: "", options } as RenderRequest;
}

async function inputError(type: string, format: string, options: Record<string, unknown>): Promise<string> {
  const err = await rejectionOf(renderIsolated(request(type, format, options), CONFIG));
  expect(err.code).toBe("E_INPUT");
  return err.message;
}

describe("a name that the pair does not take", () => {
  for (const pair of PAIRS) {
    test(`${pair.type} to ${pair.format} rejects an unknown option and names it`, async () => {
      expect(await inputError(pair.type, pair.format, { zzUnknown: 1 })).toContain(`${pair.type} to ${pair.format} takes no option zzUnknown`);
    });
  }

  test("an unknown name rejects also when its value is undefined", async () => {
    expect(await inputError("dot", "png", { zzUnknown: undefined })).toContain("takes no option zzUnknown");
  });

  test("a name of Object.prototype is not an option", async () => {
    expect(await inputError("dot", "png", { toString: 1 })).toContain("takes no option toString");
    expect(await inputError("sysml", "svg", { constructor: 1 })).toContain("takes no option constructor");
  });

  test("the message lists what the pair takes", async () => {
    expect(await inputError("cad", "md", { z: 1 })).toBe("cad to md takes no option z; the options are overhang, minWall, minGap");
    expect(await inputError("dot", "svg", { scale: 2 })).toBe("dot to svg takes no option scale");
  });

  test("the tikz stage no longer ignores an unknown name", async () => {
    expect(await inputError("tikz", "svg", { scale: 2 })).toContain("tikz to svg takes no option scale");
    expect(await inputError("tikz", "png", { zzUnknown: true })).toContain("takes no option zzUnknown");
  });

  test("a binary pair that has no option names the key, and brep takes no linearUnit", async () => {
    expect(await inputError("brep", "glb", { linearUnit: "meter" })).toContain("brep to glb takes no option linearUnit");
    expect(await inputError("cad", "dxf", { linearUnit: "meter" })).toContain("cad to dxf takes no option linearUnit");
    expect(await inputError("step", "dxf", { linearUnit: "meter" })).toContain("step to dxf takes no option linearUnit");
  });

  test("the png of a model takes the three size options and no selector", async () => {
    expect(await inputError("cad", "png", { selector: "#a" })).toContain("cad to png takes no option selector");
  });
});

describe("a value that the option does not allow", () => {
  const CASES: ReadonlyArray<readonly [string, string, string, Record<string, unknown>, string]> = [
    ["a text for a number", "dot", "png", { scale: "2" }, "option scale must be a finite number greater than 0"],
    ["zero", "dot", "png", { scale: 0 }, "option scale must be a finite number greater than 0"],
    ["a negative number", "math", "png", { scale: -1 }, "option scale must be a finite number greater than 0"],
    ["not a number", "plot", "png", { scale: Number.NaN }, "option scale must be a finite number greater than 0"],
    ["infinity", "dot", "png", { scale: Number.POSITIVE_INFINITY }, "option scale must be a finite number greater than 0"],
    ["a scale over 8", "mermaid", "png", { scale: 8.5 }, "option scale must be a finite number greater than 0 and not more than 8"],
    ["a scale over 8", "sysml", "png", { scale: 9 }, "option scale must be a finite number greater than 0 and not more than 8"],
    ["a scale over 8", "tikz", "png", { scale: 100 }, "option scale must be a finite number greater than 0 and not more than 8"],
    ["a scale over 8", "html", "png", { scale: 9 }, "option scale must be a finite number greater than 0 and not more than 8"],
    ["a number for lenient", "mermaid", "svg", { lenient: 1 }, "option lenient must be true or false"],
    ["a text for lenient", "plot", "html", { lenient: "true" }, "option lenient must be true or false"],
    ["a text for browser", "html", "md", { browser: "yes" }, "option browser must be true or false"],
    ["a number for downloadImages", "html", "md", { downloadImages: 1 }, "option downloadImages must be true or false"],
    ["a view that does not exist", "sysml", "svg", { view: "ibd2" }, "option view must be bdd, ibd or requirements"],
    ["a root that is not a text", "sysml", "pdf", { root: 5 }, "option root must be a string of at least 1 character"],
    ["an empty root", "sysml", "svg", { root: "" }, "option root must be a string of at least 1 character"],
    ["a unit that does not exist", "step", "glb", { linearUnit: "yard" }, "option linearUnit must be millimeter, centimeter, meter, inch or foot"],
    ["a unit that is not a text", "iges", "html", { linearUnit: 1 }, "option linearUnit must be millimeter, centimeter, meter, inch or foot"],
    ["a z that is a text", "cad", "dxf", { z: "1" }, "option z must be a finite number"],
    ["a z that is infinite", "step", "dxf", { z: Number.POSITIVE_INFINITY }, "option z must be a finite number"],
    ["an empty title", "cad", "pdf", { title: "" }, "option title must be a string of 1 to 80 characters"],
    ["a title of 81 characters", "cad", "pdf", { title: "x".repeat(81) }, "option title must be a string of 1 to 80 characters"],
    ["an overhang of 90", "cad", "md", { overhang: 90 }, "option overhang must be a finite number greater than 0 and less than 90"],
    ["an overhang of 0", "cad", "md", { overhang: 0 }, "option overhang must be a finite number greater than 0 and less than 90"],
    ["a minWall of 0", "cad", "md", { minWall: 0 }, "option minWall must be a finite number greater than 0"],
    ["a minGap that is a text", "cad", "md", { minGap: "1" }, "option minGap must be a finite number greater than 0"],
    ["a margin below 0", "tikz", "svg", { margin: -1 }, "option margin must be a finite number of at least 0"],
    ["a margin that is a text", "tikz", "pdf", { margin: "1" }, "option margin must be a finite number of at least 0"],
    ["a width of 0", "html", "png", { width: 0 }, "option width must be a whole number from 1 to 16384"],
    ["a width over 16384", "cad", "png", { width: 16385 }, "option width must be a whole number from 1 to 16384"],
    ["a height that is not whole", "step", "png", { height: 1.5 }, "option height must be a whole number from 1 to 16384"],
    ["an empty selector", "html", "png", { selector: "" }, "option selector must be a string of 1 to 512 characters"],
    ["a selector of 513 characters", "html", "png", { selector: "a".repeat(513) }, "option selector must be a string of 1 to 512 characters"],
  ];

  for (const [name, type, format, options, message] of CASES) {
    test(`${type} to ${format} rejects ${name}`, async () => {
      expect(await inputError(type, format, options)).toBe(message);
    });
  }
});

describe("a value that the option allows", () => {
  const CLASS_DIAGRAM = "classDiagram\n  class A";

  test("a native Mermaid class diagram renders with lenient true", async () => {
    const on = await renderIsolated({ type: "mermaid", format: "svg", source: CLASS_DIAGRAM, options: { lenient: true } }, CONFIG);
    expect(new TextDecoder().decode(on.bytes)).toContain("<svg");
  });

  test("a native Mermaid class diagram renders with lenient undefined", async () => {
    const absent = await renderIsolated({ type: "mermaid", format: "svg", source: CLASS_DIAGRAM, options: { lenient: undefined } }, CONFIG);
    expect(new TextDecoder().decode(absent.bytes)).toContain("<svg");
  });

  test("a SysML source renders with the view bdd", async () => {
    const out = await renderIsolated({ type: "sysml", format: "svg", source: "part def A;", options: { view: "bdd", lenient: false } }, CONFIG);
    expect(new TextDecoder().decode(out.bytes)).toContain("<svg");
  });

  test("a DOT graph renders to svg with an empty bag and with no bag", async () => {
    for (const options of [{}, undefined]) {
      const out = await renderIsolated({ type: "dot", format: "svg", source: "digraph { a -> b }", options }, CONFIG);
      expect(new TextDecoder().decode(out.bytes)).toContain("<svg");
    }
  });
});

describe("render never throws synchronously", () => {
  test("an options object with a getter that throws gives a rejected promise", async () => {
    const options = {
      get scale(): number {
        throw new Error("boom");
      },
    };
    let pending: Promise<unknown> | undefined;
    expect(() => {
      pending = renderIsolated({ type: "dot", format: "png", source: "digraph {}", options } as unknown as RenderRequest, CONFIG);
    }).not.toThrow();
    const err = await rejectionOf(pending as Promise<unknown>);
    expect(err.code).toBe("E_INPUT");
  });

  test("an options value that is not an object gives a rejected promise with E_INPUT", async () => {
    for (const options of [null, 5, "scale", [1]]) {
      let pending: Promise<unknown> | undefined;
      expect(() => {
        pending = renderIsolated({ type: "dot", format: "png", source: "digraph {}", options } as unknown as RenderRequest, CONFIG);
      }).not.toThrow();
      expect((await rejectionOf(pending as Promise<unknown>)).code).toBe("E_INPUT");
    }
  });
});

describe("the order of the checks of render", () => {
  const SMALL = { allowNetwork: "none", maxSourceBytes: 100 } as const;
  const BIG = "x".repeat(200);

  test("a bad option comes before the size of the source", async () => {
    const err = await rejectionOf(renderIsolated({ type: "dot", format: "png", source: BIG, options: { scale: 0 } }, SMALL));
    expect(err.code).toBe("E_INPUT");
    expect(err.message).toBe("option scale must be a finite number greater than 0");
  });

  test("a good option leaves the size of the source to reject with E_LIMIT", async () => {
    const err = await rejectionOf(renderIsolated({ type: "dot", format: "png", source: BIG, options: { scale: 2 } }, SMALL));
    expect(err.code).toBe("E_LIMIT");
  });

  test("a bad option comes before the browser stage, and a good option leaves it to reject with E_STAGE_MISSING", async () => {
    const bad = await rejectionOf(renderIsolated({ type: "html", format: "png", source: "<p>x</p>", options: { width: 0 } }, CONFIG));
    expect(bad.code).toBe("E_INPUT");
    const good = await rejectionOf(renderIsolated({ type: "html", format: "png", source: "<p>x</p>", options: { width: 10 } }, CONFIG));
    expect(good.code).toBe("E_STAGE_MISSING");
  });

  test("a bad option comes before the kind of the source, and a good option leaves it to reject", async () => {
    const bad = await rejectionOf(renderIsolated({ type: "step", format: "glb", source: "text", options: { linearUnit: "yard" } }, CONFIG));
    expect(bad.message).toBe("option linearUnit must be millimeter, centimeter, meter, inch or foot");
    const good = await rejectionOf(renderIsolated({ type: "step", format: "glb", source: "text", options: { linearUnit: "inch" } }, CONFIG));
    expect(good.message).toBe("step takes bytes, not text");
  });

  test("a source that is not text and not bytes rejects with E_INPUT, for each kind of input type", async () => {
    const wrong: unknown[] = [null, undefined, 5, {}, [1, 2], new ArrayBuffer(4), { byteLength: 4 }];
    for (const source of wrong) {
      for (const type of ["step", "iges", "brep"] as const) {
        const err = await rejectionOf(renderIsolated({ type, format: "glb", source } as unknown as RenderRequest, CONFIG));
        expect(err.code).toBe("E_INPUT");
        expect(err.message).toBe(`${type} takes bytes, not ${source === null ? "null" : typeof source === "object" ? "an object" : typeof source}`);
      }
      const text = await rejectionOf(renderIsolated({ type: "dot", format: "svg", source } as unknown as RenderRequest, CONFIG));
      expect(text.code).toBe("E_INPUT");
    }
  });

  test("the configuration, the type and the pair come before the options", async () => {
    const config = await rejectionOf(renderIsolated({ type: "dot", format: "svg", source: "", options: { zz: 1 } }, { timeoutMs: 0 }));
    expect(config.code).toBe("E_CONFIG");
    const configFirst = await rejectionOf(renderIsolated({ type: "nope", format: "svg", source: "" } as unknown as RenderRequest, { timeoutMs: 0 }));
    expect(configFirst.code).toBe("E_CONFIG");
    const shape = await rejectionOf(renderIsolated(null as unknown as RenderRequest, { timeoutMs: 0 }));
    expect(shape.code).toBe("E_INPUT");
    expect(shape.message).toBe("the request must be an object with type, format and source");
    const type = await rejectionOf(renderIsolated({ type: "nope", format: "svg", source: "", options: { zz: 1 } } as unknown as RenderRequest, CONFIG));
    expect(type.message).toBe("unknown input type: nope");
    const pair = await rejectionOf(renderIsolated({ type: "dot", format: "glb", source: "", options: { zz: 1 } }, CONFIG));
    expect(pair.code).toBe("E_UNSUPPORTED");
  }, 30000);
});
