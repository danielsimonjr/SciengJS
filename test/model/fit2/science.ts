import { readCdf } from "../../../src/cdf/records.ts";
import { readValues } from "../../../src/cdf/values.ts";
import type { DatasetVariable } from "../../../src/dataset/render.ts";
import { readDicom } from "../../../src/dicom/reader.ts";
import { chooseImage, readPlane } from "../../../src/fits/image.ts";
import { readFits } from "../../../src/fits/reader.ts";
import { describeTable, isTableUnit, readColumn } from "../../../src/fits/table.ts";
import { readHdf5 } from "../../../src/hdf5/reader.ts";
import { lasHeader, lasPoints } from "../../../src/mesh/las.ts";
import { readNetcdf } from "../../../src/netcdf/reader.ts";
import { readJcamp } from "../../../src/plot/jcamp.ts";
import { readPlotFigure } from "../../../src/plot/reader.ts";
import { scanTable } from "../../../src/plot/table.ts";
import { readTouchstone } from "../../../src/plot/touchstone.ts";
import { readVcd } from "../../../src/vcd/reader.ts";
import { readWaveJson } from "../../../src/wavedrom/reader.ts";

const text = (bytes: Uint8Array) => new TextDecoder("utf-8", { fatal: true }).decode(bytes);

function table(bytes: Uint8Array, separator: string) {
  const rows: { fields: string[]; line: number }[] = [];
  scanTable(text(bytes), separator, (fields, line) => rows.push({ fields, line }));
  return rows;
}

// Keep the dataset metadata. Replace each lazy accessor with all of its results in flat index order.
function materialize(file: { variables: DatasetVariable[] }) {
  const variables = file.variables.map(({ value, ...variable }) => {
    const count = variable.shape.reduce((n, size) => n * size, 1);
    const values = new Float64Array(count);
    for (let i = 0; i < count; i++) values[i] = value(i);
    return { ...variable, values };
  });
  return { ...file, variables };
}

function fits(bytes: Uint8Array) {
  const file = readFits(bytes);
  const units = file.units.map(unit => {
    if (isTableUnit(unit)) {
      const table = describeTable(unit);
      const columns = table.columns.map(column => ({ ...column, values: readColumn(bytes, unit, table, column) }));
      return { ...unit, table: { ...table, columns } };
    }
    if (!unit.dataBytes) return unit;
    const choice = chooseImage(file, { hdu: unit.index });
    const planes = Array.from({ length: choice.planes }, (_, i) => readPlane(bytes, { ...choice, plane: i + 1 }));
    return { ...unit, planes };
  });
  return { ...file, units };
}

function cdf(bytes: Uint8Array) {
  const file = readCdf(bytes);
  const variables = file.variables.map(variable => ({ ...variable, ...readValues(bytes, file, variable) }));
  return { ...file, variables };
}

function las(bytes: Uint8Array) {
  const header = lasHeader(bytes);
  const warnings: string[] = [];
  const maxPoints = Math.max(1, header.pointCount);
  const points = lasPoints(bytes, { maxPoints }, 128, warnings);
  // The native reader exposes classification and RGB through separate color modes.
  const rgb = [2, 3, 7, 8].includes(header.pointFormat)
    ? lasPoints(bytes, { maxPoints, color: "rgb" }, 128, warnings).colors : undefined;
  return { header, points, rgb, warnings };
}

export const science: Record<string, (bytes: Uint8Array) => unknown | Promise<unknown>> = {
  plot: bytes => readPlotFigure(JSON.parse(text(bytes))),
  csv: bytes => table(bytes, ","),
  tsv: bytes => table(bytes, "\t"),
  jcamp: bytes => readJcamp(text(bytes)),
  wavedrom: bytes => readWaveJson(text(bytes)),
  vcd: bytes => readVcd(text(bytes)),
  touchstone: bytes => readTouchstone(text(bytes)),
  fits, cdf, las,
  dicom(bytes) {
    const image = readDicom(bytes);
    // Pixel spans are views into the complete input. Retain only their own bytes.
    const native = image.native && new Uint8Array(image.native);
    const fragments = image.fragments.map(fragment => new Uint8Array(fragment));
    return { ...image, native, fragments };
  },
  netcdf: bytes => materialize(readNetcdf(bytes)),
  hdf5: bytes => materialize(readHdf5(bytes)),
  netcdf4: bytes => materialize(readHdf5(bytes)),
};

// Source lines for text records, byte offsets for FITS units, indexed CDF segments and LAS points.
export const positions: string[] = ["csv", "tsv", "jcamp", "vcd", "touchstone", "fits", "cdf", "las"];
