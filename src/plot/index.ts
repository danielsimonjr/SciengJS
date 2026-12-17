/** The plot stage: Plotly JSON subset to standalone SVG, and the tick algorithm. */
export { plotToSvg } from "./plotter.ts";
export type { PlotSvg } from "./plotter.ts";
export { readPlotFigure } from "./reader.ts";
export { plotStructure } from "./structure.ts";
export type { PlotFigure } from "./structure.ts";
export { tableToFigure } from "./table.ts";
export type { TableFigure, TableOptions } from "./table.ts";
export { readTouchstone, touchstoneToFigure, magnitudeOf, toDb, toPhase, toVswr } from "./touchstone.ts";
export type { TouchstoneData, TouchstoneOptions, TouchstoneFormat, TouchstoneParameter, TouchstoneUnit, TouchstoneView } from "./touchstone.ts";
export { decodeAsdfLine, jcampToFigure, readJcamp } from "./jcamp.ts";
export type { AsdfLine, JcampRecord, JcampSpectrum } from "./jcamp.ts";
export { linearTicks, logTicks, paddedRange } from "./ticks.ts";
export { bode, step, impulse, poleZero, nyquist, rootLocus, checkTransferFunction, polynomialRoots } from "./control.ts";
export type { TransferFunction, Complex, ControlFigure, ControlResult, BodeNumbers, StepNumbers, ImpulseNumbers, PoleZeroNumbers, NyquistNumbers, RootLocusNumbers } from "./control.ts";
