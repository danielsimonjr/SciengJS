import { RenderError } from "../errors.ts";

/**
 * True when MathJax drew the formula at the full width of its container. MathJax does that for a formula with a tag:
 * the outer `svg` element then has the width `100%` and no `viewBox`, so it has no size of its own.
 */
export function isFullWidth(container: string): boolean {
  return /<svg[^>]*\swidth="100%"/.test(container);
}

/** Throws the rejection of a tag layout that this module does not know. The message names `\tag`. */
function refuse(detail: string): never {
  throw new RenderError("E_UNSUPPORTED", `the math stage cannot draw this formula with \\tag: ${detail}`);
}

/** Rounds a coordinate to 3 decimals. */
function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

/** Reads the value of one attribute from the attribute text of a tag. */
function attribute(attrs: string, name: string): string | undefined {
  return new RegExp(`\\s${name}="([^"]*)"`).exec(attrs)?.[1];
}

/** Matches the transform that MathJax puts on the top group of a full-width formula. It captures the vertical shift. */
const TOP_TRANSFORM = /^scale\(0\.0181,-0\.0181\) translate\(0, (-?[\d.]+)\)$/;
/** Matches the transform that undoes the transform of the top group. It captures the vertical shift. */
const UNDO_TRANSFORM = /^translate\(0 (-?[\d.]+)\) matrix\(1 0 0 -1 0 0\) scale\(55\.25\)$/;
/** Matches a pair of shifts that cancel when the two captured numbers are equal. */
const CANCEL_TRANSFORM = /^translate\((-?[\d.]+),0\) translate\(-([\d.]+),0\)$/;
/** Matches each tag of the serialized MathJax output. The serializer escapes `<` and `>` in the attribute values. */
const TAG = /<(\/?)([A-Za-z][\w:-]*)([^<>]*?)(\/?)>/g;

/**
 * One open element of the scan. `inner` is true for an `svg` element inside the outer one. `undo` is true for the group
 * that undoes the transform of the top group.
 */
interface Open {
  name: string;
  inner: boolean;
  undo: boolean;
}

/**
 * Gives a definite size to a MathJax container that holds a full-width formula, and returns the `svg` element.
 * MathJax states the smallest width at which the formula and its tags do not touch (`min-width`). The result has that
 * width: the formula is at the center and each tag is at the right edge, as MathJax draws them in a container of
 * that width. Each inner `svg` element becomes a group with a horizontal shift, so the result holds one `svg`
 * element and a `viewBox` in the units of the glyphs. A layout that this function does not know rejects with
 * E_UNSUPPORTED.
 */
export function fixedWidthSvg(container: string): string {
  const start = container.indexOf("<svg");
  const end = container.lastIndexOf("</svg>");
  const open = /^<svg([^>]*)>/.exec(container.slice(start));
  if (start === -1 || end === -1 || open === null) refuse("MathJax gave no svg element");
  const attrs = open[1]!;
  const minWidth = /min-width: ([\d.]+ex);/.exec(attribute(attrs, "style") ?? "")?.[1];
  const box = /^0 (-?[\d.]+) ([\d.]+) ([\d.]+)$/.exec(attribute(attrs, "data-mjx-viewBox") ?? "");
  if (minWidth === undefined || box === null) refuse("MathJax gave no smallest width");
  const top = box[1]!;
  const width = Number(box[2]);
  const height = box[3]!;
  const head = open[0]
    .replace(` min-width: ${minWidth};`, "")
    .replace(' width="100%"', ` width="${minWidth}"`)
    .replace(" data-mjx-viewBox=", " viewBox=");

  const body = container.slice(start + open[0].length, end);
  const stack: Open[] = [];
  let out = "";
  let last = 0;
  let innerCount = 0;
  for (const match of body.matchAll(TAG)) {
    const [whole, closing, name, tagAttrs, selfClosing] = match as unknown as [string, string, string, string, string];
    const inside = stack.some((entry) => entry.inner);
    const undone = stack.some((entry) => entry.undo);
    let replacement = whole;
    if (closing === "/") {
      const entry = stack.pop();
      if (entry === undefined || entry.name !== name) refuse("the svg of MathJax is not balanced");
      if (entry.inner) replacement = "</g>";
    } else if (name === "svg") {
      if (inside) refuse("a table of full width is in a table of full width");
      if (!undone || selfClosing === "/") refuse("an svg element is at a position that is not known");
      const view = /^(-?[\d.]+) (-?[\d.]+) 1 ([\d.]+)$/.exec(attribute(tagAttrs, "viewBox") ?? "");
      const align = /^x(Min|Mid|Max)YMid$/.exec(attribute(tagAttrs, "preserveAspectRatio") ?? "")?.[1];
      if (view === null || align === undefined || view[2] !== top || view[3] !== height) {
        refuse("an svg element has a box that is not known");
      }
      const x = Number(view[1]);
      const shift = align === "Min" ? -x : align === "Mid" ? width / 2 - x - 0.5 : width - x - 1;
      replacement = `<g transform="translate(${round3(shift)},0)">`;
      stack.push({ name, inner: true, undo: false });
      innerCount += 1;
    } else if (inside) {
      // The contents of an inner svg stay. The empty text element only marks the position of a tag for a link.
      if (name === "text" && tagAttrs === ' data-id-align="true"' && selfClosing === "/") replacement = "";
      else if (selfClosing !== "/") stack.push({ name, inner: false, undo: false });
    } else {
      // Outside the inner svg elements, only groups are known, and their transforms must cancel.
      if (name !== "g") refuse(`the element ${name} is outside the table`);
      const transform = attribute(tagAttrs, "transform");
      let undo = false;
      if (transform !== undefined) {
        const cancel = CANCEL_TRANSFORM.exec(transform);
        const known =
          stack.length === 0
            ? TOP_TRANSFORM.exec(transform)?.[1] === top
            : (cancel !== null && cancel[1] === cancel[2]) || (!undone && UNDO_TRANSFORM.exec(transform)?.[1] === String(-Number(top)));
        if (!known) refuse("a group has a transform that is not known");
        undo = stack.length > 0 && cancel === null;
        replacement = whole.replace(` transform="${transform}"`, "");
      } else if (stack.length === 0) {
        refuse("the top group has no transform");
      }
      if (selfClosing !== "/") stack.push({ name, inner: false, undo });
    }
    out += body.slice(last, match.index) + replacement;
    last = match.index + whole.length;
  }
  if (stack.length !== 0 || innerCount === 0) refuse("the svg of MathJax holds no table");
  return head + out + body.slice(last) + "</svg>";
}
