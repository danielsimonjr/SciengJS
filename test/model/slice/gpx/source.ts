import { Buffer } from "node:buffer";
import { GPX_NAMESPACE, MAX_GPX_ELEMENTS } from "../../../../src/geojson/gpx.ts";
import { invalid, unsupported, type Fields } from "../../../../src/model/fields.ts";
import { numberValue } from "../../../../src/model/numbers.ts";
import type { Element } from "../../../../src/model/reader.ts";
import type { Vocabulary } from "../../../../src/model/vocabulary.ts";
import { readXml, xmlLines, type XmlElement } from "../../../../src/xml/strict.ts";

const point = { name: "text", coordinates: "array:float64", elevation: "quantity:m", time: "text", symbol: "text", description: "text" };
const extra = ["gpx:link", "gpx:extensions"];
export const registry: Record<string, Vocabulary> = {
  gpx: {
    name: "gpx",
    kinds: {
      document: { props: { version: "text", creator: "text" }, children: [
        "gpx:metadata", "gpx:waypoint", "gpx:route", "gpx:track", "gpx:extensions",
      ] },
      metadata: { props: {}, children: ["gpx:metadataName", "gpx:link", "gpx:metadataTime", "gpx:bounds"] },
      metadataName: { props: { value: "text" } },
      metadataTime: { props: { value: "text" } },
      bounds: { props: { bounds: "array:float64" } },
      link: { props: { href: "text", text: "text" } },
      waypoint: { props: point, children: extra },
      route: { props: { name: "text", number: "int" }, children: ["gpx:routePoint"] },
      track: { props: { name: "text", activity: "text" }, children: ["gpx:segment"] },
      segment: { props: {}, children: ["gpx:trackPoint"] },
      routePoint: { props: point, children: extra },
      trackPoint: { props: point, children: extra },
      extensions: { props: {}, children: ["gpx:heartRate", "gpx:note"] },
      heartRate: { props: { bpm: "int" } },
      note: { props: { text: "text" } },
    },
  },
};

export type Span = { start: number; end: number } & ({ kind: "syntax" } | { kind: "typed"; pointer: string });

const kinds = new Map(Object.entries({
  gpx: "document", metadata: "metadata", name: "metadataName", time: "metadataTime", bounds: "bounds",
  link: "link", wpt: "waypoint", rte: "route", rtept: "routePoint", trk: "track", trkseg: "segment",
  trkpt: "trackPoint", extensions: "extensions",
}));
const props = new Map(Object.entries({
  name: "name", number: "number", type: "activity", ele: "elevation", time: "time", sym: "symbol", desc: "description", text: "text",
}));

function kind(element: XmlElement): string {
  const { namespace, local } = element;
  if (namespace === "urn:example:heart" && local === "hr") return "heartRate";
  if (namespace === "urn:example:note" && local === "note") return "note";
  if (namespace === GPX_NAMESPACE && kinds.has(local)) return kinds.get(local)!;
  return unsupported("element outside the GPX slice");
}

const decimal = (value: string) => {
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value) || !Number.isFinite(Number(value))) invalid("invalid GPX number");
  return Number(value);
};

