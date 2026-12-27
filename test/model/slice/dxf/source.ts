import { recordReader, type DxfRecord } from "../../../../src/dxf/reader.ts";
import { fields, invalid, unsupported } from "../../../../src/model/fields.ts";
import type { Element, Model } from "../../../../src/model/reader.ts";

export type Span = { start: number; end: number } & ({ kind: "syntax" } | { kind: "typed"; pointer: string });
type Place = { node: Element; path: string };

const types = new Map(Object.entries({
  LAYER: "dxf:layer", BLOCK: "dxf:block", LINE: "draw:line",
  CIRCLE: "dxf:circle", LWPOLYLINE: "dxf:polyline", INSERT: "core:use",
}));

// Fixed groups map to the values produced by the native reader. Other groups
// below add typed metadata which the native SVG route does not retain.
const fixed: Record<string, Record<number, string>> = {
  LAYER: { 2: "key", 62: "props/colour" },
  BLOCK: { 2: "key", 10: "basePoint/0", 20: "basePoint/1" },
  LINE: { 10: "props/x1", 20: "props/y1", 11: "props/x2", 21: "props/y2" },
  CIRCLE: { 10: "props/cx", 20: "props/cy", 40: "props/radius" },
  LWPOLYLINE: { 90: "props/vertices/shape/0" },
  INSERT: { 10: "transform/3/value/0", 20: "transform/3/value/1", 41: "transform/0/value/0",
    42: "transform/0/value/1", 50: "transform/2/value" },
};
const grid = new Map([[70, "columns"], [71, "rows"], [44, "columnSpacing"], [45, "rowSpacing"]]);

function number(value: string) {
  if (!value.trim() || !Number.isFinite(Number(value))) invalid("expected a finite DXF number");
  return Number(value);
}

