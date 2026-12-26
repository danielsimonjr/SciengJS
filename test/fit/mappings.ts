// Fit adapters for the 13 original structure views.
import type { CoreDoc, CoreNode, DType, End, InlineArray, Quantity, Value } from "./core.ts";
import { isArray, isQuantity } from "./core.ts";
import { IdScope } from "../../src/model/names.ts";

type J = any;

// ---------- helpers ----------
const def = <T extends object>(o: T): T => { for (const k of Object.keys(o)) if ((o as J)[k] === undefined) delete (o as J)[k]; return o; };
const q = (value: number | undefined, unit: string): Quantity | undefined => (value === undefined ? undefined : { value, unit });
const arr = (dtype: DType, values: J[], dims: string[], shape?: number[], unit?: string): InlineArray => def({ dtype, shape: shape ?? [values.length], dims: dims.map(d => "_" + d), unit, values: [...values] });
const pos = (line: number | undefined) => (line === undefined ? undefined : { start: { line } });
const lineOf = (n: CoreNode) => n.position?.start.line;
const P = (n: CoreNode, k: string): J => n.props?.[k];
const val = (v: J): J => (v === undefined ? undefined : isQuantity(v) ? v.value : isArray(v) ? [...v.values] : v);
const ofType = (n: CoreNode, t: string) => (n.children ?? []).filter((c) => c.type === t);
const ends = (n: CoreNode) => (n.ends ?? []) as End[];
type NodeInput = Omit<CoreNode, "props"> & { props?: Record<string, Value | End[] | undefined> };
const node = (o: NodeInput): CoreNode => {
  def(o);
  if (o.props) { def(o.props); if (Object.keys(o.props).length === 0) delete o.props; }
  if (o.data) { def(o.data); if (Object.keys(o.data).length === 0) delete o.data; }
  if (o.children && o.children.length === 0) delete o.children;
  if (Array.isArray(o.derived)) { o.derived = o.derived.filter((d) => o.props && d in o.props); if (o.derived.length === 0) delete o.derived; }
  return o as CoreNode; // def removes undefined properties above.
};

/** The header: each vocabulary that the document uses; the vocabularies of the element types are required. */
function doc(sourceType: string, root: CoreNode, request?: Record<string, Value>): CoreDoc {
  const ids = new IdScope();
  const rename = new Map<string,string>();
  const used = new Set<string>();
  const required = new Set<string>();
  const walk = (n: CoreNode) => {
    const ns = n.type.split(":")[0]!;
    used.add(ns); required.add(ns);
    if (n.id !== undefined) {
      const old = n.id;
      if (rename.has(old)) throw new Error("duplicate source id");
      n.key = old;
      n.id = ids.allocate({parentId:"#root",kind:n.type,key:old,index:0,keySpace:true});
      rename.set(old,n.id);
    }
    if (n.props?.ends) {
      n.ends = n.props.ends as End[];
      delete n.props.ends;
      if (!Object.keys(n.props).length) delete n.props;
    }
    for (const v of Object.values(n.props ?? {})) {
      if (isQuantity(v) || (isArray(v) && v.unit)) used.add("unit");
    }
    for (const k of Object.keys(n.data ?? {})) used.add(k.split(":")[0]!);
    n.children?.forEach(walk);
  };
  walk(root);
  const link = (n: CoreNode) => {
    for (const e of n.ends ?? []) e.ref = rename.get(e.ref) ?? e.ref;
    n.children?.forEach(link);
  };
  link(root);
  for (const k of Object.keys(request ?? {})) { used.add(k.split(":")[0]!); required.add(k.split(":")[0]!); }
  const d: CoreDoc = {
    scieng: { version: "0.1", minVersion: "0.1" },
    vocabularies: Object.fromEntries([...used].map(id => [id,{id,version:"0.1",minVersion:"0.1",required:required.has(id)}])),
    source: { type: sourceType, bytes: 0 },
    root,
    losses: [],
  };
  if (request && Object.keys(def(request)).length > 0) d.request = request;
  return d;
}
const envelope = (schema: string, d: CoreDoc) => ({ schema, version: 1, source: d.source.type });

/** Free string attributes into the open slot of the vocabulary of the source type. */
const attrsTo = (src: string, a: Record<string, string> | undefined) => (a === undefined ? undefined : Object.fromEntries(Object.entries(a).map(([k, v]) => [`${src}:${k}`, v])));
const attrsFrom = (src: string, data: Record<string, J> | undefined, present: boolean) => {
  if (!present) return undefined;
  const out: Record<string, string> = Object.create(null);
  for (const [k, v] of Object.entries(data ?? {})) if (k.startsWith(src + ":")) out[k.slice(src.length + 1)] = v as string;
  return out;
};

/** Project the supplied top-level selection fields into the request vocabulary of the source. */
function optionsTo(s: J, fields: string[]): Record<string, Value> {
  const options: Record<string, Value> = {};
  for (const key of fields) if (s[key] !== undefined) options[s.source + ":" + key] = s[key];
  return options;
}
function optionsFrom(d: CoreDoc, fields: string[]): J {
  const options: J = {};
  for (const key of fields) {
    const value = d.request?.[d.source.type + ":" + key];
    if (value !== undefined) options[key] = value;
  }
  return options;
}
const GRAPH_OPTIONS = ["label", "lenient"];
const PLOT_OPTIONS = ["x", "y", "type", "header", "ports", "params", "view", "lenient"];

