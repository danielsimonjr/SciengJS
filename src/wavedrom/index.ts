/**
 * The public surface of the WaveDrom stage. The surface holds the reader of the WaveJSON subset, the drawing of a
 * diagram and the SVG render.
 */
export {
  readWaveJson,
  parseWave,
  MAX_COLUMNS,
  MAX_GROUP_DEPTH,
  MAX_PERIOD,
  MAX_PHASE,
  MAX_ROWS,
  MAX_TEXT_CHARS,
  MAX_TOTAL_CELLS,
  MAX_WAVE_CHARS,
  type GroupRow,
  type SignalRow,
  type WaveDiagram,
  type WaveKind,
  type WaveRow,
  type WaveRun,
} from "./reader.ts";
export { drawWaveDiagram, type WaveDrawing } from "./draw.ts";
export { renderWaveDiagramSvg, renderWavedromSvg, type WavedromSvg } from "./render.ts";
