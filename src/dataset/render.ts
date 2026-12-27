import { browserPathOf, isImageFormat, readQuality } from "../browser/input.ts";
import { RenderError } from "../errors.ts";
import { checkImageMemory } from "../fits/image.ts";
import { writeRgbPng } from "../fits/png.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";

/** One numeric array in file order. The value function gives NaN for a missing value. */
export interface DatasetVariable {
  name: string;
  shape: number[];
  dimensions?: string[] | undefined;
  units?: string | undefined;
  longName?: string | undefined;
  value: (flatIndex: number) => number;
}

/** The most points of one plot. */
const MAX_POINTS = 100000;

const input = (message: string): RenderError => new RenderError("E_INPUT", message);

/** The axis title of a variable. */
function label(variable: DatasetVariable): string {
  const name = variable.longName || variable.name;
  return variable.units ? `${name} (${variable.units})` : name;
}

/** The first variable that is not a coordinate. A file with only coordinates uses its first vector. */
function choose(variables: DatasetVariable[], name: unknown): DatasetVariable {
  if (name !== undefined) {
    const variable = variables.find((item) => item.name === name);
    if (!variable) throw input("the option variable must name a numeric variable in the file");
    return variable;
  }
  const arrays = variables.filter((item) => item.shape.length > 0 && item.shape.every((n) => n > 0));
  const variable = arrays.find((item) => item.shape.length !== 1 || item.name !== item.dimensions?.[0]) ?? arrays[0];
  if (!variable) throw input("the file holds no numeric array with values");
  return variable;
}

/** Writes a plane as a linear colour map from blue through green to red. Missing pixels are black. */
async function imageOf(request: WorkerJob["request"], variable: DatasetVariable, width: number, height: number, offset: number, warnings: string[]): Promise<BackendOutput> {
  checkImageMemory(width, height, request.settings.maxMemoryMb);
  const values = new Float64Array(width * height);
  let low = Infinity;
  let high = -Infinity;
  let missing = 0;
  for (let i = 0; i < values.length; i++) {
    const value = variable.value(offset + i);
    values[i] = value;
    if (!Number.isFinite(value)) missing++;
    else {
      low = Math.min(low, value);
      high = Math.max(high, value);
    }
  }
  if (missing) warnings.push(`the image draws ${missing} missing pixel(s) black`);
  const rgb = new Uint8Array(3 * values.length);
  const scale = Math.max(Math.abs(high), Math.abs(low)) || 1;
  for (let i = 0; i < values.length; i++) {
    const value = values[i]!;
    if (!Number.isFinite(value)) continue;
    const t = high === low ? 0.5 : (value / scale - low / scale) / (high / scale - low / scale);
    rgb[i * 3] = Math.round(255 * Math.max(0, 2 * t - 1));
    rgb[i * 3 + 1] = Math.round(255 * (1 - Math.abs(2 * t - 1)));
    rgb[i * 3 + 2] = Math.round(255 * Math.max(0, 1 - 2 * t));
  }
  const png = writeRgbPng(width, height, rgb);
  if (!isImageFormat(request.format)) return { bytes: png, warnings };
  const { pngInSvg } = await import("../fits/backend-image.ts");
  const { sanitizeSvg } = await import("../svg/safe.ts");
  const { drawSvgToImage } = await import("../mermaid/browser.ts");
  const clean = sanitizeSvg(pngInSvg(png, width, height));
  const drawn = await drawSvgToImage(clean.svg, { format: request.format, quality: readQuality(request.options), scale: 1 }, request.settings);
  return { bytes: drawn.bytes, warnings: [...warnings, ...clean.warnings, ...drawn.warnings] };
}

/** Selects one row or plane of a numeric array and draws it with the plot or image stage. */
export async function renderDataset(request: WorkerJob["request"], variables: DatasetVariable[], warnings: string[]): Promise<BackendOutput> {
  const { options, format } = request;
  for (const key of Object.keys(options)) {
    if (key === "quality" && isImageFormat(format)) continue;
    if (!["variable", "x", "slice"].includes(key)) throw input(`${request.type} takes no option ${key}`);
  }
  const variable = choose(variables, options.variable);
  const shape = variable.shape;
  const width = shape.at(-1);
  if (width === undefined || !shape.every((n) => Number.isSafeInteger(n) && n > 0)) throw input("the variable must be a nonempty array");
  const image = shape.length >= 2 && (format === "png" || isImageFormat(format));
  const slice = options.slice === undefined ? 0 : options.slice;
  const count = shape.slice(0, image ? -2 : -1).reduce((n, size) => n * size, 1);
  if (typeof slice !== "number" || !Number.isSafeInteger(slice) || slice < 0 || slice >= count) throw input(`slice must be an integer from 0 to ${count - 1}`);
  if (image) {
    if (options.x !== undefined) throw input("an image takes no option x");
    if (isImageFormat(format)) {
      readQuality(options);
      browserPathOf(request.settings.browser);
    }
    const height = shape.at(-2)!;
    return imageOf(request, variable, width, height, slice * width * height, [...warnings]);
  }
  // A model can also export the line plot of a vector. Native image requests still require a plane.
  if (isImageFormat(format) && !request.fromModel) throw input("a webp or jpeg image needs at least two dimensions");
  if (width > MAX_POINTS) throw new RenderError("E_LIMIT", `a plot holds at most ${MAX_POINTS} points`, { limit: "unregistered" });
  const coordinate = options.x === undefined ? variable.dimensions?.at(-1) : options.x;
  const axis = variables.find((item) => item.name === coordinate && item.shape.length === 1 && item.shape[0] === width);
  if (!axis && options.x !== undefined) throw input("the option x must name a vector of the same length as the row");
  const x: number[] = [];
  const y: number[] = [];
  for (let i = 0; i < width; i++) {
    const a = axis ? axis.value(i) : i;
    const b = variable.value(slice * width + i);
    if (Number.isFinite(a) && Number.isFinite(b)) {
      x.push(a);
      y.push(b);
    }
  }
  if (!x.length) throw input("the row has no finite point");
  const figure = {
    data: [{ type: "scatter", mode: "lines+markers", name: variable.name, x, y }],
    layout: { xaxis: { title: { text: axis ? label(axis) : "index" } }, yaxis: { title: { text: label(variable) } } },
  };
  const backend = format === "svg" ? await import("../plot/backend-svg.ts")
    : format === "png" ? await import("../plot/backend-png.ts")
    : isImageFormat(format) ? await import("../browser/backend-svg-image.ts")
    : format === "pdf" ? await import("../plot/backend-pdf.ts")
    : await import("../plot/backend-html.ts");
  const plotOptions = isImageFormat(format) ? { quality: options.quality } : {};
  const out = await backend.render({ ...request, type: "plot", source: JSON.stringify(figure), options: plotOptions });
  const omitted = width - x.length;
  return { ...out, warnings: [...warnings, ...(omitted ? [`the plot omits ${omitted} missing point(s)`] : []), ...(out.warnings ?? [])] };
}
