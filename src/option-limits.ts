/**
 * Shared scalar and enum limits referenced by `src/options.ts` and re-exported by their owning stages.
 * Keeping these constants in a leaf module with zero dependencies prevents `import("@danielsimonjr/sciengjs")`
 * from eagerly loading stage parsers, readers, and plotters at startup.
 */

/** The chart kinds that `csv` and `tsv` accept. */
export const TABLE_TYPES = ["line", "scatter", "bar"] as const;

/** The largest number of ports that the Touchstone reader accepts. */
export const MAX_TOUCHSTONE_PORTS = 4;

/** The longest parameter selector of a Touchstone render, in characters. */
export const TOUCHSTONE_PARAMS_MAX = 200;

/** The views of a Touchstone render. */
export const TOUCHSTONE_VIEWS = ["db", "phase", "vswr"] as const;

/** The smallest width or height of a GeoJSON map page, in CSS pixels. */
export const MIN_MAP_SIDE = 200;

/** The largest width or height of a GeoJSON map page, in CSS pixels. */
export const MAX_MAP_SIDE = 4096;

/** The longest feature property name of a GeoJSON render, in characters. */
export const MAX_PROPERTY_NAME_CHARS = 256;

/** The largest number of signals that one VCD render selects. */
export const MAX_VCD_SIGNALS = 64;

/** The default number of signals that a VCD render selects. */
export const DEFAULT_VCD_SIGNALS = 8;

/** The default number of time cells of a VCD render. */
export const DEFAULT_VCD_CELLS = 32;

/** The longest signal list option of a VCD render, in characters. */
export const MAX_VCD_SIGNALS_CHARS = 16384;

/** The largest number of HDUs that the FITS reader scans. */
export const MAX_UNITS = 1000;

/** The stretch functions of a FITS image render. */
export const STRETCHES = ["linear", "log", "sqrt", "asinh"] as const;

/** The largest point count limit option of a LAS render. */
export const LAS_LIMIT = 1000000;

/** The point colour modes of a LAS render. */
export const LAS_COLORS = ["class", "elevation", "rgb"] as const;

/** The largest frame count that the DICOM reader accepts. */
export const MAX_FRAMES = 10000;

/** The longest y-variable list option of a CDF render, in characters. */
export const CDF_Y_MAX = 1000;

/** The longest x-variable name option of a CDF render, in characters. */
export const CDF_X_MAX = 256;

/** The time axis modes of a CDF render. */
export const CDF_TIMES = ["seconds", "date"] as const;
