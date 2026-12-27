/**
 * The mapper of a GPX 1.1 source of the design section "WKT and GPX". The strict XML reader reads the text, so a
 * DOCTYPE and an entity reject. The mapper reads the waypoints, the routes and the tracks into the model of the
 * GeoJSON reader. The mapper follows no address of the source, and it ignores each element that it does not know.
 * The map has no place for the elevation and the time of a point, so the mapper drops them with one warning.
 */
import { omittedElements } from "../xml/omissions.ts";
import { stageError, type ErrorLimit } from "../errors.ts";
import { readXml, xmlAttribute, xmlPosition, type XmlElement } from "../xml/strict.ts";
import { addPosition, addSpan, finishMap, newCounts, rangeMessage } from "./collect.ts";
import { MAX_FEATURES, MAX_LINE_POSITIONS, MAX_POSITIONS, type GeoData, type GeoFeature, type GeoShape } from "./reader.ts";

/** The namespace of the elements of GPX 1.1. */
export const GPX_NAMESPACE = "http://www.topografix.com/GPX/1/1";
/** The namespace of the elements of GPX 1.0. The mapper does not read that version. */
const GPX_1_0_NAMESPACE = "http://www.topografix.com/GPX/1/0";
/** The most elements of a GPX source. One track point can hold many child elements. */
export const MAX_GPX_ELEMENTS = 200000;
/** A decimal number of XML Schema: an optional sign and digits with an optional decimal point. */
const DECIMAL = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/;

/**
 * Reads one GPX 1.1 source. A root that is not `gpx` and a bad `lat` or `lon` reject with E_INPUT, a GPX 1.0 root
 * with E_UNSUPPORTED, and a limit with E_LIMIT. Each error has the line and the column of its element.
 */
export function readGpx(source: string): GeoData {
  const document = readXml(source, { maxElements: MAX_GPX_ELEMENTS });
  const root = document.root;
  const fail = (element: XmlElement, code: "E_INPUT" | "E_UNSUPPORTED" | ErrorLimit, message: string): never => {
    const position = xmlPosition(source, element.offset);
    throw stageError(code, `line ${position.line}: ${message}`, position);
  };
  const isGpx = (element: XmlElement, local: string): boolean => element.namespace === GPX_NAMESPACE && element.local === local;
  if (!isGpx(root, "gpx")) {
    if (root.namespace === GPX_1_0_NAMESPACE && root.local === "gpx") fail(root, "E_UNSUPPORTED", "the source is GPX 1.0; the reader takes GPX 1.1 only");
    fail(root, "E_INPUT", `the root element must be gpx in the namespace ${GPX_NAMESPACE}`);
  }

  const counts = newCounts();
  /** The number of the routes and the track segments with fewer than two points. */
  let short = 0;
  /** The number of the points with an elevation or a time. The map has no place for them. */
  let dropped = 0;

  /** Reads the attributes `lat` and `lon` of one point: the longitude first. */
  const readPoint = (element: XmlElement): [number, number] => {
    const lat = xmlAttribute(element, "lat");
    const lon = xmlAttribute(element, "lon");
    if (lat === undefined || lon === undefined) return fail(element, "E_INPUT", `the element ${element.local} needs the attributes lat and lon`);
    if (!DECIMAL.test(lat)) fail(element, "E_INPUT", `the attribute lat of the element ${element.local} must be a decimal number`);
    if (!DECIMAL.test(lon)) fail(element, "E_INPUT", `the attribute lon of the element ${element.local} must be a decimal number`);
    if (element.children.some((child) => isGpx(child, "ele") || isGpx(child, "time"))) dropped += 1;
    const position: [number, number] = [Number(lon), Number(lat)];
    const range = rangeMessage(position[0], position[1]);
    if (range !== undefined) fail(element, "E_INPUT", range);
    return position;
  };

  /** Reads the points with the name `local` of one route or of one track segment into a line. */
  const readLine = (owner: XmlElement, local: string, shapes: GeoShape[]): boolean => {
    const points = owner.children.filter((child) => isGpx(child, local));
    if (points.length > MAX_LINE_POSITIONS) {
      fail(owner, "unregistered", `a route or a track segment has ${points.length} points; the limit is ${MAX_LINE_POSITIONS}`);
    }
    if (points.length < 2) {
      for (const point of points) readPoint(point);
      short += 1;
      return false;
    }
    if (counts.positions + points.length > MAX_POSITIONS) fail(owner, "unregistered", `the source has more than ${MAX_POSITIONS} points`);
    counts.positions += points.length;
    const flat: number[] = [];
    for (const point of points) {
      const [lon, lat] = readPoint(point);
      addPosition(counts, lon, lat, flat);
    }
    addSpan(counts, flat);
    shapes.push({ kind: "line", rings: [flat] });
    return true;
  };

  const features: GeoFeature[] = [];
  for (const child of root.children) {
    if (!isGpx(child, "wpt") && !isGpx(child, "rte") && !isGpx(child, "trk")) continue;
    if (features.length >= MAX_FEATURES) fail(child, "unregistered", `the source has more than ${MAX_FEATURES} waypoints, routes and tracks`);
    const shapes: GeoShape[] = [];
    if (child.local === "wpt") {
      if (counts.positions >= MAX_POSITIONS) fail(child, "unregistered", `the source has more than ${MAX_POSITIONS} points`);
      const [lon, lat] = readPoint(child);
      counts.positions += 1;
      const flat: number[] = [];
      addPosition(counts, lon, lat, flat);
      shapes.push({ kind: "point", rings: [flat] });
      counts.geometries.Point += 1;
    } else if (child.local === "rte") {
      if (readLine(child, "rtept", shapes)) counts.geometries.LineString += 1;
    } else {
      for (const segment of child.children) {
        if (isGpx(segment, "trkseg")) readLine(segment, "trkpt", shapes);
      }
      counts.geometries.MultiLineString += 1;
    }
    const name = child.children.find((item) => isGpx(item, "name"))?.text.trim() ?? "";
    features.push({ properties: name === "" ? null : { name }, shapes });
  }
  const more = short > 0 ? [`routes and track segments with fewer than two points: ${short}; such a line draws nothing`] : [];
  if (dropped > 0) more.push(`points with an elevation or a time: ${dropped}; the reader drops each elevation and each time`);
  more.push(...omittedElements(root, ({ local }, parent) => {
    if (parent.local === "metadata" && ["name", "link", "time", "bounds"].includes(local)) return "metadata " + local;
    if (parent.local === "rtept" && local === "name") return "route point name";
    return local === "extensions" ? local : undefined;
  }));
  const data = finishMap(features, counts, more);
  data.warnings.unshift(...document.warnings);
  return data;
}
