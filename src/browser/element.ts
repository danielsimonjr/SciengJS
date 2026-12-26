import { RenderError } from "../errors.ts";
import { MAX_DEVICE_PIXELS, MAX_SIDE } from "./input.ts";

/**
 * The function that the client runs in the page to find the element of a selector. The selector is the argument of
 * the call, so it reaches the page as data and never as script text. The function holds no string literal.
 * It returns the count of matches and the box of the first match in page coordinates, or the reason that the
 * page gives for a selector that is not CSS. The page document is `this`.
 */
export const ELEMENT_FINDER =
  "function (selector) { " +
  "let found; " +
  "try { found = this.querySelectorAll(selector); } catch (err) { return { invalid: String(err && err.message ? err.message : err) }; } " +
  "if (found.length === 0) return { count: 0 }; " +
  "const box = found[0].getBoundingClientRect(); " +
  "return { count: found.length, x: box.x + window.scrollX, y: box.y + window.scrollY, width: box.width, height: box.height }; }";

/** The box of one element in page coordinates, in CSS pixels. The width and the height are whole numbers. */
export interface ElementClip {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The box to capture, and the warnings of the check. */
export interface ElementCheck {
  clip: ElementClip;
  warnings: string[];
}

/** The longest part of the page reason for a bad selector that a message keeps. */
const MAX_REASON_CHARS = 200;

function isNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/** Writes each control character, and U+2028 and U+2029, as a space, and cuts the text. */
function plainReason(text: string): string {
  const flat = text.replace(/[\x00-\x1f\x7f-\x9f]/g, " ").replace(/\p{Zl}|\p{Zp}/gu, " ");
  return flat.length > MAX_REASON_CHARS ? `${flat.slice(0, MAX_REASON_CHARS)}...` : flat;
}

/**
 * Checks the report that the page gives for a selector, and returns the box to capture. The selector appears in
 * each message as a JSON string, so a quote or a control character in it cannot break the message.
 *
 * - A selector that the page cannot parse, a selector with no match, a box with no size, and a box that starts
 *   left of or above the page reject with E_INPUT.
 * - A side over MAX_SIDE, or a count of device pixels (box area times the scale squared) over MAX_DEVICE_PIXELS,
 *   rejects with E_LIMIT. The check runs before the capture.
 * - More than one match takes the first and gives one warning.
 * - A report of another shape rejects with E_INTERNAL.
 */
export function checkElementReport(selector: string, report: unknown, scale: number): ElementCheck {
  const quoted = JSON.stringify(selector);
  if (typeof report !== "object" || report === null) {
    throw new RenderError("E_INTERNAL", "the page gave no report for the element");
  }
  const found = report as Record<string, unknown>;
  if (typeof found.invalid === "string") {
    throw new RenderError("E_INPUT", `the selector ${quoted} is not a valid CSS selector: ${plainReason(found.invalid)}`);
  }
  if (found.count === 0) {
    throw new RenderError("E_INPUT", `no element matches the selector ${quoted}`);
  }
  const { count, x, y, width, height } = found;
  if (!isNumber(count) || !Number.isInteger(count) || count < 1 || !isNumber(x) || !isNumber(y) || !isNumber(width) || !isNumber(height)) {
    throw new RenderError("E_INTERNAL", "the page gave a report for the element that has no box");
  }
  if (width <= 0 || height <= 0) {
    throw new RenderError("E_INPUT", `the element for the selector ${quoted} has no size`);
  }
  if (x < 0 || y < 0) {
    throw new RenderError("E_INPUT", `the element for the selector ${quoted} starts outside the page, at x ${x} and y ${y}`);
  }
  const clip: ElementClip = { x, y, width: Math.ceil(width), height: Math.ceil(height) };
  if (clip.width > MAX_SIDE || clip.height > MAX_SIDE) {
    throw new RenderError(
      "E_LIMIT",
      `the element for the selector ${quoted} is ${clip.width} by ${clip.height} CSS pixels; a side must not be more than ${MAX_SIDE}`,
      { limit: "unregistered" },
    );
  }
  if (clip.width * scale * (clip.height * scale) > MAX_DEVICE_PIXELS) {
    throw new RenderError(
      "E_LIMIT",
      `the png of the element for the selector ${quoted} must not have more than ${MAX_DEVICE_PIXELS} device pixels; the element is ${clip.width} by ${clip.height} CSS pixels at scale ${scale}`,
      { limit: "unregistered" },
    );
  }
  const warnings = count > 1 ? [`the selector ${quoted} matches ${count} elements; the png shows the first one`] : [];
  return { clip, warnings };
}
