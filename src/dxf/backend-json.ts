import { sourceText } from "../graph/text.ts";
import { STRUCTURE_VERSION, type DrawingBox, type DrawingStructure } from "../structure/types.ts";
import { joinWarnings, writeStructure } from "../structure/write.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { finiteBox } from "./draw.ts";
import { expandDrawing } from "./expand.ts";
import { readDxf, unitName, type DxfDrawing } from "./reader.ts";

/**
 * The drawing schema of one drawing: the units, the header box, the layers, the blocks, the entity counts by kind and
 * the box of the geometry. The box covers each layer, also a layer that is off. A block that inserts itself and a
 * limit of the expansion reject as for a drawing.
 */
export function dxfToDrawing(drawing: DxfDrawing): DrawingStructure {
  const box = finiteBox(expandDrawing(drawing, new Set(drawing.layers.keys())).shapes);
  const corners = (min: [number, number], max: [number, number]): DrawingBox => ({ min, max });
  return {
    schema: "drawing",
    version: STRUCTURE_VERSION,
    source: "dxf",
    units: { code: drawing.units, name: unitName(drawing.units) },
    ...(drawing.extents === undefined ? {} : { extents: corners(drawing.extents.min, drawing.extents.max) }),
    layers: [...drawing.layers.values()].map((layer) => ({
      name: layer.name,
      colour: layer.colour,
      on: layer.on,
      frozen: layer.frozen,
      entities: drawing.entities.filter((entity) => entity.layer === layer.name).length,
    })),
    blocks: [...drawing.blocks.values()].map((block) => ({ name: block.name, entities: block.entities.length })),
    entities: drawing.counts,
    skipped: drawing.skipped,
    ...(box === undefined ? {} : { bounds: corners([box.minX, box.minY], [box.maxX, box.maxY]) }),
  };
}

/**
 * Renders one DXF source to json: the drawing schema of the structure output. The output gives the warnings of the
 * reader. The worker calls this function for the dxf:json pair. The pair takes no option.
 */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  const drawing = readDxf(sourceText(request.source));
  const out = writeStructure(dxfToDrawing(drawing), request.settings.maxMemoryMb);
  return { bytes: out.bytes, warnings: joinWarnings(drawing.warnings, out.warnings) };
}
