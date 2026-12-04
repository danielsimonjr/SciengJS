import { describe, expect, test } from "bun:test";
import { render as renderPdf } from "../../src/browser/backend-pdf.ts";
import { render as renderPng } from "../../src/browser/backend-png.ts";
import { checkElementReport, ELEMENT_FINDER } from "../../src/browser/element.ts";
import { MAX_DEVICE_PIXELS, MAX_SELECTOR_CHARS, MAX_SIDE, parsePdfOptions, parsePngOptions } from "../../src/browser/input.ts";
import type { WorkerJob } from "../../src/worker/protocol.ts";
import { rejectionOf, rejection } from "../support/rejections.ts";
import { testSettings } from "../support/settings.ts";
import { renderIsolated } from "../support/test-registry.ts";

/** A path with no file. A render that reaches the browser launch rejects with E_STAGE_MISSING and names this path. */
const NO_BROWSER = "C:/scieng-test-no-browser/chrome.exe";

function job(options: Record<string, unknown>, format: "png" | "pdf" = "png"): WorkerJob["request"] {
  return { type: "html", format, source: "<p>x</p>", options, settings: testSettings({ browser: NO_BROWSER }) };
}

describe("the selector option of html to png", () => {
  test("is kept as text and never changes the other options", () => {
    expect(parsePngOptions({ selector: "#a" })).toEqual({ width: 800, height: 600, scale: 1, selector: "#a" });
    expect(parsePngOptions({ selector: ".card > p:first-child", width: 1000, scale: 2 })).toEqual({
      width: 1000,
      height: 600,
      scale: 2,
      selector: ".card > p:first-child",
    });
    expect(parsePngOptions({}).selector).toBeUndefined();
  });

  test("must be text of 1 to 512 characters", () => {
    for (const bad of [1, true, null, ["#a"], { a: 1 }, "", undefined]) {
      expect(() => parsePngOptions({ selector: bad })).toThrow(expect.objectContaining({ code: "E_INPUT" }));
    }
    expect(MAX_SELECTOR_CHARS).toBe(512);
    expect(parsePngOptions({ selector: "a".repeat(512) }).selector).toHaveLength(512);
    expect(() => parsePngOptions({ selector: "a".repeat(513) })).toThrow(expect.objectContaining({ code: "E_INPUT" }));
  });

  test("a bad selector option rejects with E_INPUT before the browser starts", async () => {
    const err = await rejectionOf(renderPng(job({ selector: 5 })));
    expect(err.code).toBe("E_INPUT");
    expect(err.message).toContain("selector");
    const long = await rejectionOf(renderPng(job({ selector: "a".repeat(513) })));
    expect(long.code).toBe("E_INPUT");
  });

  test("a good selector option reaches the browser launch, which names the missing path", async () => {
    const err = await rejectionOf(renderPng(job({ selector: "#a" })));
    expect(err.code).toBe("E_STAGE_MISSING");
    expect(err.message).toContain(NO_BROWSER);
  });

  test("a render with no browser path rejects with E_STAGE_MISSING", async () => {
    const err = await rejectionOf(renderIsolated({ type: "html", format: "png", source: "<p>x</p>", options: { selector: "p" } }));
    expect(err.code).toBe("E_STAGE_MISSING");
  });

  test("html to pdf takes no selector", async () => {
    expect(() => parsePdfOptions({ selector: "#a" })).toThrow(expect.objectContaining({ code: "E_INPUT" }));
    const err = await rejectionOf(renderPdf(job({ selector: "#a" }, "pdf")));
    expect(err.code).toBe("E_INPUT");
    expect(err.message).toContain("selector");
  });

  test("the script that finds the element holds no selector text and no string literal to splice into", () => {
    expect(ELEMENT_FINDER).toContain("function (selector)");
    expect(ELEMENT_FINDER).not.toMatch(/["'`]/);
  });
});

describe("the report of the page for one element", () => {
  const found = { count: 1, x: 30, y: 20, width: 120, height: 80 };

  test("gives the clip of the first element and no warning for one match", () => {
    expect(checkElementReport("#a", found, 1)).toEqual({ clip: { x: 30, y: 20, width: 120, height: 80 }, warnings: [] });
  });

  test("rounds the width and the height up to whole CSS pixels, as the diagram clip does", () => {
    const out = checkElementReport("#a", { ...found, x: 10.5, width: 20.2, height: 7.01 }, 1);
    expect(out.clip).toEqual({ x: 10.5, y: 20, width: 21, height: 8 });
  });

  test("more than one match takes the first and gives one warning that names the count and the selector", () => {
    const out = checkElementReport("li", { ...found, count: 3 }, 1);
    expect(out.clip.width).toBe(120);
    expect(out.warnings).toEqual(['the selector "li" matches 3 elements; the png shows the first one']);
  });

  test("no match rejects with E_INPUT and names the selector", () => {
    const err = rejection(() => checkElementReport('a"b', { count: 0 }, 1));
    expect(err.code).toBe("E_INPUT");
    expect(err.message).toContain('"a\\"b"');
  });

  test("a selector that the page cannot parse rejects with E_INPUT, names the selector and keeps the reason", () => {
    const err = rejection(() => checkElementReport("div[", { invalid: "'div[' is not a valid selector." }, 1));
    expect(err.code).toBe("E_INPUT");
    expect(err.message).toContain('"div["');
    expect(err.message).toContain("not a valid selector");
  });

  test("a box with no area rejects with E_INPUT", () => {
    for (const box of [{ width: 0 }, { height: 0 }, { width: 0, height: 0 }]) {
      const err = rejection(() => checkElementReport("#a", { ...found, ...box }, 1));
      expect(err.code).toBe("E_INPUT");
      expect(err.message).toContain("no size");
    }
  });

  test("a box that starts left of or above the page rejects with E_INPUT", () => {
    for (const box of [{ x: -1 }, { y: -0.5 }, { x: -9999, y: 0 }]) {
      const err = rejection(() => checkElementReport("#a", { ...found, ...box }, 1));
      expect(err.code).toBe("E_INPUT");
      expect(err.message).toContain("outside the page");
    }
    expect(checkElementReport("#a", { ...found, x: 0, y: 0 }, 1).clip.x).toBe(0);
  });

  test("a side over the limit rejects with E_LIMIT, and a side at the limit passes", () => {
    expect(checkElementReport("#a", { ...found, width: MAX_SIDE, height: 1 }, 1).clip.width).toBe(MAX_SIDE);
    for (const box of [{ width: MAX_SIDE + 1 }, { height: MAX_SIDE + 1 }]) {
      const err = rejection(() => checkElementReport("#a", { ...found, ...box }, 1));
      expect(err.code).toBe("E_LIMIT");
      expect(err.message).toContain(String(MAX_SIDE));
    }
  });

  test("the device pixels of the box times the scale are limited: one step over rejects, the limit passes", () => {
    const side = Math.sqrt(MAX_DEVICE_PIXELS);
    expect(side).toBe(8192);
    expect(checkElementReport("#a", { ...found, width: side, height: side }, 1).clip.height).toBe(side);
    expect(rejection(() => checkElementReport("#a", { ...found, width: side, height: side + 1 }, 1)).code).toBe("E_LIMIT");
    expect(checkElementReport("#a", { ...found, width: side / 2, height: side / 2 }, 2).clip.width).toBe(side / 2);
    const err = rejection(() => checkElementReport("#a", { ...found, width: side / 2 + 1, height: side / 2 }, 2));
    expect(err.code).toBe("E_LIMIT");
    expect(err.message).toContain(String(MAX_DEVICE_PIXELS));
  });

  test("a report that is not an object or has no numbers rejects with E_INTERNAL", () => {
    for (const bad of [undefined, null, "x", 3, { count: "1" }, { count: 1, x: "0", y: 0, width: 1, height: 1 }, { count: 1, x: 0, y: 0, width: Number.NaN, height: 1 }]) {
      expect(rejection(() => checkElementReport("#a", bad, 1)).code).toBe("E_INTERNAL");
    }
  });
});