// The strict reader supplies decoded values, namespaces and opening offsets. Walk
// only those verified tags. Unsupported syntax cannot hide an unaccounted field.
export function sourceTree(source: string) {
  const { root, warnings } = readXml(source, { maxElements: MAX_GPX_ELEMENTS });
  if (warnings.length || source.includes("<![CDATA[") || source.includes("<!--")) unsupported("XML outside the GPX slice");
  const coverage: Span[] = [];
  const nodes: Element[] = [];
  const offsets: number[] = [];
  let at = 0;
  let bytes = 0;
  function span(end: number, pointer?: string) {
    if (end < at || end > source.length) invalid("overlapping GPX spans");
    if (end === at) return;
    const start = bytes;
    bytes += Buffer.byteLength(source.slice(at, end));
    coverage.push(pointer ? { start, end: bytes, kind: "typed", pointer } : { start, end: bytes, kind: "syntax" });
    at = end;
  }

  // XML attributes may contain a quoted '>'. Use the actual quote delimiter.
  function opening(e: XmlElement, targets: Map<string, string>) {
    const attr = /\s+([^\s=/>]+)\s*=\s*(["'])(.*?)\2/sy;
    let pos = e.offset + 1 + e.name.length;
    for (;;) {
      attr.lastIndex = pos;
      const match = attr.exec(source);
      if (!match) break;
      pos = attr.lastIndex;
      const name = match[1];
      if (name === "xmlns" || name.startsWith("xmlns:")) continue;
      const target = targets.get(name);
      if (!target) unsupported("attribute outside the GPX slice");
      span(pos - 1 - match[3].length);
      span(pos - 1, target);
    }
    const close = /\s*(\/?)>/y;
    close.lastIndex = pos;
    const end = close.exec(source);
    if (!end) invalid("missing GPX opening tag");
    return end[1] ? undefined : close.lastIndex;
  }

  function leaf(e: XmlElement, pointer: string, start: number | undefined) {
    if (e.children.length) unsupported("nested GPX text");
    if (start !== undefined) {
      span(start);
      span(source.indexOf("<", start), pointer);
    }
    return e.text;
  }

  function visit(e: XmlElement, path: string): Element {
    const type = kind(e);
    const p: Fields = {};
    const node: Element = { type: "gpx:" + type, props: p };
    nodes.push(node);
    offsets.push(e.offset);
    span(e.offset + 1);
    span(e.offset + 1 + e.name.length, path + "/type");
    const targets = new Map<string, string>();
    const prefix = path + "/props/";
    const attrs = new Map(e.attributes.map(a => [a.name, a.value]));
    if (type === "document" || type === "link") {
      for (const name of type === "link" ? ["href"] : ["version", "creator"]) {
        targets.set(name, prefix + name);
        if (attrs.has(name)) p[name] = attrs.get(name);
      }
    }
    if (["waypoint", "routePoint", "trackPoint", "bounds"].includes(type)) {
      const key = type === "bounds" ? "bounds" : "coordinates";
      const names = key === "bounds" ? ["minlon", "minlat", "maxlon", "maxlat"] : ["lon", "lat"];
      const values = names.map((name, i) => {
        targets.set(name, prefix + key + "/values/" + i);
        return numberValue("float64", decimal(attrs.get(name) ?? ""));
      });
      p[key] = { dtype: "float64", shape: [values.length / 2, 2], dims: ["_point", "_lonLat"], unit: "deg", values };
    }
    const start = opening(e, targets);
    if (["metadataName", "metadataTime", "heartRate", "note"].includes(type)) {
      const name = type === "heartRate" ? "bpm" : type === "note" ? "text" : "value";
      const value = leaf(e, prefix + name, start);
      p[name] = type === "heartRate" ? decimal(value) : value;
    } else {
      if (e.text.trim()) unsupported("mixed GPX content");
      for (const child of e.children) {
        const key = child.namespace === GPX_NAMESPACE && type !== "metadata" ? props.get(child.local) : undefined;
        if (!key) {
          const children = node.children ??= [];
          children.push(visit(child, path + "/children/" + children.length));
          continue;
        }
        if (Object.hasOwn(p, key)) unsupported("duplicate GPX property");
        const pointer = prefix + key + (key === "elevation" ? "/value" : "");
        const value = leaf(child, pointer, opening(child, new Map()));
        p[key] = key === "elevation" ? { value: decimal(value), unit: "m" } : key === "number" ? decimal(value) : value;
      }
    }
    return node;
  }
  const document = visit(root, "/root");
  span(source.length);
  const lines = xmlLines(source, offsets);
  nodes.forEach((node, i) => { node.position = { start: { line: lines[i], offset: offsets[i] } }; });
  return { root: document, coverage };
}
