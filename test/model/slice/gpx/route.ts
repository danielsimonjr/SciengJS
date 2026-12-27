import { Buffer } from "node:buffer";
import { limitError, stageError } from "../../../../src/errors.ts";
import { LIMITS } from "../../../../src/limits.ts";
import { addPosition, addSpan, finishMap, newCounts, rangeMessage } from "../../../../src/geojson/collect.ts";
import { drawMap } from "../../../../src/geojson/draw.ts";
import { readGpx } from "../../../../src/geojson/gpx.ts";
import {
  GEOMETRY_TYPES, MAX_FEATURES, MAX_LINE_POSITIONS, MAX_POSITIONS, type GeoData, type GeoFeature, type GeoShape,
} from "../../../../src/geojson/reader.ts";
import { readMapOptions, type GeoJsonSvg } from "../../../../src/geojson/render.ts";
import { modelDigest } from "../../../../src/model/digest.ts";
import { fields, invalid, list, text } from "../../../../src/model/fields.ts";
import { writeModelJson } from "../../../../src/model/json.ts";
import { numberValue, readNumber } from "../../../../src/model/numbers.ts";
import { readModel, type Checked, type Element } from "../../../../src/model/reader.ts";
import { FORBIDDEN_CHAR_WARNING, holdsForbiddenChar, sanitizeSvg } from "../../../../src/svg/safe.ts";
import { registry, sourceTree } from "./source.ts";

export { registry };
const version = { version: "0.1", minVersion: "0.1" };
const omissions = {
  metadataName: "metadata name", metadataLink: "metadata link", metadataTime: "metadata time",
  metadataBounds: "metadata bounds", extensions: "extensions", routePointName: "route point name",
};
type Omission = keyof typeof omissions;

function coordinates(node: Element): [number, number] {
  const a = fields(node.props?.coordinates, ["dtype", "dims", "shape", "values", "unit"]);
  const dims = list(a.dims), sizes = list(a.shape);
  if (a.unit !== "deg" || dims[0] !== "_point" || dims[1] !== "_lonLat" ||
      sizes.length !== 2 || sizes[0] !== 1 || sizes[1] !== 2) invalid("invalid GPX coordinate array");
  const values = list(a.values);
  const lon = Number(readNumber("float64", values[0]));
  const lat = Number(readNumber("float64", values[1]));
  if (rangeMessage(lon, lat)) invalid("GPX coordinate outside its range");
  return [lon, lat];
}

// Keep the segment and point indices even when earlier points lack an elevation.
// The profile is independent of the 2D projection and never interpolates gaps.
export function elevationProfile(root: Element) {
  const samples: {
    name?: string; segment: number; point: number; longitude: number; latitude: number;
    time?: string; line?: number; metres: number;
  }[] = [];
  for (const feature of root.children ?? []) {
    const name = feature.props?.name;
    const segments = feature.type === "gpx:track" ? feature.children ?? [] : [feature];
    for (const [segment, item] of segments.entries()) {
      const points = item.type === "gpx:waypoint" ? [item] : item.children ?? [];
      for (const [point, node] of points.entries()) {
        const height = node.props?.elevation;
        if (height === undefined) continue;
        const { value, unit } = fields(height);
        if (unit !== "m" || typeof value !== "number" || !Number.isFinite(value)) invalid("expected elevation in metres");
        const [longitude, latitude] = coordinates(node);
        const time = node.props?.time;
        const line = node.position === undefined ? undefined : Number(fields(fields(node.position).start).line);
        samples.push({ name: name === undefined ? undefined : text(name).trim(), segment, point, longitude, latitude,
          time: time === undefined ? undefined : text(time), line, metres: value });
      }
    }
  }
  return samples;
}

