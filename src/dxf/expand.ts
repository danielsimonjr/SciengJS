/**
 * The block expansion of the DXF stage: the entities of a drawing become shapes in the coordinates of the drawing.
 * An insert gives the shapes of its block through a matrix. The expansion counts its work and stops at a limit, so a
 * small file of nested inserts cannot make a very large drawing.
 */
import { atByteOffset } from "./binary.ts";
import { inputError, RenderError } from "../errors.ts";
import { bulgeArc, ellipseCubics, IDENTITY, insertMatrix, multiply, sweepBetween, type Matrix } from "./geometry.ts";
import { BY_LAYER, type DxfBlock, type DxfDrawing, type DxfEntity, type DxfVertex } from "./reader.ts";

/** The most blocks that the inserts can nest. */
export const MAX_DXF_DEPTH = 16;
/** The limit of the expansion: each copy of an insert, each drawn entity, each vertex and each text line counts 1. */
export const MAX_DXF_EXPANSION = 500_000;
/**
 * The limit of the text that the expansion places, in UTF-8 bytes: 10 MiB, the default of `maxSourceBytes`. Each copy of
 * a text counts the bytes of its text. A copy counts 1 against MAX_DXF_EXPANSION, but its text can have 4096
 * characters, so the count of the copies alone does not limit the size of the SVG.
 */
export const MAX_DXF_TEXT_BYTES = 10_485_760;

/** The distance between two lines of an MTEXT, as a factor of the text height. */
const LINE_STEP = 5 / 3;
const TURN = 2 * Math.PI;
const RADIANS = Math.PI / 180;
const BLACK = "#000000";
/** The colours of the index 1 to 9. Index 7 is black, because the page is white. */
const COLOURS: readonly (string | undefined)[] = [undefined, "#ff0000", "#ffff00", "#00ff00", "#00ffff", "#0000ff", "#ff00ff", BLACK, "#808080", "#c0c0c0"];
const TEXT_ENCODER = new TextEncoder();

/** The colour of an index from 1 to 9. Each other index has no colour. */
export function colourOf(index: number): string | undefined {
  return COLOURS[index];
}

/** One curve shape. A row of `curves` with two numbers is the end of a straight part. A row with six numbers is a cubic curve. */
export interface PathShape {
  kind: "path";
  colour: string;
  start: [number, number];
  curves: number[][];
  closed: boolean;
}

/** One line of text. The point is the left end of the baseline. The angle is in radians, counter-clockwise. */
export interface TextShape {
  kind: "text";
  colour: string;
  x: number;
  y: number;
  height: number;
  angle: number;
  text: string;
}

/** One shape of the drawing, in the coordinates of the drawing. */
export type DxfShape = PathShape | TextShape;

/** The shapes of a drawing and the warnings of the expansion. */
export interface Expansion {
  shapes: DxfShape[];
  warnings: string[];
}

/**
 * Rejects a block that inserts itself, also through other blocks, with E_INPUT and the line of the insert. The walk
 * has its own stack and no recursion. It reads each insert of each block one time.
 */
export function checkBlocks(blocks: ReadonlyMap<string, DxfBlock>): void {
  /** A block on the stack is open. A block that the walk has left is done. */
  const state = new Map<DxfBlock, "open" | "done">();
  for (const root of blocks.values()) {
    if (state.has(root)) continue;
    state.set(root, "open");
    const stack = [{ block: root, at: 0 }];
    while (stack.length > 0) {
      const top = stack[stack.length - 1] as { block: DxfBlock; at: number };
      const entity = top.block.entities[top.at];
      top.at += 1;
      if (entity === undefined) {
        state.set(top.block, "done");
        stack.pop();
        continue;
      }
      const target = entity.kind === "INSERT" ? blocks.get(entity.block) : undefined;
      if (target === undefined) continue;
      const seen = state.get(target);
      if (seen === "open") throw inputError(entity.line, `the block ${target.name} inserts itself`);
      if (seen === undefined) {
        state.set(target, "open");
        stack.push({ block: target, at: 0 });
      }
    }
  }
}

/** The curves of a polyline in its own coordinates: a straight part for a bulge of 0, and the cubic curves of an arc for another bulge. */
function polylineCurves(vertices: DxfVertex[], closed: boolean, bulges: boolean): number[][] {
  const curves: number[][] = [];
  const parts = closed ? vertices.length : vertices.length - 1;
  for (let index = 0; index < parts; index += 1) {
    const from = vertices[index] as DxfVertex;
    const to = vertices[(index + 1) % vertices.length] as DxfVertex;
    if (bulges && from.bulge !== 0 && (from.x !== to.x || from.y !== to.y)) {
      const arc = bulgeArc(from.x, from.y, to.x, to.y, from.bulge);
      curves.push(...ellipseCubics(arc.cx, arc.cy, arc.r, 0, 0, arc.r, arc.start, arc.sweep));
    } else {
      curves.push([to.x, to.y]);
    }
  }
  return curves;
}

