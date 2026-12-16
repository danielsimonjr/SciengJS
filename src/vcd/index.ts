/**
 * The public surface of the VCD reader. The surface holds the reader of the four-state value change dump, the
 * sampling of a window and the SVG render through the WaveDrom stage.
 */
export {
  readVcd,
  DEFAULT_VCD_CELLS,
  DEFAULT_VCD_SIGNALS,
  MAX_VCD_CELLS,
  MAX_VCD_CHANGES,
  MAX_VCD_DECLARATIONS,
  MAX_VCD_SCOPE_DEPTH,
  MAX_VCD_SIGNALS,
  MAX_VCD_SIGNALS_CHARS,
  MAX_VCD_VECTOR_BITS,
  MAX_VCD_WORD_CHARS,
  type VcdDump,
  type VcdOptions,
  type VcdScope,
  type VcdSignal,
  type VcdTimescale,
  type VcdVariable,
  type VcdWindow,
} from "./reader.ts";
export { hexOf, sampleToDiagram, sampleVcd, waveText, type VcdSample, type VcdSampleRow, type VcdWaveText } from "./sample.ts";
export { readVcdOptions, renderVcdSvg } from "./render.ts";
export { vcdToStructure } from "./structure.ts";
