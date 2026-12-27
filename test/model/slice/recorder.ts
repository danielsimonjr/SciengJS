import { readFileSync } from "node:fs";
import { modelDotToSvg } from "../../../src/graph/dot.ts";
import { expandUses } from "../../../src/model/expand.ts";
import { manifest } from "../../../src/model/manifest.ts";
import { readModel, readModelContainer, type Element, type Model } from "../../../src/model/reader.ts";
import type { Kind } from "../../../src/model/vocabulary.ts";
import { dotToModel, writeDot } from "./dot/route.ts";
import { checkedDrawing, lowerDrawing, paintDrawing } from "./drawing/route.ts";
import * as dxf from "./dxf/blocks.ts";
import { fitsToScng, readPhysical } from "./fits/route.ts";
import * as gpx from "./gpx/route.ts";
import { markdownToModel, renderChecked } from "./markdown/route.ts";

const entries = manifest().find(p => p.part === "core")!.entries;
const keys = new Map(entries.filter(e => /^(f\d|core-)/.test(e.key)).map(e => [e.name, e.key]));
const childScope: Record<string,string> = {
  "document.scieng":"header", "document.root":"element", "document.source":"source",
  "document.losses":"loss", "element.children":"element", "element.ends":"end",
  "element.levels":"level", "level.node":"element", "element.from":"link",
  "element.transform":"step", "element.position":"position", "link.position":"position",
  "loss.path":"path", "loss.position":"position", "position.start":"point", "position.end":"point",
  "end.ref":"ref", "array.chunks":"chunk", "chunk.codecs":"codec",
};

function summary(emitted: Set<string>, read: Set<string>) {
  return {
    emitted: [...emitted].sort(), read: [...read].sort(),
    unread: [...emitted].filter(k => !read.has(k)).sort(),
  };
}

// Observe the structural fields and core kinds in these prototypes. No inference
// about rules, enum values or domain entries. Preserve chunk and element identity.
export async function observe(model: Model, consume: () => unknown, include = (_name: string) => true) {
  const emitted = new Set<string>(), read = new Set<string>();
  const restore: (() => void)[] = [];
  function scan(value: unknown, scope: string, owner = "") {
    if (!value || typeof value !== "object") return;
    if (Array.isArray(value)) {
      for (const item of value) scan(item, scope, owner);
      return;
    }
    const obj = value as Record<string,unknown>;
    const type = scope === "element" ? String(obj.type) : owner;
    for (const [field, child] of Object.entries(obj)) {
      const name = type === "core:embed" && scope === "element" && keys.has("document." + field)
        ? "document." + field : scope + "." + field;
      if (name === "document.vocabularies") {
        for (const binding of Object.values(child as object)) scan(binding, "binding");
      } else if (name === "element.props") {
        scan(child, type);
      } else if (name === "array.mask") {
        scan(child, "array");
      } else if (childScope[name]) {
        scan(child, childScope[name], name === "element.ends" ? type : "");
      } else if (child && typeof child === "object" && "dtype" in child && "shape" in child) {
        scan(child, "array");
      } else if (child && typeof child === "object" && "unit" in child && "value" in child) {
        scan(child, "quantity");
      }
      const names = [name];
      if (name === "element.type") names.push(type);
      if (name === "end.role") names.push(type + ".role." + child);
      const ids = names.flatMap(n => keys.get(n) ?? []);
      if (!ids.length) continue;
      for (const id of ids) emitted.add(id);
      const descriptor = Object.getOwnPropertyDescriptor(obj, field)!;
      Object.defineProperty(obj, field, {
        configurable: true, enumerable: true,
        get() {
          if (include(name)) for (const id of ids) read.add(id);
          return child;
        },
      });
      restore.push(() => Object.defineProperty(obj, field, descriptor));
    }
  }
  try {
    scan(model, "document");
    await consume();
    return summary(emitted, read);
  } finally {
    for (const reset of restore) reset();
  }
}

const corpus = (name: string) => readFileSync(new URL("../../corpus/" + name, import.meta.url));
const source = (name: string) => corpus(name).toString("utf8");

function combine(items: Awaited<ReturnType<typeof observe>>[]) {
  return summary(new Set(items.flatMap(item => item.emitted)), new Set(items.flatMap(item => item.read)));
}

export async function recordSlice() {
  const graph = await dotToModel(source("dot/basic.dot"));
  const dot = await observe(graph, () => modelDotToSvg(writeDot(graph)));
  const report = source("markdown/report.md");
  const page = await markdownToModel(report.split("```mermaid")[0]);
  const markdown = await observe(page, () => renderChecked(page));

  const images = [];
  for (const name of ["bitpix16", "float32", "float64"]) {
    const checked = readModelContainer(fitsToScng(corpus("fits/" + name + ".fits")));
    images.push(await observe(checked.model, () => {
      const plane = readPhysical(checked);
      for (let i = 0; i < plane.width * plane.height; i++) plane.at(i);
    }));
  }
  const maps = [];
  for (const name of ["mixed", "track", "route", "short", "waypoints"]) {
    const checked = readModel(gpx.gpxToModel(source("gpx/" + name + ".gpx")), {}, gpx.registry);
    // The enclosing map reader computes a digest. Observe only its geometry lowering.
    maps.push(await observe(checked.model, () => [gpx.lower(checked.model.root), gpx.elevationProfile(checked.model.root)]));
  }
  const picture = checkedDrawing(await lowerDrawing(graph));
  const drawing = await observe(picture.model, () => paintDrawing(picture));

  const blocks = dxf.blocksModel(source("dxf/blocks.dxf"));
  const checked = readModel(JSON.stringify(blocks), {}, dxf.registry);
  // expandUses enumerates the written IDs with kinds.keys() after checkExpansion
  // returns. Ignore all earlier reads, including copyCost and streamModelJson.
  // Count only placement inputs during expansion to exclude object spreads.
  let phase = "check";
  class TracedKinds extends Map<Element, Kind> {
    override keys() {
      phase = "place";
      return super.keys();
    }
  }
  const inputs = new Set(["element.basePoint", "element.transform", "step.type", "step.value"]);
  const paths = await observe(checked.model, () => {
    const placed = expandUses({ ...checked, kinds: new TracedKinds(checked.kinds) });
    if (phase !== "place") throw Error("expansion no longer enumerates IDs");
    phase = "draw";
    return dxf.drawPlaced(checked, placed);
  }, name => phase === "draw" || (phase === "place" && inputs.has(name)));
  const routes = { dot, markdown, fits: combine(images), gpx: combine(maps), drawing, dxf: paths };
  return { ...routes, total: combine(Object.values(routes)) };
}
