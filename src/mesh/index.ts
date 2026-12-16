/** The mesh stage: STEP, IGES and BREP through occt-import-js, CAD documents through manifold-3d, and the glTF, STL, 3MF and DXF writers. */
export { readCad } from "./read.ts";
export type { CadFormat, CadFace, CadMesh, LinearUnit } from "./read.ts";
export { writeGlb } from "./glb.ts";
export { readMeshOptions } from "./backend-glb.ts";
export { writeStl } from "./stl.ts";
export { write3mf } from "./threemf.ts";
export { writeDxf } from "./dxf.ts";
export { DFM_DEFAULTS, supportArea, writeDfmReport } from "./dfm.ts";
export type { DfmOptions } from "./dfm.ts";
export { checkCadDocument, parseCadDocument, DEFAULT_SEGMENTS, MAX_SEGMENTS, MIN_SEGMENTS } from "./cad-document.ts";
export type * from "./cad-document.ts";
export { buildCad, drawCad, drawCadViews, drawMeshes, measureCad, sizeCad, WALL_SECTIONS } from "./cad-build.ts";
export type { CadBuildResult, CadDrawing, CadMeasures, CadSize, CadViews, ThinSection } from "./cad-build.ts";
export { chooseScale, writeCadDrawingSvg } from "./drawing.ts";
export type { DrawingOptions } from "./drawing.ts";
export * as cad from "./cad-builder.ts";
export { solidNodes } from "./structure.ts";