// ============ graph ============
const VIEW_SOURCES = new Set(["sysml", "modelica"]);
function graphTo(s: J): CoreDoc {
  const src = s.source as string;
  const nodeIds = new Set<string>(s.nodes.map((n: J) => n.id));
  const used = new Set<string>(nodeIds);
  const gid = new Map<string, string>();
  for (const g of s.groups) { let id = `group:${g.id}`; let i = 1; while (used.has(id)) id = `group:${g.id}~${i++}`; used.add(id); gid.set(g.id, id); }
  const children: CoreNode[] = [];
  for (const n of s.nodes) {
    // An empty data object preserves the presence of an empty attribute map.
    children.push(node({ type: "graph:node", id: n.id, props: { label: n.label, kind: n.kind, members: n.members && arr("string", n.members, ["member"]) }, data: attrsTo(src, n.attributes), position: pos(n.line) }));
  }
  for (const g of s.groups) {
    children.push(node({ type: "graph:group", id: gid.get(g.id), props: { key: g.id, label: g.label }, data: attrsTo(src, g.attributes) }));
    const e: End[] = [{ ref: gid.get(g.id)!, role: "group" }];
    if (g.parent !== undefined) e.push({ ref: gid.get(g.parent)!, role: "parent" });
    for (const m of g.nodes) e.push({ ref: m, role: "member" });
    children.push({ type: "graph:membership", props: { ends: e } });
  }
  for (const e of s.edges) {
    const en: End[] = [def({ ref: e.from, role: "tail", port: e.fromPort }), def({ ref: e.to, role: "head", port: e.toPort })];
    children.push(node({ type: "graph:edge", props: { ends: en, label: e.label, kind: e.kind, tailLabel: e.fromLabel, headLabel: e.toLabel }, data: attrsTo(src, e.attributes), position: pos(e.line) }));
  }
  const request = optionsTo(s, GRAPH_OPTIONS);
  const props: J = { name: s.name, directed: s.directed };
  if (s.diagram !== undefined) { if (VIEW_SOURCES.has(src)) request[`${src}:view`] = s.diagram; else props.diagram = s.diagram; }
  // The option root of a SysML ibd view.
  if (s.root !== undefined) request[`${src}:root`] = s.root;
  const root = node({ type: "graph:graph", props, data: s.direction === undefined ? undefined : { "draw:direction": s.direction }, children });
  return doc(src, root, request);
}
function graphFrom(d: CoreDoc): J {
  const src = d.source.type;
  const r = d.root;
  const keyOf = new Map<string, string>();
  for (const g of ofType(r, "graph:group")) keyOf.set(g.id!, P(g, "key"));
  const out: J = { ...envelope("graph", d), ...optionsFrom(d, GRAPH_OPTIONS) };
  def(Object.assign(out, { name: P(r, "name"), diagram: P(r, "diagram") ?? d.request?.[`${src}:view`], root: d.request?.[`${src}:root`], direction: r.data?.["draw:direction"], directed: P(r, "directed") }));
  out.nodes = ofType(r, "graph:node").map((n) => def({ id: n.id, label: P(n, "label"), kind: P(n, "kind"), members: val(P(n, "members")), attributes: attrsFrom(src, n.data, n.data !== undefined), line: lineOf(n) }));
  out.edges = ofType(r, "graph:edge").map((e) => {
    const [t, h] = ends(e);
    return def({ from: t!.ref, to: h!.ref, label: P(e, "label"), kind: P(e, "kind"), fromPort: t!.port, toPort: h!.port, fromLabel: P(e, "tailLabel"), toLabel: P(e, "headLabel"), attributes: attrsFrom(src, e.data, e.data !== undefined), line: lineOf(e) });
  });
  const member = new Map<string, End[]>();
  for (const m of ofType(r, "graph:membership")) member.set(ends(m)[0]!.ref, ends(m));
  out.groups = ofType(r, "graph:group").map((g) => {
    const e = member.get(g.id!)!;
    const parent = e.find((x) => x.role === "parent");
    return def({ id: P(g, "key"), label: P(g, "label"), parent: parent && keyOf.get(parent.ref), nodes: e.filter((x) => x.role === "member").map((x) => x.ref), attributes: attrsFrom(src, g.data, g.data !== undefined) });
  });
  return out;
}

