import { instance } from "@viz-js/viz";
import { scanModelDotNesting } from "../../../../src/graph/dot-nesting.ts";
import { stripImageAttributes } from "../../../../src/graph/image.ts";
import { modelDigest } from "../../../../src/model/digest.ts";
import { writeModelJson } from "../../../../src/model/json.ts";
import { makeId } from "../../../../src/model/names.ts";
import { readModel, type Element, type Model } from "../../../../src/model/reader.ts";
import type { Vocabulary } from "../../../../src/model/vocabulary.ts";
import { escapeXml, sanitizeSvg, xmlSafe } from "../../../../src/svg/safe.ts";
import { registry, writeDot } from "../dot/route.ts";

const primitives = ["ink:ellipse", "ink:polygon", "ink:bezier", "ink:label"];
export const ink: Vocabulary = {
  name: "ink",
  kinds: {
    picture: { props: { title: "text", width: "number", height: "number" }, children: ["ink:node", "ink:edge"] },
    node: { props: { title: "text" }, children: primitives },
    edge: { props: { title: "text" }, children: primitives },
    ellipse: { props: { cx: "number", cy: "number", rx: "number", ry: "number" } },
    polygon: { props: { points: "array:float64", filled: "bool" } },
    bezier: { props: { points: "array:float64", dashed: "bool" } },
    label: { props: { text: "text", x: "number", y: "number", size: "number" } },
  },
};

type Op =
  | { op: "e"; rect: number[] }
  | { op: "T"; pt: number[]; text: string; align: string }
  | { op: "F"; size: number; face: string }
  | { op: "S"; style: string }
  | { op: "c" | "C"; color: string }
  | { op: "p" | "P" | "b"; points: number[][] };
interface Paint { _draw_: Op[]; _hdraw_?: Op[]; _ldraw_?: Op[] }
interface Layout {
  name: string;
  bb: string;
  directed: boolean;
  objects: (Paint & { name: string })[];
  edges: (Paint & { tail: number; head: number })[];
}

function check(condition: unknown): asserts condition {
  if (!condition) throw new Error("unsupported or stale graph drawing");
}

function shapes(item: Paint, parentId: string, sourceId: string) {
  const children: Element[] = [];
  let dashed = false, size = 0;
  function add(type: string, props: Record<string, unknown>) {
    const index = children.filter(child => child.type === type).length;
    children.push({ type, id: makeId({ parentId, kind: type, index }), from: [{ id: sourceId }], props });
  }
  for (const op of [...item._draw_, ...item._hdraw_ ?? [], ...item._ldraw_ ?? []]) {
    switch (op.op) {
      case "c": case "C":
        check(op.color === "#000000");
        break;
      case "S":
        check(op.style === "solid" || op.style === "dashed");
        dashed = op.style === "dashed";
        break;
      case "F":
        check(op.face === "Times-Roman");
        size = op.size;
        break;
      case "T":
        check(size > 0 && op.align === "c");
        add("ink:label", { x: op.pt[0], y: op.pt[1], text: op.text, size });
        break;
      case "e": {
        const [cx, cy, rx, ry] = op.rect;
        add("ink:ellipse", { cx, cy, rx, ry });
        break;
      }
      case "b": case "P": case "p": {
        const points = { dtype: "float64", shape: [op.points.length, 2], dims: ["_point", "_xy"], values: op.points.flat() };
        if (op.op === "b") add("ink:bezier", { points, dashed });
        else add("ink:polygon", { points, filled: op.op === "P" });
        break;
      }
      default: check(false);
    }
  }
  return children;
}

export async function lowerDrawing(input: Model): Promise<Model> {
  const checked = readModel(writeModelJson(input), {}, registry);
  const { model } = checked;
  const digest = modelDigest(checked);
  check(digest && !model.root.levels && model.root.id === "#root");
  const { source } = stripImageAttributes(xmlSafe(writeDot(model)));
  scanModelDotNesting(source);
  const graph = (await instance()).renderJSON(source) as Layout;
  check(graph.directed);
  const [left, bottom, width, height] = graph.bb.split(",").map(Number);
  check(left === 0 && bottom === 0);
  const id = makeId({ parentId: model.root.id, kind: "ink:picture", level: 0, index: 0 });
  const children: Element[] = [];
  const nodes = graph.objects.map(object => {
    const node = model.root.children?.find(item => item.type === "dot:node" && item.key === object.name);
    check(node?.id);
    return node.id;
  });
  const remaining = new Set(model.root.children?.filter(item => item.type === "dot:edge"));
  function paint(type: string, title: string, item: Paint, sourceId: string) {
    const index = children.filter(child => child.type === type).length;
    const group = makeId({ parentId: id, kind: type, index });
    children.push({ type, id: group, props: { title }, from: [{ id: sourceId }], children: shapes(item, group, sourceId) });
  }
  // Graphviz paints each edge once both endpoints have been drawn.
  for (const [i, object] of graph.objects.entries()) {
    paint("ink:node", object.name, object, nodes[i]);
    for (const edge of graph.edges) {
      if (Math.max(edge.tail, edge.head) !== i) continue;
      const source = [...remaining].find(item => item.ends?.some(end => end.role === "tail" && end.ref === nodes[edge.tail])
        && item.ends.some(end => end.role === "head" && end.ref === nodes[edge.head]));
      check(source?.id);
      remaining.delete(source);
      paint("ink:edge", graph.objects[edge.tail].name + "->" + graph.objects[edge.head].name, edge, source.id);
    }
  }
  check(!remaining.size);
  const node = { type: "ink:picture", id, props: { title: graph.name, width, height }, from: [{ id: model.root.id }], children };
  const level = { name: "drawing", origin: "lowering", digest, node };
  const vocabularies = { ...model.vocabularies, ink: { id: "ink", version: "0.1", minVersion: "0.1", required: true } };
  const doc = { ...model, vocabularies, root: { ...model.root, levels: [level] } };
  return readModel(writeModelJson(doc), {}, { ...registry, ink }).model;
}