/** Enrich the private model before serialization. Never infer coverage for an unknown group. */
export function coverDxf(source: string, model: Model): Span[] {
  const children = model.root.children!;
  const layers = new Map<unknown, Place>();
  const definitions = new Map(children.filter(n => n.type === "dxf:block").map(n => [n.key, n.id]));
  const byLine = new Map<number, Place>();
  function index(nodes: Element[], path: string) {
    nodes.forEach((node, i) => {
      const place = { node, path: path + "/children/" + i };
      if (node.type === "dxf:layer") layers.set(node.key, place);
      else {
        const line = Number(fields(fields(node.position).start).line);
        // The first cell carries the shared parameters of an INSERT grid.
        if (!byLine.has(line)) byLine.set(line, place);
      }
      if (node.children) index(node.children, place.path);
    });
  }
  index(children, "/root");
  const targets = new Map<number, string | null>();
  function bind(line: number, path: string, expected: unknown) {
    const actual = path.slice(1).split("/").reduce<unknown>((v, k) => (v as Record<string, unknown>)[k], model);
    if (actual !== expected) invalid("DXF value differs at " + path);
    targets.set(line, path);
  }

  function section({ groups }: DxfRecord) {
    const [first] = groups;
    if (first?.code !== 2 || !["HEADER","TABLES","BLOCKS","ENTITIES"].includes(first.value)) unsupported("DXF section");
    targets.set(first.line, null);
    if (first.value !== "HEADER" && groups.length !== 1) unsupported("extra section data");
    for (let i = 1; i < groups.length; i += 2) {
      const key = groups[i], field = groups[i + 1];
      if (key.code !== 9 || !field) unsupported("DXF header");
      let value: number | string;
      if (key.value === "$ACADVER" && field.code === 1) value = field.value;
      else if (key.value === "$INSUNITS" && field.code === 70) value = number(field.value);
      else unsupported("DXF header variable");
      const path = "/root/children/" + children.length;
      children.push({ type: "dxf:header", key: key.value, props: { value } });
      bind(key.line, path + "/key", key.value);
      bind(field.line, path + "/props/value", value);
    }
  }

  let block: Place | undefined;
  const next = recordReader(source);
  let last = 0;
  for (let record = next(); record; record = next()) {
    const { line, type, groups } = record;
    targets.set(line, null);
    if (type === "EOF") { last = line; break; }
    if (type === "SECTION") { section(record); continue; }
    if (type === "ENDTAB" || type === "ENDSEC") continue;
    if (type === "TABLE") {
      if (groups[0]?.code !== 2 || groups[0].value !== "LAYER") unsupported("DXF table");
      targets.set(groups[0].line, null);
      if (groups[1]?.code === 70) {
        model.root.props!.layerCount = number(groups[1].value);
        bind(groups[1].line, "/root/props/layerCount", model.root.props!.layerCount);
      }
      continue;
    }
    if (type === "ENDBLK") {
      if (!block) invalid("DXF block end");
      if (groups[0]?.code === 8) {
        (block.node.props ??= {}).endLayer = groups[0].value;
        bind(groups[0].line, block.path + "/props/endLayer", groups[0].value);
      }
      block = undefined;
      continue;
    }
    const place = type === "LAYER" ? layers.get(groups.find(g => g.code === 2)?.value) : byLine.get(line);
    if (!place || !types.has(type)) unsupported("unmapped DXF record");
    if (type === "BLOCK") block = place;
    const { node, path } = place;
    bind(line, path + "/type", types.get(type));
    const seen = new Set<number>();
    let vertex = 0;
    for (const { code, value, line: at } of groups) {
      const pair = type === "LWPOLYLINE" && (code === 10 || code === 20);
      if (seen.has(code) && !pair) unsupported("duplicate DXF group");
      seen.add(code);
      const link = (suffix: string, expected: unknown) => bind(at, path + "/" + suffix, expected);
      const field = fixed[type][code];
      if (field) link(field, code === 2 ? value : number(value));
      else if (pair) {
        if (code !== (vertex % 2 ? 20 : 10)) invalid("unpaired polyline coordinate");
        link("props/vertices/values/" + vertex++, number(value));
      } else if (type === "LWPOLYLINE" && code === 70 && (value === "0" || value === "1")) {
        link("props/closed", value === "1");
      } else if (type === "INSERT" && code === 2) {
        const ref = node.ends![0].ref;
        if (definitions.get(value) !== ref) invalid("wrong block");
        link("ends/0/ref", ref);
      } else if (type === "INSERT" && grid.has(code)) {
        const key = "dxf:" + grid.get(code);
        const n = number(value);
        if ((code === 70 || code === 71) && (!Number.isInteger(n) || n < 1)) invalid("invalid DXF repeat");
        fields(node.data)[key] = n;
        link("data/" + key, n);
      } else if (code === 8 && type !== "LAYER") {
        if (type === "BLOCK") node.data = { "dxf:layer": value };
        link("data/dxf:layer", value);
      } else if (code === 62 && type !== "BLOCK") {
        if (type !== "INSERT" && number(value) === 0) link("props/color/byUse", true);
        else link("props/color", String(number(value)));
      } else if (code === 70 && (type === "BLOCK" || type === "LAYER")) {
        (node.props ??= {}).flags = number(value);
        link("props/flags", number(value));
      } else if (type === "LAYER" && code === 6) {
        node.props!.lineType = value;
        link("props/lineType", value);
      } else if ((code === 30 && ["BLOCK","CIRCLE","LINE","INSERT"].includes(type)) || (code === 31 && type === "LINE")) {
        if (number(value) !== 0) unsupported("nonplanar DXF coordinate");
        if (type === "BLOCK") {
          (node.basePoint as number[]).push(0);
          link("basePoint/2", 0);
        } else {
          const key = code === 31 ? "dxf:endZ" : "dxf:z";
          fields(node.data)[key] = 0;
          link("data/" + key, 0);
        }
      } else unsupported("unmapped DXF group " + code);
    }
  }

  // The record reader skips comments. Restore them directly from the line pairs.
  // A code line and each line terminator are syntax. A value needs an explicit binding.
  const coverage: Span[] = [];
  let offset = 0;
  function span(bytes: number, pointer?: string) {
    if (!bytes) return;
    const start = offset;
    offset += bytes;
    coverage.push(pointer ? { start, end: offset, kind: "typed", pointer } : { start, end: offset, kind: "syntax" });
  }
  const lines = source.match(/[^\n]*\n|[^\n]+$/g) ?? [];
  if (!last || last + 1 !== lines.length) unsupported("data beyond DXF end");
  for (let i = 0; i < lines.length; i += 2) {
    const line = i + 1;
    const value = lines[i + 1].replace(/\r?\n$/, "");
    if (lines[i].trim() === "999") {
      const pointer = "/root/children/" + children.length + "/props/text";
      children.push({ type: "core:comment", position: { start: { line } }, props: { text: value } });
      bind(line, pointer, value);
    }
    const pointer = targets.get(line);
    if (pointer === undefined) unsupported("unaccounted DXF data");
    span(Buffer.byteLength(lines[i]));
    span(Buffer.byteLength(value), pointer ?? undefined);
    span(lines[i + 1].length - value.length);
  }
  return coverage;
}