// ============ sequence ============
function sequenceTo(s: J): CoreDoc {
  const children: CoreNode[] = s.actors.map((a: J) => node({ type: "graph:node", id: a.id, props: { label: a.label }, position: pos(a.line) }));
  // the messages, nested in their blocks; two neighbours with the same block chain share one block element
  const stack: { key: string; el: CoreNode }[] = [];
  for (const m of s.messages) {
    const chain = (m.blocks ?? []) as { type: string; label: string }[];
    let k = 0;
    while (k < stack.length && k < chain.length && stack[k]!.key === JSON.stringify(chain[k])) k++;
    stack.length = k;
    for (let i = k; i < chain.length; i++) {
      const el: CoreNode = { type: "seq:block", props: { kind: chain[i]!.type, label: chain[i]!.label }, children: [] };
      (i === 0 ? children : stack[i - 1]!.el.children!).push(el);
      stack.push({ key: JSON.stringify(chain[i]), el });
    }
    const msg = node({ type: "seq:message", props: { ends: [{ ref: m.from, role: "sender" }, { ref: m.to, role: "receiver" }], text: m.text, token: m.token, dashed: m.dashed, arrowhead: m.arrowhead }, position: pos(m.line) });
    (stack.length === 0 ? children : stack[stack.length - 1]!.el.children!).push(msg);
  }
  for (const n of s.notes) children.push(node({ type: "seq:note", props: { ends: n.actors.map((a: string) => ({ ref: a, role: "about" })), placement: n.position, text: n.text }, position: pos(n.line) }));
  return doc(s.source, node({ type: "seq:diagram", children }), optionsTo(s, ["lenient"]));
}
function sequenceFrom(d: CoreDoc): J {
  const r = d.root;
  const messages: J[] = [];
  const walk = (list: CoreNode[], chain: J[]) => {
    for (const c of list) {
      if (c.type === "seq:block") walk(c.children ?? [], [...chain, { type: P(c, "kind"), label: P(c, "label") }]);
      else if (c.type === "seq:message") {
        const [a, b] = ends(c);
        messages.push(def({ from: a!.ref, to: b!.ref, text: P(c, "text"), token: P(c, "token"), dashed: P(c, "dashed"), arrowhead: P(c, "arrowhead"), line: lineOf(c), blocks: chain.length ? chain : undefined }));
      }
    }
  };
  walk(r.children ?? [], []);
  return {
    ...envelope("sequence", d),
    ...optionsFrom(d, ["lenient"]),
    actors: ofType(r, "graph:node").map((a) => ({ id: a.id, label: P(a, "label"), line: lineOf(a) })),
    messages,
    notes: ofType(r, "seq:note").map((n) => ({ position: P(n, "placement"), actors: ends(n).map((e) => e.ref), text: P(n, "text"), line: lineOf(n) })),
  };
}

// ============ plot ============
function plotTo(s: J): CoreDoc {
  const children: CoreNode[] = [];
  for (const a of s.axes) children.push(node({ type: "chart:axis", id: a.id, props: { scale: a.type, title: a.title, range: a.range && arr("float64", a.range, ["end"]) } }));
  for (const t of s.traces) children.push(node({ type: "chart:trace", props: { ends: [{ ref: t.xaxis, role: "x" }, { ref: t.yaxis, role: "y" }], kind: t.type, name: t.name, mode: t.mode, points: t.points }, derived: ["points"] }));
  for (const r of s.records ?? []) children.push(node({ type: "data:field", props: { name: r.label, value: r.value }, position: pos(r.line) }));
  return doc(s.source, node({ type: "chart:figure", props: { title: s.title }, children }), optionsTo(s, PLOT_OPTIONS));
}
function plotFrom(d: CoreDoc): J {
  const r = d.root;
  const out: J = def({ ...envelope("plot", d), ...optionsFrom(d, PLOT_OPTIONS), title: P(r, "title") });
  out.traces = ofType(r, "chart:trace").map((t) => def({ type: P(t, "kind"), name: P(t, "name"), mode: P(t, "mode"), points: P(t, "points"), xaxis: ends(t)[0]!.ref, yaxis: ends(t)[1]!.ref }));
  out.axes = ofType(r, "chart:axis").map((a) => def({ id: a.id, type: P(a, "scale"), title: P(a, "title"), range: val(P(a, "range")) }));
  // Presence of `records` follows from the source type (the schema says: jcamp only)
  if (d.source.type === "jcamp") out.records = ofType(r, "data:field").map((f) => ({ label: P(f, "name"), value: P(f, "value"), line: lineOf(f) }));
  return out;
}

// ============ solid ============
const MM = new Set(["radius", "radius1", "radius2", "height"]);
const DEG = new Set(["twist", "degrees"]);
const xyz = (n: number) => (n === 3 ? "xyz" : n === 2 ? "xy" : `d${n}`);
function solidPropTo(k: string, v: J): Value {
  if (k === "size") return typeof v === "number" ? q(v, "mm")! : arr("float64", v, [xyz(v.length)], undefined, "mm");
  if (MM.has(k)) return q(v, "mm")!;
  if (DEG.has(k)) return q(v, "deg")!;
  if (k === "offset") return arr("float64", v, ["xyz"], undefined, "mm");
  if (k === "angles") return arr("float64", v, ["xyz"], undefined, "deg");
  if (k === "color") return arr("float64", v, ["rgb"]);
  if (k === "normal") return arr("float64", v, ["xyz"]);
  if ((k === "scale" || k === "factor") && Array.isArray(v)) return arr("float64", v, [xyz(v.length)]);
  return v;
}
function solidTo(s: J): CoreDoc {
  const build = (i: number): CoreNode => {
    const n = s.nodes[i];
    const props: J = {};
    for (const [k, v] of Object.entries(n)) if (k !== "type" && k !== "children") props[k] = solidPropTo(k, v);
    return node({ type: `geom:${n.type}`, props, children: (n.children ?? []).map(build), derived: ["points", "faces"] });
  };
  const b = s.bounds;
  const root = node({
    type: "geom:solid",
    props: { bounds: arr("float64", [...b.min, ...b.max], ["corner", "xyz"], [2, b.min.length], "mm"), volume: q(s.volume, "mm3"), area: q(s.area, "mm2") },
    derived: ["bounds", "volume", "area"],
    children: [build(0)],
  });
  return doc(s.source, root);
}
function solidFrom(d: CoreDoc): J {
  const nodes: J[] = [];
  const walk = (n: CoreNode): number => {
    const i = nodes.length;
    const e: J = { type: n.type.slice(5) };
    for (const [k, v] of Object.entries(n.props ?? {})) e[k] = val(v);
    nodes.push(e);
    if (n.children) e.children = n.children.map(walk);
    return i;
  };
  walk(d.root.children![0]!);
  const b = val(P(d.root, "bounds")) as number[];
  const h = b.length / 2;
  return { ...envelope("solid", d), nodes, bounds: { min: b.slice(0, h), max: b.slice(h) }, volume: val(P(d.root, "volume")), area: val(P(d.root, "area")) };
}