function title(value: unknown) {
  check(typeof value === "string");
  return "<title>" + escapeXml(value).replaceAll("-", "&#45;") + "</title>";
}

// The writer consumes only checked drawing primitives. Graphviz coordinates increase upward.
function shapeSvg(item: Element) {
  const props = item.props;
  check(props);
  const number = (key: string) => {
    const value = props[key];
    check(typeof value === "number");
    return value;
  };
  if (item.type === "ink:ellipse") {
    return `<ellipse fill="none" stroke="black" cx="${number("cx")}" cy="${-number("cy")}" rx="${number("rx")}" ry="${number("ry")}"/>`;
  }
  if (item.type === "ink:label") {
    check(typeof props.text === "string");
    return `<text xml:space="preserve" text-anchor="middle" x="${number("x")}" y="${-number("y")}" font-family="Times,serif" font-size="${number("size")}">${escapeXml(props.text)}</text>`;
  }
  const points = props.points as { values: number[]; shape: number[] };
  check(points && points.shape.length === 2 && points.shape[1] === 2 && points.values);
  const pairs = [];
  for (let i = 0; i < points.values.length; i += 2) pairs.push(points.values[i] + "," + -points.values[i + 1]);
  if (item.type === "ink:polygon") {
    check(pairs.length >= 3);
    return `<polygon fill="${props.filled ? "black" : "none"}" stroke="black" points="${pairs.join(" ")} ${pairs[0]}"/>`;
  }
  check(item.type === "ink:bezier" && pairs.length >= 4 && pairs.length % 3 === 1);
  const dash = props.dashed ? ' stroke-dasharray="5,2"' : "";
  return `<path fill="none" stroke="black"${dash} d="M${pairs[0]}C${pairs.slice(1).join(" ")}"/>`;
}

export function drawingSvg(input: Model): string {
  return paintDrawing(checkedDrawing(input));
}

export function checkedDrawing(input: Model) {
  const checked = readModel(writeModelJson(input), {}, { ...registry, ink });
  const digest = modelDigest(checked);
  check(!checked.warnings.length && digest);
  return { model: checked.model, digest };
}

function sourceId(item: Element) {
  const from = item.from;
  check(Array.isArray(from) && from.length === 1 && typeof from[0].id === "string");
  return from[0].id as string;
}

export function paintDrawing({ model, digest }: ReturnType<typeof checkedDrawing>): string {
  const level = model.root.levels?.find(l => l.name === "drawing" && l.origin === "lowering"
    && "digest" in l && l.digest === digest);
  check(level);
  const picture = level.node;
  check(picture.type === "ink:picture" && picture.props && sourceId(picture) === model.root.id);
  const sources = new Map((model.root.children ?? []).filter(n => n.type === "dot:node" || n.type === "dot:edge")
    .map(n => [n.id, n]));
  const seen = new Set<string>();
  const { width, height } = picture.props;
  check(typeof width === "number" && typeof height === "number");
  const w = Math.round(width + 8), h = Math.round(height + 8);
  const x = Number((width + 4).toFixed(2)), y = Number((height + 4).toFixed(2));
  const body = [
    `<svg width="${w}pt" height="${h}pt" viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">`,
    `<g id="graph0" class="graph" transform="scale(1 1) rotate(0) translate(4 ${y})">`,
    title(picture.props.title),
    `<polygon fill="white" stroke="none" points="-4,4 -4,${-y} ${x},${-y} ${x},4 -4,4"/>`,
  ];
  for (const [index, group] of (picture.children ?? []).entries()) {
    check(group.type === "ink:node" || group.type === "ink:edge");
    const kind = group.type === "ink:node" ? "node" : "edge";
    const id = sourceId(group);
    const source = sources.get(id);
    check(!seen.has(id) && source?.type === "dot:" + kind);
    seen.add(id);
    function endpoint(role: string) {
      const ref = source?.ends?.find(e => e.role === role)?.ref;
      check(typeof ref === "string");
      const node = sources.get(ref);
      check(node?.type === "dot:node" && typeof node.key === "string");
      return node.key;
    }
    const name = kind === "node" ? source.key : endpoint("tail") + "->" + endpoint("head");
    check(name === group.props?.title);
    body.push(`<g id="group${index}" class="${kind}">`, title(name));
    for (const item of group.children ?? []) {
      check(sourceId(item) === id);
      body.push(shapeSvg(item));
    }
    body.push("</g>");
  }
  check(seen.size === sources.size);
  body.push("</g></svg>");
  return sanitizeSvg(body.join("\n")).svg;
}
