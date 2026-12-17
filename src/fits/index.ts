/**
 * The public surface of the FITS stage. The surface holds the card reader, the reader of the units of a file, the
 * choice and the read of an image, the stretch routines, the PNG writer of a grey image and the PNG render. It also
 * holds the table reader and the figure of a table.
 */
export { readCard, continueString, CARD_CHARS, MAX_STRING_CHARS, type FitsCard } from "./cards.ts";
export { readFits, findCard, BLOCK_BYTES, MAX_UNITS, MAX_AXES, BITPIX_VALUES, type FitsFile, type FitsKind, type FitsUnit } from "./reader.ts";
export { chooseImage, checkImageMemory, readPlane, MAX_PIXELS, MAX_SIDE, WORK_BYTES_PER_PIXEL, type ChoiceOptions, type ImageChoice, type PlaneValues } from "./image.ts";
export {
  percentileOf,
  limitsOf,
  stretchOf,
  greyOf,
  greyPixels,
  STRETCHES,
  LOG_FACTOR,
  ASINH_FACTOR,
  DEFAULT_PERCENTILE,
  type Limits,
  type LimitOptions,
  type Stretch,
} from "./stretch.ts";
export { crc32, writeGreyPng } from "./png.ts";
export { renderFitsPng, readImageOptions, type FitsImageOptions, type FitsPng } from "./render.ts";
export { fitsStructure } from "./structure.ts";
export {
  readBinaryFormat,
  readAsciiFormat,
  readAsciiNumber,
  describeTable,
  readColumn,
  isDrawable,
  isTableUnit,
  isTileImage,
  checkTables,
  MAX_FIELDS,
  ELEMENT_BYTES,
  type AsciiFormat,
  type BinaryFormat,
  type FitsColumn,
  type FitsTable,
} from "./table.ts";
export { fitsTableToFigure, readTableOptions, MAX_FITS_POINTS, type FitsTableOptions } from "./table-figure.ts";