// ============ tree ============
function treeTo(s: J): CoreDoc {
  const build = (i: number): CoreNode => {
    const n = s.nodes[i];
    return node({ type: "graph:node", props: { name: n.name, length: n.length }, data: n.support === undefined ? undefined : { "newick:support": n.support }, children: (n.children ?? []).map(build) });
  };
  return doc(s.source, node({ type: "graph:tree", children: s.nodes.length ? [build(0)] : [] }));
}
function treeFrom(d: CoreDoc): J {
  const nodes: J[] = [];
  const walk = (n: CoreNode): number => {
    const i = nodes.length;
    const e: J = def({ name: P(n, "name"), length: P(n, "length"), support: n.data?.["newick:support"] });
    nodes.push(e);
    if (n.children) e.children = n.children.map(walk);
    return i;
  };
  (d.root.children ?? []).forEach(walk);
  return { ...envelope("tree", d), nodes };
}

// ============ records ============
function recordsTo(s: J): CoreDoc {
  const children = s.records.map((r: J) => node({
    type: "data:record", props: { number: r.number, name: r.name }, derived: ["number"], data: { "chem:atoms": r.atoms, "chem:bonds": r.bonds }, position: pos(r.line),
    children: r.fields.map((f: J) => node({ type: "data:field", props: { name: f.name, value: f.value }, position: pos(f.line) })),
  }));
  return doc(s.source, node({ type: "data:records", children }));
}
function recordsFrom(d: CoreDoc): J {
  return {
    ...envelope("records", d),
    records: (d.root.children ?? []).map((r) => def({
      number: P(r, "number"), line: lineOf(r), name: P(r, "name"), atoms: r.data!["chem:atoms"], bonds: r.data!["chem:bonds"],
      fields: ofType(r, "data:field").map((f) => ({ name: P(f, "name"), value: P(f, "value"), line: lineOf(f) })),
    })),
  };
}

// ============ waveform ============
function waveformTo(s: J): CoreDoc {
  const scopeEls = s.scopes.map((sc: J) => ({ line: sc.line, el: node({ type: "wave:scope", props: { name: sc.name, kind: sc.kind }, position: pos(sc.line) }) }));
  const rootItems: { line: number; el: CoreNode }[] = [];
  const items = (i: number | undefined) => {
    if (i === undefined) return rootItems;
    const el = scopeEls[i].el; return ((el as J).__items ??= []) as { line: number; el: CoreNode }[];
  };
  s.scopes.forEach((sc: J, i: number) => items(sc.parent).push(scopeEls[i]));
  for (const v of s.variables) items(v.scope).push({ line: v.line, el: node({ type: "wave:variable", props: { name: v.name, vtype: v.type, size: v.size, code: v.code, range: v.range, path: v.path }, derived: ["path"], position: pos(v.line) }) });
  // the children of a scope in the order of the file: by the source line (the schema keeps two lists)
  const finish = (list: { line: number; el: CoreNode }[]): CoreNode[] => list.sort((a, b) => a.line - b.line).map(({ el }) => {
    const sub = (el as J).__items; delete (el as J).__items;
    if (sub) el.children = finish(sub);
    return el;
  });
  const children = finish(rootItems);
  const n = s.signals[0]?.wave.length;
  if (s.signals.length) children.push(node({ type: "data:axis", props: { name: "cell", length: n, start: s.window.from, step: s.window.step }, derived: ["name", "length", "start", "step"] }));
  for (const g of s.signals) children.push(node({ type: "wave:signal", props: { name: g.name, path: g.path, size: g.size, wave: arr("string", [...g.wave], ["cell"]), data: g.data && arr("string", g.data, ["change"]) }, derived: ["name", "path", "size", "wave", "data"] }));
  const root = node({ type: "wave:dump", props: { timescale: s.timescale && q(s.timescale.value, s.timescale.unit), start: s.start, end: s.end }, children });
  // The items of the option signals, as a list of texts.
  const selection: Record<string, Value> = s.selection === undefined ? {} : { "wave:signals": arr("string", s.selection, ["item"]) };
  return doc(s.source, root, { "wave:from": s.window.from, "wave:to": s.window.to, "wave:step": s.window.step, ...selection });
}
function waveformFrom(d: CoreDoc): J {
  const scopes: J[] = [];
  const variables: J[] = [];
  const walk = (list: CoreNode[], parent: number | undefined) => {
    for (const c of list) {
      if (c.type === "wave:scope") { const i = scopes.length; scopes.push(def({ name: P(c, "name"), kind: P(c, "kind"), parent, line: lineOf(c) })); walk(c.children ?? [], i); }
      else if (c.type === "wave:variable") variables.push(def({ name: P(c, "name"), type: P(c, "vtype"), size: P(c, "size"), code: P(c, "code"), range: P(c, "range"), scope: parent, path: P(c, "path"), line: lineOf(c) }));
    }
  };
  walk(d.root.children ?? [], undefined);
  const ts = P(d.root, "timescale");
  return def({
    ...envelope("waveform", d),
    timescale: ts && { value: ts.value, unit: ts.unit },
    start: P(d.root, "start"), end: P(d.root, "end"), scopes, variables,
    window: { from: d.request!["wave:from"], to: d.request!["wave:to"], step: d.request!["wave:step"] },
    selection: val(d.request!["wave:signals"]),
    signals: ofType(d.root, "wave:signal").map((g) => def({ name: P(g, "name"), path: P(g, "path"), size: P(g, "size"), wave: (val(P(g, "wave")) as string[]).join(""), data: val(P(g, "data")) })),
  });
}

