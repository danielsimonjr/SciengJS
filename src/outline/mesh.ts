import { RenderError } from "../errors.ts";
import { render as threeMf } from "../mesh/backend-3mf.ts";
import { render as dxf } from "../mesh/backend-dxf.ts";
import { render as glb } from "../mesh/backend-glb.ts";
import { render as pdf3d } from "../mesh/backend-pdf3d.ts";
import { render as prc } from "../mesh/backend-prc.ts";
import { render as stl } from "../mesh/backend-stl.ts";
import { render as u3d } from "../mesh/backend-u3d.ts";
import { render as usda } from "../mesh/backend-usda.ts";
import { render as usdz } from "../mesh/backend-usdz.ts";
import { cadDocument, cube, translate, union } from "../mesh/cad-builder.ts";
import type { Rgb } from "../mesh/cad-document.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import type { OutlineRow } from "./rows.ts";

type Request = WorkerJob["request"];
type Writer = (request: Request) => Promise<BackendOutput>;
const writers: Partial<Record<Request["format"], Writer>> = { "3mf": threeMf, dxf, glb, pdf3d, prc, stl, u3d, usda, usdz };

/** Match related kinds across the two outlines. */
function colour(kind: string): Rgb {
  switch (kind) {
    case "map": case "class": case "structure": return [0.15, 0.36, 0.67];
    case "sequence": case "inductive": case "coinductive": return [0.2, 0.65, 0.86];
    case "boolean": case "theorem": case "lemma": return [0.1, 0.64, 0.36];
    case "number": case "def": case "abbrev": return [0.91, 0.48, 0.1];
    case "string": case "instance": return [0.57, 0.27, 0.79];
    case "axiom": case "opaque": return [0.81, 0.21, 0.3];
    default: return [0.43, 0.49, 0.55];
  }
}

/**
 * A bar per row, in millimetres. Read from high Y to low Y, with 1 mm gaps.
 * Label and value lengths count UTF-16 units. Only the label enters the material name.
 */
function relief(rows: readonly OutlineRow[]) {
  const bars = rows.map(({ kind, label, depth, value }, index) => {
    // Keep the name on one line and valid in XML, even if the cut splits a surrogate pair.
    const text = label.slice(0, 128).replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029\ud800-\udfff\ufffe\uffff]/gu, " ");
    const name = `${index + 1} ${kind} ${text}`;
    const bar = cube([4 + Math.min(64, label.length), 3, 2 + Math.min(32, value.length)], { name, color: colour(kind) });
    return translate([3 * depth, 4 * (rows.length - 1 - index), 0], bar);
  });
  const model = bars.length === 1 ? bars[0]! : union(bars);
  return cadDocument({ ...model, name: "Outline" });
}

/** The CAD writers check their own options, geometry budgets and output limits. */
export async function renderOutlineMesh(request: Request, rows: readonly OutlineRow[]): Promise<BackendOutput> {
  const write = writers[request.format];
  if (!write) throw new RenderError("E_UNSUPPORTED", `no outline mesh writer for ${request.format}`);
  const output = await write({ ...request, type: "cad", source: JSON.stringify(relief(rows)) });
  const warning = "The bars show outline order, depth and capped text lengths. You cannot recover the source from this view.";
  return { ...output, warnings: [warning, ...(output.warnings ?? [])] };
}
