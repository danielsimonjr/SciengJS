import { STRUCTURE_VERSION, type FitsStructure } from "../structure/types.ts";
import { isRenderError } from "../errors.ts";
import type { FitsFile, FitsUnit } from "./reader.ts";
import { describeTable, isTableUnit } from "./table.ts";

/** The columns of a table unit: the name, the format and the unit of each. A fault of the table keywords gives no columns and one warning. */
function columnsOf(unit: FitsUnit, warnings: string[]): { columns?: { name?: string; format: string; unit?: string }[] } {
  if (!isTableUnit(unit)) return {};
  try {
    return {
      columns: describeTable(unit).columns.map((column) => ({
        ...(column.name === undefined ? {} : { name: column.name }),
        format: column.format,
        ...(column.unit === undefined ? {} : { unit: column.unit }),
      })),
    };
  } catch (err) {
    if (!isRenderError(err)) throw err;
    warnings.push(`the output lists no column of a table with a fault: ${err.message}`);
    return {};
  }
}

/**
 * The `fits` structure of a file: for each unit its index, its kind, its name, its shape, the byte count of its data
 * and its cards. A table unit also has its columns. The structure holds no data value and no position in the file.
 * A table whose keywords have a fault adds one warning to `warnings`.
 */
export function fitsStructure(file: FitsFile, warnings: string[] = []): FitsStructure {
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
      ...columnsOf(unit, warnings),
      cards: unit.cards,
    })),
  };
}