// ============ fits ============
function fitsTo(s: J): CoreDoc {
  const children = s.units.map((u: J) => {
    const kids: CoreNode[] = u.axes.map((len: number, i: number) => node({ type: "data:axis", props: { name: `NAXIS${i + 1}`, length: len } }));
    if (u.columns) kids.push(node({
      type: "data:table", props: { rowAxis: u.axes.length >= 2 ? "NAXIS2" : undefined },
      children: u.columns.map((c: J) => node({ type: "data:column", props: { name: c.name, unit: c.unit }, data: { "fits:format": c.format } })),
    }));
    for (const c of u.cards) kids.push(node({ type: "data:field", props: { name: c.keyword, value: c.value, comment: c.comment } }));
    return node({ type: "fits:hdu", props: { index: u.index, kind: u.kind, name: u.name, bitpix: u.bitpix, dataBytes: u.dataBytes }, derived: ["index", "name", "dataBytes"], children: kids });
  });
  return doc(s.source, node({ type: "fits:file", children }));
}
function fitsFrom(d: CoreDoc): J {
  return {
    ...envelope("fits", d),
    units: (d.root.children ?? []).map((u) => {
      const t = ofType(u, "data:table")[0];
      return def({
        index: P(u, "index"), kind: P(u, "kind"), name: P(u, "name"), bitpix: P(u, "bitpix"),
        axes: ofType(u, "data:axis").map((a) => P(a, "length")), dataBytes: P(u, "dataBytes"),
        columns: t && ofType(t, "data:column").map((c) => def({ name: P(c, "name"), format: c.data!["fits:format"], unit: P(c, "unit") })),
        cards: ofType(u, "data:field").map((c) => def({ keyword: P(c, "name"), value: P(c, "value"), comment: P(c, "comment") })),
      });
    }),
  };
}

// ============ cdf ============
const CDF_DTYPE: Record<string, DType> = {
  CDF_INT1: "int8", CDF_BYTE: "int8", CDF_INT2: "int16", CDF_INT4: "int32", CDF_INT8: "int64", CDF_TIME_TT2000: "int64",
  CDF_UINT1: "uint8", CDF_UINT2: "uint16", CDF_UINT4: "uint32",
  CDF_REAL4: "float32", CDF_FLOAT: "float32", CDF_REAL8: "float64", CDF_DOUBLE: "float64", CDF_EPOCH: "float64", CDF_EPOCH16: "float64",
  CDF_CHAR: "string", CDF_UCHAR: "string",
};
const cdfValue = (type: string, v: J): Value => {
  if (typeof v === "string") return v;
  const dt = CDF_DTYPE[type];
  if (dt === undefined) throw new Error(`no dtype for ${type}`);
  return arr(dt, v, ["item"]);
};
function cdfTo(s: J): CoreDoc {
  const children: CoreNode[] = [];
  for (const a of s.attributes) children.push(node({
    type: "data:attribute", props: { name: a.name },
    children: a.entries.map((e: J) => node({ type: "data:value", props: { index: e.entry, value: cdfValue(e.type, e.value) }, data: { "cdf:type": e.type } })),
  }));
  for (const v of s.variables) {
    const kids: CoreNode[] = [node({ type: "data:axis", props: { name: "record", length: v.records }, data: { "cdf:varies": v.recordVariance } })];
    v.dims.forEach((len: number, i: number) => kids.push(node({ type: "data:axis", props: { name: `dim${i + 1}`, length: len }, data: { "cdf:varies": v.dimVarys[i] } })));
    for (const a of v.attributes) kids.push(node({ type: "data:attribute", props: { name: a.name, value: cdfValue(a.type, a.value) }, data: { "cdf:type": a.type } }));
    children.push(node({ type: "data:variable", props: { name: v.name }, data: { "cdf:kind": v.kind, "cdf:number": v.number, "cdf:type": v.type, "cdf:elements": v.elements, "cdf:compression": v.compression, "cdf:sparse": v.sparse }, children: kids }));
  }
  return doc(s.source, node({ type: "cdf:file", props: { version: s.format.version, release: s.format.release, increment: s.format.increment, encoding: s.encoding, majority: s.majority }, children }));
}
function cdfFrom(d: CoreDoc): J {
  const r = d.root;
  return {
    ...envelope("cdf", d),
    format: { version: P(r, "version"), release: P(r, "release"), increment: P(r, "increment") },
    encoding: P(r, "encoding"), majority: P(r, "majority"),
    attributes: ofType(r, "data:attribute").map((a) => ({ name: P(a, "name"), entries: ofType(a, "data:value").map((e) => ({ entry: P(e, "index"), type: e.data!["cdf:type"], value: val(P(e, "value")) })) })),
    variables: ofType(r, "data:variable").map((v) => {
      const axes = ofType(v, "data:axis");
      const dims = axes.slice(1);
      const D = v.data!;
      return {
        name: P(v, "name"), kind: D["cdf:kind"], number: D["cdf:number"], type: D["cdf:type"], elements: D["cdf:elements"],
        dims: dims.map((a) => P(a, "length")), dimVarys: dims.map((a) => a.data!["cdf:varies"]),
        records: P(axes[0]!, "length"), recordVariance: axes[0]!.data!["cdf:varies"], compression: D["cdf:compression"], sparse: D["cdf:sparse"],
        attributes: ofType(v, "data:attribute").map((a) => ({ name: P(a, "name"), type: a.data!["cdf:type"], value: val(P(a, "value")) })),
      };
    }),
  };
}