/** A curve shape of one entity in its own coordinates, with no colour yet. */
function pathOf(entity: DxfEntity): { start: [number, number]; curves: number[][]; closed: boolean } | undefined {
  switch (entity.kind) {
    case "LINE":
      return { start: [entity.x1, entity.y1], curves: [[entity.x2, entity.y2]], closed: false };
    case "CIRCLE":
      return { start: [entity.cx + entity.r, entity.cy], curves: ellipseCubics(entity.cx, entity.cy, entity.r, 0, 0, entity.r, 0, TURN), closed: true };
    case "ARC": {
      const start = entity.start * RADIANS;
      const curves = ellipseCubics(entity.cx, entity.cy, entity.r, 0, 0, entity.r, start, sweepBetween(entity.start, entity.end, 360) * RADIANS);
      return { start: [entity.cx + entity.r * Math.cos(start), entity.cy + entity.r * Math.sin(start)], curves, closed: false };
    }
    case "ELLIPSE": {
      // The minor axis is the major axis, turned a quarter turn counter-clockwise, with the ratio as its scale.
      const vx = -entity.my * entity.ratio;
      const vy = entity.mx * entity.ratio;
      const sweep = sweepBetween(entity.start, entity.end, TURN);
      const cos = Math.cos(entity.start);
      const sin = Math.sin(entity.start);
      return {
        start: [entity.cx + entity.mx * cos + vx * sin, entity.cy + entity.my * cos + vy * sin],
        curves: ellipseCubics(entity.cx, entity.cy, entity.mx, entity.my, vx, vy, entity.start, sweep),
        closed: sweep === TURN,
      };
    }
    case "LWPOLYLINE":
    case "POLYLINE":
    case "SPLINE": {
      const first = entity.vertices[0] as DxfVertex;
      return { start: [first.x, first.y], curves: polylineCurves(entity.vertices, entity.closed, entity.kind !== "SPLINE"), closed: entity.closed };
    }
    default:
      return undefined;
  }
}

/**
 * Expands a drawing to its shapes. With `layers`, only the layers of the set draw. Without it, each layer draws that
 * is on and not frozen. A block that inserts itself rejects with E_INPUT. A nesting over MAX_DXF_DEPTH, a work count
 * over MAX_DXF_EXPANSION and placed text over MAX_DXF_TEXT_BYTES reject with E_LIMIT, with the line of the entity.
 */
export function expandDrawing(drawing: DxfDrawing, layers?: ReadonlySet<string>): Expansion {
  return atByteOffset(drawing.binary === true, () => expand(drawing, layers));
}

