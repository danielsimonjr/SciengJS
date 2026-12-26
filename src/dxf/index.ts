/**
 * The public surface of the DXF stage. The surface holds the reader of ASCII and binary DXF, the block expansion, the arc
 * geometry, the page and the SVG writer of a drawing, and the SVG render.
 */
export {
  readDxf,
  recordReader,
  unitName,
  DXF_KINDS,
  DXF_UNITS,
  MAX_DXF_BLOCKS,
  MAX_DXF_ENTITIES,
  MAX_DXF_GROUPS,
  MAX_DXF_KINDS,
  MAX_DXF_LAYERS,
  MAX_DXF_NAME_CHARS,
  MAX_DXF_TEXT_CHARS,
  MAX_DXF_VERTICES,
  type DxfBlock,
  type DxfDrawing,
  type DxfEntity,
  type DxfGroup,
  type DxfLayer,
  type DxfRecord,
  type DxfVertex,
  type KindCount,
} from "./reader.ts";
export { decodeMtext, decodeText } from "./text.ts";
export { bulgeArc, cubicRange, ellipseCubics, insertMatrix, multiply, sweepBetween, type Arc, type Matrix } from "./geometry.ts";
export { checkBlocks, colourOf, expandDrawing, MAX_DXF_DEPTH, MAX_DXF_EXPANSION, type DxfShape, type Expansion, type PathShape, type TextShape } from "./expand.ts";
export { drawDxf, finiteBox, shapesBox, DXF_DEFAULT_WIDTH, DXF_MARGIN, DXF_MAX_SIDE, DXF_MIN_SIDE, type Box, type DxfPage, type DxfSvgDrawing } from "./draw.ts";
export { readDxfPage, renderDxfSvg, type DxfRenderOptions, type DxfSvg } from "./render.ts";
export { dxfToDrawing } from "./backend-json.ts";
