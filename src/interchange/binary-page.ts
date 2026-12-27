import { limitError } from "../errors.ts";
import { escapeXml } from "../svg/safe.ts";
import { check, checkSize } from "./binary-check.ts";

/** Read the simple single-character and contiguous ranges emitted by the browser. */
function unicode(fonts: Map<string, string>) {
  const tables = new Map<string, Map<number, string>>();
  let count = 0;
  for (const [name, text] of fonts) {
    const table = new Map<number, string>();
    tables.set(name, table);
    for (const row of text.matchAll(/^<([a-f\d]{4})> (?:<([a-f\d]{4})> )?<([a-f\d]{4})>$/gim)) {
      const first = parseInt(row[1], 16), last = parseInt(row[2] ?? row[1], 16), value = parseInt(row[3], 16);
      for (let code = first; code <= last; code++) {
        if (++count > 65536) throw limitError("maxMemoryMb", "PDF preview exceeds the glyph budget");
        table.set(code, String.fromCharCode(value + code - first));
      }
    }
  }
  return tables;
}

const identity = [1, 0, 0, 1, 0, 0];

function product([a, b, c, d, e, f]: number[], [x, y, u, v, w, h]: number[]) {
  const matrix = [a * x + c * y, b * x + d * y, a * u + c * v, b * u + d * v, a * w + c * h + e, b * w + d * h + f];
  check(matrix.every(Number.isFinite));
  return matrix;
}

/** Project a small set of PDF drawing operators. Unknown tokens clear the operands and never enter markup. */
export function pageSvg(width: number, height: number, contents: string, fonts: Map<string, string>, budget: number): string | undefined {
  const tables = unicode(fonts);
  let state = { matrix: identity, fill: "black", stroke: "black", width: 1 };
  const stack: typeof state[] = [];
  const paths: string[] = [];
  let path = "", font = "", size = 12, textMatrix = identity, literal = "";
  const args: number[] = [];
  let painted = false;
  function paint(markup: string) {
    const group = '<g transform="matrix(' + state.matrix.join(" ") + ')">' + markup + "</g>";
    checkSize(group.length * 2, budget);
    budget -= group.length * 2;
    paths.push(group);
  }
  // The matched numbers are converted to finite numbers before interpolation. Never forward a PDF name or raw operator.
  const tokens = /%[^\n\r]*|\/F\d+|<[\da-fA-F]+>|\([^()]*\)|[-+.\d]+|[A-Za-z]+\*?|\S/g;
  let tokenCount = 0;
  for (const [op] of contents.matchAll(tokens)) {
    if (++tokenCount > 2_000_000 || path.length > 4_000_000 || op.length > 1_000_000) {
      throw limitError("maxMemoryMb", "PDF preview exceeds the drawing budget");
    }
    if (op.startsWith("%")) continue;
    if (op.startsWith("/F")) font = op.slice(1);
    if (op.startsWith("(") || (op.startsWith("<") && op.length > 2)) literal = op;
    const value = Number(op);
    if (Number.isFinite(value) && Math.abs(value) <= 1e9) {
      if (args.length < 6) args.push(value);
      continue;
    }
    const [x, y, w, h] = args;
    if (op === "q") {
      check(stack.length < 1024);
      stack.push({ ...state });
    } else if (op === "Q") state = stack.pop() ?? state;
    else if (op === "cm" && args.length === 6) state.matrix = product(state.matrix, args);
    else if (op === "w" && x >= 0) state.width = x;
    else if ((op === "rg" || op === "RG" || op === "g" || op === "G") && args.length === (op.length === 2 ? 3 : 1)) {
      const rgb = (args.length === 3 ? args : [x, x, x]).map(n => Math.round(255 * Math.min(1, Math.max(n, 0))));
      state[op.endsWith("g") ? "fill" : "stroke"] = "rgb(" + rgb.join(",") + ")";
    } else if (op === "re" && args.length === 4) path += "M" + x + " " + y + "h" + w + "v" + h + "h" + -w + "Z";
    else if ((op === "m" || op === "l" || op === "c") && args.length === (op === "c" ? 6 : 2)) path += op.toUpperCase() + args.join(" ");
    else if (op === "h") path += "Z";
    else if (op === "n") path = "";
    else if (path && /^(?:S|s|f|F|f\*|B|B\*)$/.test(op)) {
      const stroke = /[SsB]/.test(op);
      const fill = /[Ss]/.test(op) ? "none" : state.fill;
      paint('<path d="' + path + (op === "s" ? "Z" : "") + '" fill="' + fill + '" stroke="' + (stroke ? state.stroke : "none") +
        '" stroke-width="' + state.width + '" fill-rule="' + (op.endsWith("*") ? "evenodd" : "nonzero") + '"/>');
      if (stroke || fill !== "rgb(255,255,255)") painted = true;
      path = "";
    } else if (op === "BT") textMatrix = identity;
    else if (op === "Tf" && x > 0) size = x;
    else if (op === "Tm" && args.length === 6) textMatrix = args.slice();
    else if (op === "Td" && args.length === 2) textMatrix = product(textMatrix, [1, 0, 0, 1, x, y]);
    else if (op === "Tj" && literal) {
      const table = tables.get(font);
      const raw = literal.slice(1, -1);
      const label = literal.startsWith("(") ? raw : table ? raw.replace(/.{4}/g, code => table.get(parseInt(code, 16)) ?? "�") : "";
      if (label) {
        paint('<text font-family="sans-serif" transform="matrix(' + textMatrix.join(" ") + ') scale(1 -1)" font-size="' + size +
          '" fill="' + state.fill + '">' + escapeXml(label) + "</text>");
        painted = true;
      }
      literal = "";
    }
    args.length = 0;
  }
  if (!painted) return;
  return '<svg xmlns="http://www.w3.org/2000/svg" width="' + width + '" height="' + height + '" viewBox="0 0 ' + width + " " + height +
    '"><rect width="100%" height="100%" fill="white"/><g transform="translate(0 ' + height + ') scale(1 -1)">' + paths.join("") + "</g></svg>";
}
