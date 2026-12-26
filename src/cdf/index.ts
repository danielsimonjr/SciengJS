/**
 * The public surface of the CDF stage. The surface holds the record reader of a CDF file of version 2 or 3, the value
 * reader of a variable, the time conversions, the mapper to a figure of the plot stage and the structure output.
 */
export {
  readCdf,
  CDF_TYPES,
  MAX_FILE_RECORDS,
  MAX_VARIABLES,
  MAX_ATTRIBUTES,
  MAX_DIMS,
  MAX_INDEX_DEPTH,
  MAX_ENTRY_ELEMENTS,
  type CdfAttribute,
  type CdfCompression,
  type CdfEntry,
  type CdfFile,
  type CdfKind,
  type CdfSegment,
  type CdfType,
  type CdfValue,
  type CdfVariable,
  type CdfVariableEntry,
} from "./records.ts";
export { readValues, rowPositions, valuesInRecord, MAX_VALUE_BYTES, type CdfValues } from "./values.ts";
export { epochToUnixMs, epoch16ToUnixMs, hasEpoch, hasEpoch16, tt2000ToUnixMs, EPOCH_UNIX_MS, LEAP_SECONDS, LEAP_TABLE_END_MS, TT2000_NO_VALUE, type Tt2000Date } from "./time.ts";
export { cdfToFigure, CDF_TIMES, CDF_X_MAX, CDF_Y_MAX, MAX_CDF_PLOT_RECORDS, MAX_CDF_TRACES, type CdfPlotOptions } from "./figure.ts";
export { cdfStructure } from "./structure.ts";