// ============ map ============
function mapTo(s: J): CoreDoc {
  const keys = Object.keys(s.geometries);
  const b = s.bounds;
  const root = node({
    type: "geom:geography",
    props: {
      bounds: b && arr("float64", [b.west, b.south, b.east, b.north], ["corner", "lonlat"], [2, 2], "deg"),
      features: s.features, positions: s.positions,
      geometryCounts: arr("int32", keys.map((k) => s.geometries[k]), ["geometryType"]),
    },
    derived: ["bounds", "features", "positions", "geometryCounts"],
    children: [node({ type: "data:axis", props: { name: "geometryType", length: keys.length, coordinates: arr("string", keys, ["geometryType"]) } })],
  });
  return doc(s.source, root, { "geom:projection": s.projection });
}
function mapFrom(d: CoreDoc): J {
  const r = d.root;
  const b = val(P(r, "bounds"));
  const keys = val(P(ofType(r, "data:axis")[0]!, "coordinates")) as string[];
  const counts = val(P(r, "geometryCounts")) as number[];
  return def({
    ...envelope("map", d), projection: d.request!["geom:projection"],
    bounds: b && { west: b[0], south: b[1], east: b[2], north: b[3] },
    features: P(r, "features"), positions: P(r, "positions"),
    geometries: Object.fromEntries(keys.map((k, i) => [k, counts[i]])),
  });
}

