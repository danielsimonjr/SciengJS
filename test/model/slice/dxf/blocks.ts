import { coverDxf } from "./source.ts";
import { drawDxf } from "../../../../src/dxf/draw.ts";
import { colourOf, type PathShape } from "../../../../src/dxf/expand.ts";
import { ellipseCubics } from "../../../../src/dxf/geometry.ts";
import { BY_LAYER, readDxf, type DxfEntity } from "../../../../src/dxf/reader.ts";
import { limitError } from "../../../../src/errors.ts";
import { modelLimits } from "../../../../src/limits.ts";
import { expandUses, type Placement } from "../../../../src/model/expand.ts";
import { fields, invalid, unsupported } from "../../../../src/model/fields.ts";
import { IdScope } from "../../../../src/model/names.ts";
import type { Checked, Element, Model } from "../../../../src/model/reader.ts";
import type { Vocabulary } from "../../../../src/model/vocabulary.ts";
import { sanitizeSvg } from "../../../../src/svg/safe.ts";

const version = { version: "0.1", minVersion: "0.1" };
export const registry: Record<string, Vocabulary> = {
  dxf: {
    name: "dxf", data: {
      layer: "text", z: "number", endZ: "number",
      columns: "int", rows: "int", columnSpacing: "number", rowSpacing: "number",
    },
    kinds: {
      header: { props: { value: "text|int" } },
      drawing: { props: { units: "int", layerCount: "int" }, children: ["dxf:header", "dxf:layer", "dxf:block", "core:use"] },
      layer: { props: { colour: "int", on: "bool", frozen: "bool", defined: "bool", flags: "int", lineType: "text" } },
      block: { definition: true, props: { flags: "int", endLayer: "text" }, children: ["core:use", "draw:line", "dxf:circle", "dxf:polyline"] },
      circle: { byUse: ["color"], props: { cx: "number", cy: "number", radius: "number", color: "text" } },
      polyline: { byUse: ["color"], props: { vertices: "array:float64", closed: "bool", color: "text" } },
    },
  },
};

const position = (line: number) => ({ start: { line } });

/** Map the text DXF subset of the block fixture. The wire tree holds no precomputed shapes. */
export function inspectDxf(source: string) {
  const drawing = readDxf(source);
  if (drawing.skipped.length || drawing.warnings.length) unsupported("DXF with skipped content");
  const ids = new IdScope();
  const names = new Map<string, string>();
  for (const key of drawing.blocks.keys()) {
    names.set(key, ids.allocate({ parentId: "#root", kind: "dxf:block", key, index: 0, keySpace: true }));
  }
  const limits = modelLimits();
  let remaining = Math.min(limits.maxExpansion, limits.maxModelElements);
  function entities(items: DxfEntity[]): Element[] {
    const nodes: Element[] = [];
    for (const e of items) {
      const common = { position: position(e.line), data: { "dxf:layer": e.layer } };
      const color = e.colour === 0 ? { byUse: true } : String(e.colour);
      if (e.kind === "INSERT") {
        const ref = names.get(e.block);
        if (!ref) invalid("unknown DXF block");
        if (e.rows > remaining / e.columns) throw limitError("maxExpansion", "DXF grid exceeds placement budget");
        remaining -= e.rows * e.columns;
        // P1 repeats translate in the parent frame. A DXF grid rotates its unscaled cell
        // offset, so each cell gets an ordered transform on a use of the same definition.
        for (let row = 0; row < e.rows; row++) for (let col = 0; col < e.columns; col++) {
          const transform = [
            { type: "scale", value: [e.sx, e.sy] },
            { type: "translate", value: [col * e.columnSpacing, row * e.rowSpacing] },
            { type: "rotate", value: e.rotation },
            { type: "translate", value: [e.x, e.y] },
          ];
          nodes.push({ ...common, type: "core:use", ends: [{ role: "definition", ref }],
            props: { color: String(e.colour) }, transform });
        }
      } else if (e.kind === "LINE") {
        nodes.push({ ...common, type: "draw:line", props: { x1: e.x1, y1: e.y1, x2: e.x2, y2: e.y2, color } });
      } else if (e.kind === "CIRCLE") {
        nodes.push({ ...common, type: "dxf:circle", props: { cx: e.cx, cy: e.cy, radius: e.r, color } });
      } else if (e.kind === "LWPOLYLINE" && e.vertices.every(v => v.bulge === 0)) {
        const vertices = { dtype: "float64", dims: ["_vertex", "_xy"], shape: [e.vertices.length, 2],
          values: e.vertices.flatMap(v => [v.x, v.y]) };
        nodes.push({ ...common, type: "dxf:polyline", props: { vertices, closed: e.closed, color } });
      } else unsupported("entity outside the DXF block fixture");
    }
    return nodes;
  }

  const children: Element[] = [];
  for (const { name, ...props } of drawing.layers.values()) children.push({ type: "dxf:layer", key: name, props });
  for (const block of drawing.blocks.values()) {
    children.push({ type: "dxf:block", id: names.get(block.name), key: block.name,
      position: position(block.line), basePoint: [block.x, block.y], children: entities(block.entities) });
  }
  children.push(...entities(drawing.entities));
  const model: Model = {
    scieng: version, source: { type: "dxf", bytes: Buffer.byteLength(source) },
    vocabularies: {
      dxf: { ...version, id: "dxf", required: true },
      draw: { ...version, id: "draw", required: true },
    },
    root: { type: "dxf:drawing", id: "#root", props: { units: drawing.units }, children },
  };
  const coverage = coverDxf(source, model);
  return { model, coverage };
}

