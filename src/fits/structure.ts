import { STRUCTURE_VERSION, type FitsStructure } from "../structure/types.ts";
import type { FitsFile } from "./reader.ts";

/**
 * The `fits` structure of a file: for each unit its index, its kind, its name, its shape, the byte count of its data
 * and its cards. The structure holds no data value and no position in the file.
 */
export function fitsStructure(file: FitsFile): FitsStructure {
  return {
    schema: "fits",
    version: STRUCTURE_VERSION,
    source: "fits",
    units: file.units.map((unit) => ({
      index: unit.index,
      kind: unit.kind,
      ...(unit.name === undefined ? {} : { name: unit.name }),
      bitpix: unit.bitpix,
      axes: unit.axes,
      dataBytes: unit.dataBytes,
      cards: unit.cards,
    })),
  };
}
