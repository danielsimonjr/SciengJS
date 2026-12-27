import { RenderError } from "../errors.ts";
import { TITLE_MAX } from "../options.ts";
import { drawSvgToPdf } from "../mermaid/browser.ts";
import { FORBIDDEN_CHAR_WARNING, holdsForbiddenChar } from "../svg/safe.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { type GlbDeps, readCadRequest, readMeshes } from "./backend-glb.ts";
import { triangleView } from "./triangle-view.ts";
import { OpenMeshError, type CadViews, drawCadViews, drawMeshViews } from "./cad-build.ts";
import { drawingByteLength, layoutViews, writeCadDrawingSvg } from "./drawing.ts";


/** Reads the one option of a drawing render: title. An unknown key or a title of the wrong kind rejects with E_INPUT. */
function readTitle(pair: string, options: Record<string, unknown>, fallback: string): string {
  for (const key of Object.keys(options)) {
    if (key !== "title") throw new RenderError("E_INPUT", `${pair} takes no option ${key}`);
  }
  const title = options.title;
  if (title === undefined) return fallback;
  if (typeof title !== "string" || title.length < 1 || title.length > TITLE_MAX) {
    throw new RenderError("E_INPUT", `option title must be a string of 1 to ${TITLE_MAX} characters`);
  }
  return title;
}

/**
 * Draws the three views of the request, with the title of the drawing. A CAD document gives its own solid, and the
 * default title is the name of the model. A STEP, IGES or BREP file gives the solid of its meshes in millimetres, as
 * the dxf output does, and the default title is model. For a file, the option check runs before the read of the source.
 * The result also holds the warnings of the reader of a file.
 */
async function readViews(request: WorkerJob["request"], format: string, deps: Partial<GlbDeps>): Promise<{ views: CadViews; title: string; warnings: string[] } | { svg: string; title: string; warnings: string[] }> {
  const { maxCadFacets, maxDrawingFacets } = request.settings;
  const pair = `${request.type} to ${format}`;
  if (request.type === "cad") {
    const document = readCadRequest(request);
    const title = readTitle(pair, request.options, document.model.name ?? "model");
    return { views: await drawCadViews(document, maxCadFacets, maxDrawingFacets), title, warnings: [] };
  }
  const title = readTitle(pair, request.options, "model");
  const warnings: string[] = [];
  const meshes = await readMeshes({ ...request, options: {} }, deps, warnings);
  try {
    return { views: await drawMeshViews(meshes, maxCadFacets, maxDrawingFacets), title, warnings };
  } catch (error) {
    if (!request.fromModel || !(error instanceof OpenMeshError)) throw error;
    const svg = triangleView(request.settings, read => {
      for (const mesh of meshes) {
        let at = 0;
        read(mesh.positions, mesh.indices.length / 3, () => mesh.indices[at++]);
      }
    }, title);
    warnings.unshift("No closed solid. This is an isometric view of the triangles with approximate depth order and no surface colours.");
    return { svg, warnings, title };
  }
}

/**
 * Draws the SVG of the third-angle drawing of a CAD document, or of a STEP, IGES or BREP file. The deps give the
 * readers of a file; a test gives fake readers. The views come from one solid build. A model that does
 * not fit the sheet at 1:100 keeps that scale and gives a warning. A drawing with no contour rejects with E_INPUT. A
 * solid over maxDrawingFacets triangles rejects with E_LIMIT before the views are drawn. An output over maxMemoryMb
 * rejects with E_LIMIT before the writer starts. The messages and the colour warning name the format of the request:
 * svg, or pdf for any other format.
 */
export async function cadDrawingSvg(request: WorkerJob["request"], deps: Partial<GlbDeps> = {}): Promise<{ svg: string; warnings: string[] }> {
  const format = request.format === "svg" ? "svg" : "pdf";
  const result = await readViews(request, format, deps);
  const { title, warnings: fromReader } = result;
  const warnings: string[] = [...fromReader];
  if (holdsForbiddenChar(title)) warnings.push(FORBIDDEN_CHAR_WARNING);
  if ("svg" in result) return { svg: result.svg, warnings };
  const { views } = result;
  if (views.top.length === 0) throw new RenderError("E_INPUT", "the drawing holds no contour");
  const needed = drawingByteLength(views);
  const limitBytes = Math.floor(request.settings.maxMemoryMb * 1048576);
  if (needed > limitBytes) {
    throw new RenderError("E_LIMIT", "the " + format + " output needs " + needed + " bytes; the limit is " + limitBytes + " bytes", { limit: "maxMemoryMb" });
  }
  const svg = writeCadDrawingSvg(views, { title, format });
  if (!layoutViews(views).fits) warnings.push("the model does not fit the sheet at 1:100");
  if (views.colored) {
    warnings.push((format === "svg" ? "the svg drawing" : "pdf") + " holds no colour; the colours of the model are dropped");
  }
  return { svg, warnings };
}

/**
 * Renders a CAD document, or a STEP, IGES or BREP file, to a one-page pdf of the third-angle drawing: the SVG of the
 * drawing, printed in the browser stage.
 */
export async function render(request: WorkerJob["request"], deps: Partial<GlbDeps> = {}): Promise<BackendOutput> {
  const { svg, warnings } = await cadDrawingSvg(request, deps);
  const draw = await drawSvgToPdf(svg, request.settings);
  return { bytes: draw.bytes, warnings: [...warnings, ...draw.warnings] };
}