export function blocksModel(source: string): Model {
  return inspectDxf(source).model;
}

function path(node: Element, matrix: number[], colour: string): PathShape {
  function point(x: number, y: number): [number, number] {
    return [matrix[0] * x + matrix[4] * y + matrix[12], matrix[1] * x + matrix[5] * y + matrix[13]];
  }
  const props = node.props!;
  if (node.type === "draw:line") {
    return { kind: "path", colour, closed: false, start: point(Number(props.x1), Number(props.y1)),
      curves: [point(Number(props.x2), Number(props.y2))] };
  }
  if (node.type === "dxf:circle") {
    const cx = Number(props.cx), cy = Number(props.cy), r = Number(props.radius);
    if (!(r > 0)) invalid("expected a positive radius");
    const curves = ellipseCubics(cx, cy, r, 0, 0, r, 0, 2 * Math.PI);
    return { kind: "path", colour, closed: true, start: point(cx + r, cy),
      curves: curves.map(([a,b,c,d,e,f]) => [...point(a,b), ...point(c,d), ...point(e,f)]) };
  }
  if (node.type !== "dxf:polyline") unsupported("unexpected DXF path");
  const { values, shape } = fields(props.vertices);
  if (!Array.isArray(values) || !Array.isArray(shape) || shape.length !== 2 || shape[1] !== 2 ||
      shape[0] < 2 || !values.every(Number.isFinite)) invalid("expected pairs of finite coordinates");
  const start = point(values[0], values[1]);
  const curves = [];
  for (let i = 2; i < values.length; i += 2) curves.push(point(values[i], values[i + 1]));
  if (props.closed) curves.push(start);
  return { kind: "path", colour, closed: Boolean(props.closed), start, curves };
}

export function drawBlocks(checked: Checked) {
  return drawPlaced(checked, expandUses(checked));
}

/** Consume only the resolved copies and matrices. The SVG stage gets ordinary path shapes. */
export function drawPlaced(checked: Checked, placements: Placement[]) {
  const shapes: PathShape[] = [];
  const roots = checked.model.root.children ?? [];
  const layers = new Map(roots.filter(n => n.type === "dxf:layer").map(n => [n.key, n.props!]));
  let cursor = 0;
  function visit(node: Element, inheritedLayer: string, inheritedColour: number, matrix?: number[]) {
    const name = fields(node.data)["dxf:layer"];
    if (typeof name !== "string" || typeof node.props?.color !== "string") invalid("missing DXF style");
    const layer = name === "0" ? inheritedLayer : name;
    const style = layers.get(layer);
    if (!style) invalid("unknown DXF layer");
    const index = Number(node.props.color);
    const colour = index === 0 ? inheritedColour : index === BY_LAYER ? Number(style.colour) : index;
    if (node.type === "core:use") {
      const placed = placements[cursor++];
      if (node.ends?.length !== 1 || node.ends[0].role !== "definition") invalid("expected one definition end");
      if (placed?.definition.id !== node.ends[0].ref) invalid("inconsistent placement order");
      for (const child of placed.copy.children ?? []) visit(child, layer, colour, placed.matrix);
    } else {
      if (!matrix) unsupported("expected an INSERT at the drawing root");
      if (!style.on || style.frozen) return;
      const paint = colourOf(colour);
      if (!paint) unsupported("unsupported colour index");
      shapes.push(path(node, matrix, paint));
    }
  }
  for (const root of roots) {
    if (root.type === "core:use") visit(root, "0", 7);
  }
  if (cursor !== placements.length) invalid("unused placement");
  const { svg } = drawDxf(shapes, {});
  return { placements, shapes, svg: sanitizeSvg(svg).svg };
}