// All source values survive the read. The flat map omits some of them. Build
// warnings from the current geometry and fixed templates, never from loss text.
export function lower(root: Element) {
  const counts = newCounts();
  const features: GeoFeature[] = [];
  const ignored = new Map<Omission, number>();
  const omit = (key: Omission) => ignored.set(key, (ignored.get(key) ?? 0) + 1);
  let short = 0;
  let dropped = 0;
  function point(node: Element, flat: number[]) {
    const p = fields(node.props);
    if (p.time !== undefined || p.elevation !== undefined) dropped++;
    if (node.type === "gpx:routePoint" && p.name !== undefined) omit("routePointName");
    for (const item of node.children ?? []) {
      if (item.type === "gpx:extensions") omit("extensions");
      else if (item.type !== "gpx:link") invalid("invalid GPX point child");
    }
    const [lon, lat] = coordinates(node);
    addPosition(counts, lon, lat, flat);
    counts.positions++;
  }
  function line(owner: Element, shapes: GeoShape[]) {
    const points = owner.children ?? [];
    if (points.length > MAX_LINE_POSITIONS) throw stageError("unregistered", "too many GPX line positions");
    const flat: number[] = [];
    const saved = { ...counts };
    for (const p of points) {
      if (p.type !== (owner.type === "gpx:route" ? "gpx:routePoint" : "gpx:trackPoint")) invalid("invalid GPX point");
      point(p, flat);
    }
    if (points.length < 2) {
      // A single point still has checked coordinates but cannot affect the map bounds.
      Object.assign(counts, saved);
      short++;
      return;
    }
    addSpan(counts, flat);
    shapes.push({ kind: "line", rings: [flat] });
  }
  for (const node of root.children ?? []) {
    if (node.type === "gpx:metadata") {
      for (const item of node.children ?? []) {
        if (item.type === "gpx:metadataName") omit("metadataName");
        else if (item.type === "gpx:metadataTime") omit("metadataTime");
        else if (item.type === "gpx:link") omit("metadataLink");
        else if (item.type === "gpx:bounds") omit("metadataBounds");
        else invalid("invalid GPX metadata");
      }
      continue;
    }
    if (node.type === "gpx:extensions") {
      omit("extensions");
      continue;
    }
    if (features.length >= MAX_FEATURES) throw stageError("unregistered", "too many GPX features");
    const name = node.props?.name === undefined ? "" : text(node.props.name).trim();
    const shapes: GeoShape[] = [];
    if (node.type === "gpx:waypoint") {
      const flat: number[] = [];
      point(node, flat);
      shapes.push({ kind: "point", rings: [flat] });
      counts.geometries.Point++;
    } else if (node.type === "gpx:track") {
      for (const segment of node.children ?? []) {
        if (segment.type !== "gpx:segment") invalid("invalid GPX segment");
        line(segment, shapes);
      }
      counts.geometries.MultiLineString++;
    } else if (node.type === "gpx:route") {
      line(node, shapes);
      counts.geometries.LineString += shapes.length;
    } else invalid("invalid GPX feature");
    if (counts.positions > MAX_POSITIONS) throw stageError("unregistered", "too many GPX positions");
    features.push({ properties: name ? { name } : null, shapes });
  }
  const losses: object[] = [];
  const warnings: string[] = [];
  function loss(code: string, count: number, message: string) {
    losses.push({ code: "gpx:" + code, kind: "loss", stage: "lower", level: "map", count,
      path: { id: "#root" }, detail: { target: "map" } });
    warnings.push(message);
  }
  if (short) loss("shortLine", short, `routes and track segments with fewer than two points: ${short}; such a line draws nothing`);
  if (dropped) loss("elevationOrTime", dropped, `points with an elevation or a time: ${dropped}; the reader drops each elevation and each time`);
  for (const [code, count] of ignored) loss(code, count, `the reader ignores ${omissions[code]} (${count} in the file)`);
  return { data: finishMap(features, counts, warnings), losses };
}

function summary(data: GeoData) {
  const { bounds: b, features, geometries, positions } = data;
  const geometryCounts = {
    dtype: "int32", shape: [GEOMETRY_TYPES.length], dims: ["_geometry"], values: GEOMETRY_TYPES.map(t => geometries[t]),
  };
  const bounds = b && {
    dtype: "float64", shape: [2, 2], dims: ["_corner", "_lonLat"], unit: "deg",
    values: [b.west, b.south, b.east, b.north].map(v => numberValue("float64", v)),
  };
  return { features: features.length, positions, geometryCounts, ...(bounds && { bounds }) };
}

export function inspectGpx(source: string) {
  const bytes = Buffer.byteLength(source);
  if (bytes > LIMITS.maxSourceBytes.default) throw limitError("maxSourceBytes", "GPX source too large");
  const native = readGpx(source);
  const { root, coverage } = sourceTree(source);
  root.id = "#root";
  const doc = {
    scieng: version, source: { type: "gpx", bytes }, positionEncoding: "utf16", root,
    vocabularies: Object.fromEntries(["gpx", "unit", "geom"].map(id => [id, { id, ...version, required: true }])),
  };
  const checked = readModel(writeModelJson(doc), {}, registry);
  const digest = modelDigest(checked);
  if (!digest) invalid("GPX meaning has no digest");
  const { data, losses } = lower(checked.model.root);
  if (writeModelJson(data.warnings) !== writeModelJson(native.warnings)) invalid("unaccounted GPX warning");
  const node = { type: "geom:geography", id: "map", props: summary(native), from: [{ id: "#root" }] };
  const levels = [{ name: "meaning", origin: "lowering", digest, node }];
  const wire = writeModelJson({ ...doc, root: { ...root, levels }, losses });
  readModel(wire, {}, registry);
  return { wire, coverage };
}

export function gpxToModel(source: string): string {
  return inspectGpx(source).wire;
}

export function mapFromChecked(checked: Checked): GeoData {
  const { model, warnings } = checked;
  const { root } = model;
  if (warnings.length || root.type !== "gpx:document" || root.id !== "#root" || model.vocabularies?.gpx?.id !== "gpx") {
    invalid("expected a resolved GPX document");
  }
  // Rebuild geometry after hand edits. Only a current summary must agree with it.
  const { data } = lower(root);
  const level = fields(root.levels?.[0]);
  const node = fields(level.node);
  if (root.levels?.length !== 1 || level.origin !== "lowering" || node.type !== "geom:geography" || node.id !== "map" ||
      fields(list(node.from)[0]).id !== "#root") invalid("invalid GPX map level");
  if (level.digest === modelDigest(checked) && writeModelJson(node.props) !== writeModelJson(summary(data))) {
    invalid("GPX summary differs from its features");
  }
  return data;
}

export function modelToMap(wire: string): GeoData {
  return mapFromChecked(readModel(wire, {}, registry));
}

export function modelToSvg(wire: string, options: Record<string, unknown> = {}): GeoJsonSvg {
  const drawing = drawMap(modelToMap(wire), readMapOptions(options));
  const clean = sanitizeSvg(drawing.svg);
  const warnings = [...drawing.warnings, ...clean.warnings];
  if (holdsForbiddenChar(drawing.labels) && !warnings.includes(FORBIDDEN_CHAR_WARNING)) warnings.push(FORBIDDEN_CHAR_WARNING);
  return { svg: clean.svg, width: drawing.width, height: drawing.height, warnings };
}
