import { STRUCTURE_VERSION, type PlotAxis, type PlotStructure, type PlotTrace } from "../structure/types.ts";

type Rec = Record<string, unknown>;

/** The checked figure of the reader: the traces and the layout. */
export interface PlotFigure {
  data: Rec[];
  layout: Rec;
}

function rec(value: unknown): Rec {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Rec) : {};
}

/** The text of a string value. A value that is not a string, and an empty string, give undefined. */
function text(value: unknown): string | undefined {
  return typeof value === "string" && value !== "" ? value : undefined;
}

/** The layout key of an axis id: `x` gives `xaxis` and `y2` gives `yaxis2`. */
function axisKey(id: string): string {
  return `${id[0]}axis${id.slice(1)}`;
}

/** The axis id of a layout key: `xaxis` gives `x` and `yaxis2` gives `y2`. Another key gives undefined. */
function axisId(key: string): string | undefined {
  const match = /^([xy])axis(\d*)$/.exec(key);
  return match === null ? undefined : `${match[1]}${match[2]}`;
}

/** One axis of the output: its type, and the title and the range that the layout gives. */
function axisOf(id: string, layout: Rec): PlotAxis {
  const config = rec(layout[axisKey(id)]);
  const title = text(rec(config.title).text);
  const range = Array.isArray(config.range) && config.range.length === 2 ? ([config.range[0], config.range[1]] as [number, number]) : undefined;
  return { id, type: config.type === "log" ? "log" : "linear", ...(config.type === "date" ? { type: "date" as const } : {}), ...(title === undefined ? {} : { title }), ...(range === undefined ? {} : { range }) };
}

/**
 * The structure of a checked figure. A trace gives its type, its name and its mode when the source gives them, the
 * number of its points and the ids of its axes. The axis list holds each axis that a trace uses, in the order of the
 * traces, then each other axis of the layout. The output holds no computed range and no position.
 */
export function plotStructure(figure: PlotFigure, source: PlotStructure["source"]): PlotStructure {
  const ids: string[] = [];
  const use = (id: string): string => {
    if (!ids.includes(id)) ids.push(id);
    return id;
  };
  const traces: PlotTrace[] = figure.data.map((trace) => {
    const name = text(trace.name);
    const mode = text(trace.mode);
    const count = Array.isArray(trace.y) ? trace.y.length : Array.isArray(trace.x) ? trace.x.length : 0;
    const xaxis = use(text(trace.xaxis) ?? "x");
    const yaxis = use(text(trace.yaxis) ?? "y");
    return { type: "scatter", ...(name === undefined ? {} : { name }), ...(mode === undefined ? {} : { mode }), points: count, xaxis, yaxis };
  });
  for (const key of Object.keys(figure.layout)) {
    const id = axisId(key);
    if (id !== undefined) use(id);
  }
  const title = text(rec(figure.layout.title).text);
  return {
    schema: "plot",
    version: STRUCTURE_VERSION,
    source,
    ...(title === undefined ? {} : { title }),
    traces,
    axes: ids.map((id) => axisOf(id, figure.layout)),
  };
}