// ============ decision ============
function decisionTo(s: J): CoreDoc {
  const els: CoreNode[] = s.nodes.map((n: J, i: number) => node({ type: "graph:node", id: `n${i}`, props: { key: n.id, label: n.name, kind: n.kind } }));
  for (const t of s.tables) {
    const rows = t.rules.length;
    const cols: CoreNode[] = [node({ type: "data:axis", props: { name: "_rule", length: rows } })];
    // a rule can hold fewer entries than the table has columns (a ragged row); the missing cells get a mask
    const cells = (pick: (r: J) => string[], j: number): InlineArray => {
      const present = t.rules.map((r: J) => j < pick(r).length);
      const a = arr("string", t.rules.map((r: J) => (j < pick(r).length ? pick(r)[j] : "")), ["rule"]);
      if (present.includes(false)) a.mask = present;
      return a;
    };
    for (const r of t.rules) if (r.inputs.length > t.inputs.length || r.outputs.length > t.outputs.length || r.annotations.length > t.annotations.length) throw new Error("a rule has more entries than the table has columns");
    t.inputs.forEach((c: J, j: number) => cols.push(node({ type: "data:column", props: { role: "input", label: c.label, expression: c.expression === undefined ? undefined : { language: "dmn:unknown", text: c.expression }, values: cells((r) => r.inputs, j) }, data: { "dmn:typeRef": c.typeRef } })));
    t.outputs.forEach((c: J, j: number) => cols.push(node({ type: "data:column", props: { role: "output", label: c.label, name: c.name, values: cells((r) => r.outputs, j) }, data: { "dmn:typeRef": c.typeRef } })));
    t.annotations.forEach((name: string, j: number) => cols.push(node({ type: "data:column", props: { role: "annotation", name, values: cells((r) => r.annotations, j) } })));
    const table = node({ type: "data:table", props: { rowAxis: "_rule" }, data: { "dmn:hitPolicy": t.hitPolicy, "dmn:aggregation": t.aggregation }, children: cols });
    (els[t.node]!.children ??= []).push(table);
  }
  const edges = s.edges.map((e: J) => node({ type: "graph:edge", props: { ends: [{ ref: `n${e.source}`, role: "tail" }, { ref: `n${e.target}`, role: "head" }], kind: e.kind } }));
  return doc(s.source, node({ type: "graph:graph", props: { name: s.name }, children: [...els, ...edges] }), s.decision === undefined ? undefined : { "dmn:decision": s.decision });
}
function decisionFrom(d: CoreDoc): J {
  const r = d.root;
  const nodes = ofType(r, "graph:node");
  const index = new Map(nodes.map((n, i) => [n.id!, i]));
  const tables: J[] = [];
  nodes.forEach((n, i) => {
    for (const t of ofType(n, "data:table")) {
      const cols = ofType(t, "data:column");
      const by = (role: string) => cols.filter((c) => P(c, "role") === role);
      const ins = by("input"), outs = by("output"), anns = by("annotation");
      const rows = P(ofType(t, "data:axis")[0]!, "length") as number;
      const cell = (c: CoreNode, k: number) => (val(P(c, "values")) as string[])[k];
      const has = (c: CoreNode, k: number) => (P(c, "values") as InlineArray).mask?.[k] !== false;
      const row = (cs: CoreNode[], k: number) => cs.filter((c) => has(c, k)).map((c) => cell(c, k));
      tables.push(def({
        node: i, hitPolicy: t.data!["dmn:hitPolicy"], aggregation: t.data!["dmn:aggregation"],
        inputs: ins.map((c) => def({ label: P(c, "label"), expression: P(c, "expression")?.text, typeRef: c.data?.["dmn:typeRef"] })),
        outputs: outs.map((c) => def({ label: P(c, "label"), name: P(c, "name"), typeRef: c.data?.["dmn:typeRef"] })),
        annotations: anns.map((c) => P(c, "name")),
        rules: Array.from({ length: rows }, (_, k) => ({ inputs: row(ins, k), outputs: row(outs, k), annotations: row(anns, k) })),
      }));
    }
  });
  return def({
    ...envelope("decision", d), name: P(r, "name"), decision: d.request?.["dmn:decision"],
    nodes: nodes.map((n) => def({ id: P(n, "key"), name: P(n, "label"), kind: P(n, "kind") })),
    edges: ofType(r, "graph:edge").map((e) => ({ source: index.get(ends(e)[0]!.ref), target: index.get(ends(e)[1]!.ref), kind: P(e, "kind") })),
    tables,
  });
}

// ============ molecule ============
function moleculeTo(s: J): CoreDoc {
  const elems = Object.keys(s.counts.elements);
  const children: CoreNode[] = [node({ type: "data:axis", props: { name: "element", length: elems.length, coordinates: arr("string", elems, ["element"]) } })];
  s.atoms.forEach((a: J, i: number) => children.push(node({ type: "chem:atom", id: `a${i}`, props: { element: a.element, position: arr("float64", a.position, ["xyz"], undefined, "angstrom"), label: a.label, residue: a.residue } })));
  s.bonds.forEach((b: [number, number], i: number) => children.push(node({ type: "chem:bond", props: { ends: [{ ref: `a${b[0]}`, role: "atom" }, { ref: `a${b[1]}`, role: "atom" }] }, derived: i >= s.counts.explicitBonds ? true : undefined })));
  const c = s.cell;
  if (c) children.push(node({ type: "chem:cell", props: { a: q(c.a, "angstrom"), b: q(c.b, "angstrom"), c: q(c.c, "angstrom"), alpha: q(c.alpha, "deg"), beta: q(c.beta, "deg"), gamma: q(c.gamma, "deg"), vectors: arr("float64", c.vectors.flat(), ["vector", "xyz"], [3, 3], "angstrom") } }));
  const root = node({
    type: "chem:molecule",
    props: { title: s.title, atomCount: s.counts.atoms, bondCount: s.counts.bonds, explicitBondCount: s.counts.explicitBonds, elementCounts: arr("int32", elems.map((e) => s.counts.elements[e]), ["element"]) },
    derived: ["atomCount", "bondCount", "explicitBondCount", "elementCounts"],
    children,
  });
  return doc(s.source, root);
}
function moleculeFrom(d: CoreDoc): J {
  const r = d.root;
  const idx = new Map(ofType(r, "chem:atom").map((a, i) => [a.id!, i]));
  const elems = val(P(ofType(r, "data:axis")[0]!, "coordinates")) as string[];
  const counts = val(P(r, "elementCounts")) as number[];
  const cell = ofType(r, "chem:cell")[0];
  const v = cell && (val(P(cell, "vectors")) as number[]);
  return def({
    ...envelope("molecule", d), title: P(r, "title"),
    atoms: ofType(r, "chem:atom").map((a) => def({ element: P(a, "element"), position: val(P(a, "position")), label: P(a, "label"), residue: P(a, "residue") })),
    bonds: ofType(r, "chem:bond").map((b) => ends(b).map((e) => idx.get(e.ref))),
    cell: cell && { a: val(P(cell, "a")), b: val(P(cell, "b")), c: val(P(cell, "c")), alpha: val(P(cell, "alpha")), beta: val(P(cell, "beta")), gamma: val(P(cell, "gamma")), vectors: [v!.slice(0, 3), v!.slice(3, 6), v!.slice(6, 9)] },
    counts: { atoms: P(r, "atomCount"), bonds: P(r, "bondCount"), explicitBonds: P(r, "explicitBondCount"), elements: Object.fromEntries(elems.map((e, i) => [e, counts[i]])) },
  });
}

