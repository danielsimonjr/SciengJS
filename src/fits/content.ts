import { RenderError } from "../errors.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { chooseImage } from "./image.ts";
import { readFits, type FitsFile, type FitsUnit } from "./reader.ts";
import { readImageOptions } from "./render.ts";
import { fitsBytes } from "./source.ts";
import { fitsTableToFigure, readTableOptions, TABLE_OPTION_NAMES } from "./table-figure.ts";
import { isTableUnit, isTileImage } from "./table.ts";

/** The output formats that show a table only. Each other format of an image shows an image or a table. */
export const FIGURE_FORMATS: readonly string[] = ["svg", "pdf", "html"];
/** The names of the options of an image that a table does not have. */
export const IMAGE_ONLY_OPTIONS: readonly string[] = ["plane", "stretch", "min", "max", "percentile"];

/** The content that a render draws: an image, or the table of a unit. */
export type FitsContent = { kind: "image" } | { kind: "table"; unit: FitsUnit };

/**
 * Chooses the content of a render. The option hdu names the unit, and the kind of that unit decides: a table unit is
 * a table. Without hdu, a figure format uses the first table unit. An image format uses the first image, as before
 * tables, and uses the first table when the file has no such image. A tile-compressed image is not a table. A figure
 * format rejects a unit that is not a table: an image with E_INPUT, a tile-compressed image with E_UNSUPPORTED.
 */
export function chooseContent(file: FitsFile, hdu: number | undefined, format: string): FitsContent {
  const figure = FIGURE_FORMATS.includes(format);
  if (hdu !== undefined) {
    const unit = file.units[hdu];
    if (unit === undefined) throw new RenderError("E_INPUT", `option hdu is ${hdu}; the file has the units 0 to ${file.units.length - 1}`);
    if (isTableUnit(unit)) return { kind: "table", unit };
    if (!figure) return { kind: "image" };
    if (isTileImage(unit) && unit.cards.some(c => c.keyword === "ZNAXIS")) throw new RenderError("E_INPUT", `unit ${hdu} is an image; the format ${format} shows a table`);
    if (isTileImage(unit)) throw new RenderError("E_UNSUPPORTED", `unit ${hdu} holds a tile-compressed image without ZNAXIS`);
    if (unit.kind === "image") throw new RenderError("E_INPUT", `unit ${hdu} is an image; the format ${format} shows a table (the formats png, webp and jpeg show an image)`);
    throw new RenderError("E_INPUT", `unit ${hdu} is a ${unit.kind} unit, not a table`);
  }
  const table = file.units.find(isTableUnit);
  if (figure) {
    if (table === undefined) throw new RenderError("E_INPUT", "the file holds no table");
    return { kind: "table", unit: table };
  }
  if (table === undefined) return { kind: "image" };
  try {
    // The choice of the image reads no pixel. Its fault is the fault of the render when the file has no table.
    chooseImage(file, {});
  } catch {
    return { kind: "table", unit: table };
  }
  return { kind: "image" };
}

/**
 * Checks the options of a fits render, reads the units of the file and chooses the content. The check of each option
 * value comes before the read of the file. A name that is no option of an image and no option of a table rejects with
 * E_INPUT. A figure format takes the options of a table only. An option of an image with a table rejects with E_INPUT.
 * The image render rejects an option of a table with an image.
 */
export function readContent(request: WorkerJob["request"]): { file: FitsFile; content: FitsContent } {
  const format = request.format;
  const figure = FIGURE_FORMATS.includes(format);
  const imageOptions: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(request.options)) {
    if (name === "hdu" || (!figure && IMAGE_ONLY_OPTIONS.includes(name))) imageOptions[name] = value;
    else if (name === "quality" && (format === "webp" || format === "jpeg")) continue;
    else if (!TABLE_OPTION_NAMES.includes(name)) throw new RenderError("E_INPUT", `fits to ${figure ? "a figure of a table" : "an image"} takes no option ${name}`);
  }
  const { hdu } = readImageOptions(imageOptions);
  readTableOptions(request.options);
  const file = readFits(fitsBytes(request.source));
  const content = chooseContent(file, hdu, format);
  if (content.kind === "table") {
    const other = Object.keys(request.options).find((name) => IMAGE_ONLY_OPTIONS.includes(name));
    if (other !== undefined) throw new RenderError("E_INPUT", `unit ${content.unit.index} is a table; a figure of a table takes no option ${other}`);
  }
  return { file, content };
}

/** A module that draws a plot source. */
interface PlotBackend {
  render: (request: WorkerJob["request"]) => Promise<BackendOutput>;
}

/** The backend of the plot stage, or of the browser stage, that draws a figure in each format. A render loads only the module of its format. */
const PLOT_BACKENDS: Readonly<Record<string, () => Promise<PlotBackend>>> = {
  svg: () => import("../plot/backend-svg.ts"),
  png: () => import("../plot/backend-png.ts"),
  pdf: () => import("../plot/backend-pdf.ts"),
  html: () => import("../plot/backend-html.ts"),
  webp: () => import("../browser/backend-svg-image.ts"),
  jpeg: () => import("../browser/backend-svg-image.ts"),
};

/** The backend name of a table in a format that an image also has. The registry holds the name of the image path. */
export const TABLE_BACKEND_NAMES: Readonly<Record<string, string>> = {
  png: "fits/table+plot/svg+raster/resvg",
  webp: "fits/table+plot/svg+browser/chromium",
  jpeg: "fits/table+plot/svg+browser/chromium",
};

/**
 * Renders one table of a FITS file as a figure. The stage builds a figure of the plot subset from the selected
 * columns. The backend of the plot stage for the format then draws the JSON text of that figure as a `plot` source,
 * so each rule of the plot stage applies. The only option that goes to that backend is `quality`. The warnings of the
 * reader and of the figure come before the warnings of the plot backend.
 */
export async function renderTable(request: WorkerJob["request"], file: FitsFile, unit: FitsUnit): Promise<BackendOutput> {
  const load = PLOT_BACKENDS[request.format];
  if (load === undefined) throw new RenderError("E_INTERNAL", `no plot backend draws a fits table to ${request.format}`);
  const drawn = fitsTableToFigure(fitsBytes(request.source), unit, readTableOptions(request.options));
  const options: Record<string, unknown> = request.options.quality === undefined ? {} : { quality: request.options.quality };
  const out = await (await load()).render({ ...request, type: "plot", source: JSON.stringify(drawn.figure), options });
  const backend = TABLE_BACKEND_NAMES[request.format];
  return { ...out, warnings: [...file.warnings, ...drawn.warnings, ...(out.warnings ?? [])], ...(backend === undefined ? {} : { backend }) };
}