/** Applies the block transforms and enforces the limits of the expansion. */
function expand(drawing: DxfDrawing, layers?: ReadonlySet<string>): Expansion {
  checkBlocks(drawing.blocks);
  const shapes: DxfShape[] = [];
  let work = 0;
  let textBytes = 0;
  let otherColours = 0;
  /** The UTF-8 bytes of the text of each text entity, counted one time for each entity. */
  const bytesOf = new Map<DxfEntity, number>();

  const spend = (amount: number, line: number): void => {
    work += amount;
    if (work > MAX_DXF_EXPANSION) throw new RenderError("E_LIMIT", `the expansion of the drawing is over the limit of ${MAX_DXF_EXPANSION}`, { limit: "unregistered", line });
  };
  const placeText = (entity: DxfEntity & { text: string }): void => {
    let bytes = bytesOf.get(entity);
    if (bytes === undefined) {
      bytes = TEXT_ENCODER.encode(entity.text).length;
      bytesOf.set(entity, bytes);
    }
    textBytes += bytes;
    if (textBytes > MAX_DXF_TEXT_BYTES) {
      throw new RenderError("E_LIMIT", `the text of the drawing is over the limit of ${MAX_DXF_TEXT_BYTES} bytes`, { limit: "unregistered", line: entity.line });
    }
  };
  const colourText = (index: number): string => {
    const colour = colourOf(index);
    if (colour === undefined) otherColours += 1;
    return colour ?? BLACK;
  };

  /** Adds the shapes of a list of entities. `insertLayer` and `insertColour` are of the insert that holds the list. */
  const walk = (entities: DxfEntity[], matrix: Matrix, depth: number, insertLayer: string | undefined, insertColour: number): void => {
    const isIdentity = matrix === IDENTITY;
    const a = matrix[0];
    const b = matrix[1];
    const c = matrix[2];
    const d = matrix[3];
    const e = matrix[4];
    const f = matrix[5];
    for (let idx = 0; idx < entities.length; idx += 1) {
      const entity = entities[idx]!;
      const layerName = entity.layer === "0" && insertLayer !== undefined ? insertLayer : entity.layer;
      const layerRec = drawing.layers.get(layerName);
      const colour = entity.colour === 0 ? insertColour : entity.colour === BY_LAYER ? (layerRec?.colour ?? 7) : entity.colour;
      if (entity.kind === "INSERT") {
        const block = drawing.blocks.get(entity.block);
        if (block === undefined) continue;
        if (depth >= MAX_DXF_DEPTH) throw new RenderError("E_LIMIT", `the inserts nest deeper than ${MAX_DXF_DEPTH} blocks`, { limit: "unregistered", line: entity.line });
        for (let row = 0; row < entity.rows; row += 1) {
          for (let column = 0; column < entity.columns; column += 1) {
            spend(1, entity.line);
            const copy = insertMatrix(entity.x, entity.y, entity.sx, entity.sy, entity.rotation, block.x, block.y, column * entity.columnSpacing, row * entity.rowSpacing);
            walk(block.entities, isIdentity ? copy : multiply(matrix, copy), depth + 1, layerName, colour);
          }
        }
      } else if (entity.kind === "TEXT" || entity.kind === "MTEXT") {
        const lines = entity.text.split("\n");
        spend(1 + lines.length, entity.line);
        const isVisible = layers !== undefined ? layers.has(layerName) : layerRec === undefined || (layerRec.on && !layerRec.frozen);
        if (!isVisible) continue;
        placeText(entity);
        const angle = entity.rotation * RADIANS;
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        // The matrix turns and scales the direction of the text line and the direction up from it.
        const height = entity.height * Math.hypot(-a * sin + c * cos, -b * sin + d * cos);
        const turned = Math.atan2(b * cos + d * sin, a * cos + c * sin);
        const drop = entity.kind === "MTEXT" ? 1 : 0;
        for (let lineIdx = 0; lineIdx < lines.length; lineIdx += 1) {
          const text = lines[lineIdx]!;
          if (text === "") continue;
          const down = (drop + lineIdx * LINE_STEP) * entity.height;
          const x = entity.x + sin * down;
          const y = entity.y - cos * down;
          shapes.push({
            kind: "text",
            colour: colourText(colour),
            x: a * x + c * y + e,
            y: b * x + d * y + f,
            height,
            angle: turned,
            text,
          });
        }
      } else {
        spend(1 + ("vertices" in entity ? entity.vertices.length : 0), entity.line);
        const isVisible = layers !== undefined ? layers.has(layerName) : layerRec === undefined || (layerRec.on && !layerRec.frozen);
        if (!isVisible) continue;
        if (entity.kind === "LINE") {
          const stroke = colourText(colour);
          if (isIdentity) {
            shapes.push({ kind: "path", colour: stroke, start: [entity.x1, entity.y1], curves: [[entity.x2, entity.y2]], closed: false });
          } else {
            shapes.push({
              kind: "path",
              colour: stroke,
              start: [a * entity.x1 + c * entity.y1 + e, b * entity.x1 + d * entity.y1 + f],
              curves: [[a * entity.x2 + c * entity.y2 + e, b * entity.x2 + d * entity.y2 + f]],
              closed: false,
            });
          }
          continue;
        }
        const path = pathOf(entity) as { start: [number, number]; curves: number[][]; closed: boolean };
        const stroke = colourText(colour);
        if (isIdentity) {
          shapes.push({ kind: "path", colour: stroke, start: path.start, curves: path.curves, closed: path.closed });
        } else {
          const srcCurves = path.curves;
          const curves = new Array<number[]>(srcCurves.length);
          for (let ci = 0; ci < srcCurves.length; ci += 1) {
            const curve = srcCurves[ci]!;
            if (curve.length === 2) {
              const x0 = curve[0]!;
              const y0 = curve[1]!;
              curves[ci] = [a * x0 + c * y0 + e, b * x0 + d * y0 + f];
            } else {
              const x0 = curve[0]!;
              const y0 = curve[1]!;
              const x1 = curve[2]!;
              const y1 = curve[3]!;
              const x2 = curve[4]!;
              const y2 = curve[5]!;
              curves[ci] = [
                a * x0 + c * y0 + e,
                b * x0 + d * y0 + f,
                a * x1 + c * y1 + e,
                b * x1 + d * y1 + f,
                a * x2 + c * y2 + e,
                b * x2 + d * y2 + f,
              ];
            }
          }
          const sx = path.start[0];
          const sy = path.start[1];
          shapes.push({
            kind: "path",
            colour: stroke,
            start: [a * sx + c * sy + e, b * sx + d * sy + f],
            curves,
            closed: path.closed,
          });
        }
      }
    }
  };

  walk(drawing.entities, IDENTITY, 0, undefined, 7);
  return { shapes, warnings: otherColours > 0 ? [`a colour index outside 1 to 9 draws black: ${otherColours} entities`] : [] };
}