// ============ drawing ============
function drawingTo(s: J): CoreDoc {
  const box = (b: J) => b && arr("float64", [...b.min, ...b.max], ["corner", "xy"], [2, 2]);
  const kinds = (name: string, list: J[]) => node({ type: "data:axis", props: { name, length: list.length, coordinates: arr("string", list.map((e) => e.kind), [name]) } });
  const children: CoreNode[] = [kinds("entityKind", s.entities), kinds("skippedKind", s.skipped)];
  for (const l of s.layers) children.push(node({ type: "draw:layer", props: { name: l.name, visible: l.on, entityCount: l.entities }, data: { "dxf:colour": l.colour, "dxf:frozen": l.frozen }, derived: ["entityCount"] }));
  for (const b of s.blocks) children.push(node({ type: "draw:block", props: { name: b.name, entityCount: b.entities }, derived: ["entityCount"] }));
  const root = node({
    type: "draw:drawing",
    props: { unit: s.units.name, extents: box(s.extents), bounds: box(s.bounds), entityCounts: arr("int32", s.entities.map((e: J) => e.count), ["entityKind"]), skippedCounts: arr("int32", s.skipped.map((e: J) => e.count), ["skippedKind"]) },
    data: { "dxf:insunits": s.units.code },
    derived: ["bounds", "entityCounts", "skippedCounts"],
    children,
  });
  return doc(s.source, root);
}
function drawingFrom(d: CoreDoc): J {
  const r = d.root;
  const box = (v: J) => { const x = val(v); return x && { min: x.slice(0, 2), max: x.slice(2, 4) }; };
  const axis = (name: string) => val(P(ofType(r, "data:axis").find((a) => P(a, "name") === name)!, "coordinates")) as string[];
  const pairs = (name: string, counts: J) => axis(name).map((kind, i) => ({ kind, count: (val(counts) as number[])[i] }));
  return def({
    ...envelope("drawing", d),
    units: { code: r.data!["dxf:insunits"], name: P(r, "unit") },
    extents: box(P(r, "extents")),
    layers: ofType(r, "draw:layer").map((l) => ({ name: P(l, "name"), colour: l.data!["dxf:colour"], on: P(l, "visible"), frozen: l.data!["dxf:frozen"], entities: P(l, "entityCount") })),
    blocks: ofType(r, "draw:block").map((b) => ({ name: P(b, "name"), entities: P(b, "entityCount") })),
    entities: pairs("entityKind", P(r, "entityCounts")),
    skipped: pairs("skippedKind", P(r, "skippedCounts")),
    bounds: box(P(r, "bounds")),
  });
}

const adapters: Record<string, { to: (s: J) => CoreDoc; from: (d: CoreDoc) => J }> = {
  graph: { to: graphTo, from: graphFrom },
  sequence: { to: sequenceTo, from: sequenceFrom },
  plot: { to: plotTo, from: plotFrom },
  solid: { to: solidTo, from: solidFrom },
  tree: { to: treeTo, from: treeFrom },
  records: { to: recordsTo, from: recordsFrom },
  waveform: { to: waveformTo, from: waveformFrom },
  fits: { to: fitsTo, from: fitsFrom },
  cdf: { to: cdfTo, from: cdfFrom },
  map: { to: mapTo, from: mapFrom },
  decision: { to: decisionTo, from: decisionFrom },
  molecule: { to: moleculeTo, from: moleculeFrom },
  drawing: { to: drawingTo, from: drawingFrom },
};

/** The schema of a core document, from its root type and its source type only. */
export function schemaOf(d: CoreDoc): string {
  const t = d.root.type;
  const bySource: Record<string, string> = { cad: "solid", newick: "tree", sdf: "records", vcd: "waveform", fits: "fits", cdf: "cdf", dmn: "decision", dxf: "drawing" };
  if (t === "seq:diagram") return "sequence";
  if (t === "chart:figure") return "plot";
  if (t === "geom:geography") return "map";
  if (t === "chem:molecule") return "molecule";
  if (t === "graph:graph") return d.source.type === "dmn" ? "decision" : "graph";
  return bySource[d.source.type] ?? "unknown";
}

// Restore the view keys from typed identity fields. The projection never reads the input again.
function viewKeys(document: CoreDoc): CoreDoc {
  const copy = structuredClone(document);
  const keys = new Map<string,string>();
  const nodes = [copy.root];
  for (const node of nodes) {
    if (node.id !== undefined && node.key !== undefined) {
      keys.set(node.id,node.key);
      node.id = node.key;
    }
    nodes.push(...(node.children ?? []));
  }
  for (const node of nodes) for (const end of node.ends ?? []) end.ref = keys.get(end.ref) ?? end.ref;
  return copy;
}

export const MAPPINGS: typeof adapters = Object.fromEntries(Object.entries(adapters).map(([name,adapter]) =>
  [name,{to:adapter.to,from:(document: CoreDoc)=>adapter.from(viewKeys(document))}]));
