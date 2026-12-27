import { dotToGraph } from "../../../../src/graph/dot.ts";
import { readModel, type Model, type Element } from "../../../../src/model/reader.ts";
import type { Vocabulary } from "../../../../src/model/vocabulary.ts";

export const version = { version: "0.1", minVersion: "0.1" };
const attributes = "label shape fillcolor color fontname style arrowhead penwidth len".split(" ");
const attrs = Object.fromEntries(attributes.map(k => [k,"text"]));
export const registry: Record<string,Vocabulary> = {
  dot: { name: "dot", kinds: {
    graph: { props: { name: "text", directed: "bool", rankdir: "text", layout: "text", overlap: "text" },
      children: ["dot:node","dot:edge"] },
    node: { props: attrs },
    edge: { props: attrs, relation: { roles: ["tail","head"] } },
  } },
};

interface Token {
  kind: "syntax" | "comment" | "word";
  text: string;
  start: { line: number; column: number; offset: number };
  bytes: number;
}

// The test slice accepts plain graphs with quoted strings. Never skip an unrecognized byte.
export function tokenize(source: string) {
  const tokens: Token[] = [];
  const next = /\s+|\/\/[^\r\n]*|\/\*[\s\S]*?\*\/|"(?:[^"\\]|\\[\s\S])*"|->|--|[{}\[\];,=]|[A-Za-z_\u0080-\uffff][\w\u0080-\uffff]*|-?(?:\d+(?:\.\d*)?|\.\d+)/gy;
  let line = 1, column = 1;
  while (next.lastIndex < source.length) {
    const offset = next.lastIndex;
    const match = next.exec(source);
    if (!match) throw Error("outside the DOT slice at " + offset);
    const text = match[0];
    const kind = text.startsWith("/") ? "comment" :
      /^(?:\s+|[{}\[\];,=]|->|--|node|edge|graph|digraph)$/.test(text) ? "syntax" : "word";
    tokens.push({ kind, text, start: { line, column, offset }, bytes: Buffer.byteLength(text) });
    for (let i = 0; i < text.length; i++) {
      if (text[i] === "\n") { line++; column = 1; } else column++;
    }
  }
  return tokens;
}

function quote(text: unknown) {
  if (typeof text !== "string" || /[\\\r\n\0]$/.test(text) || /[\0\r\n]|\\+"/.test(text)) throw Error("invalid DOT string");
  return '"' + text.replaceAll('"','\\"') + '"';
}

export async function dotToModel(source: string): Promise<Model> {
  const tokens = tokenize(source);
  const { graph, warnings } = await dotToGraph(source);
  if (warnings.length || graph.groups.length || !graph.name) throw Error("outside the flat named graph slice");
  const props: Record<string,unknown> = { name: graph.name, directed: graph.directed };
  const ids = new Map(graph.nodes.map((node, i) => [node.id, "n" + i]));
  const children: Element[] = [];
  const first = new Map<string, Token>();
  const arrows = new Map<string,Token[]>();
  function pair(a: string,b: string) { return JSON.stringify([a,b]); }
  function name(t: Token) { return t.text.replace(/^"|"$/g,""); }
  const words = tokens.filter(t => t.kind !== "comment" && !/^\s/.test(t.text));
  let inAttributes = false;
  for (const [i,t] of words.entries()) {
    if (t.text === "[") inAttributes = true;
    if (t.text === "]") inAttributes = false;
    if (t.text === "=") {
      const key = words[i-1].text;
      if (inAttributes ? !attributes.includes(key) : !["rankdir","layout","overlap"].includes(key)) {
        throw Error("unsupported DOT attribute " + key);
      }
      if (!inAttributes) props[key] = words[i+1].text.replace(/^"|"$/g, "");
    }
    if (i > 2 && !inAttributes && words[i-1].text !== "=" && words[i+1]?.text !== "=" &&
        ids.has(name(t)) && !first.has(name(t))) first.set(name(t),t);
    if (t.text === "->" || t.text === "--") {
      const id = pair(name(words[i-1]),name(words[i+1]));
      const group = arrows.get(id) ?? [];
      group.push(t);
      arrows.set(id,group);
    }
  }
  const cursor = new Map<string,number>();
  const edges = graph.edges.map(e => {
    const id = pair(e.from,e.to);
    const index = cursor.get(id) ?? 0;
    cursor.set(id,index+1);
    const token = arrows.get(id)?.[index];
    if (!token) throw Error("unmatched DOT arrow");
    return token;
  });
  for (const [id, list] of arrows) if (cursor.get(id) !== list.length) throw Error("unused DOT arrow");
  for (const node of graph.nodes) {
    const at = first.get(node.id) ?? first.get(quote(node.id));
    if (!at) throw Error("no source position for node");
    children.push({ type: "dot:node", id: ids.get(node.id), key: node.id,
      position: { start: at.start }, props: { ...node.attributes, ...(node.label === undefined ? {} : { label: node.label }) } });
  }
  for (const [i,edge] of graph.edges.entries()) {
    children.push({ type: "dot:edge", id: "e" + i, position: { start: edges[i].start },
      props: { ...edge.attributes, ...(edge.label === undefined ? {} : { label: edge.label }) },
      ends: [{ role: "tail", ref: ids.get(edge.from) }, { role: "head", ref: ids.get(edge.to) }] });
  }
  for (const t of tokens) if (t.kind === "comment") {
    children.push({ type: "core:comment", position: { start: t.start }, props: { text: t.text } });
  }
  const doc = { scieng: version, source: { type: "dot", bytes: Buffer.byteLength(source) },
    vocabularies: { dot: { ...version, id: "dot", required: true } },
    root: { type: "dot:graph", id: "#root", props, children } };
  return readModel(JSON.stringify(doc), {}, registry).model;
}

/** Emit a fresh graph from a checked tree. Embedded source text is never an input to this writer. */
export function writeDot(doc: Model): string {
  const { props = {}, children = [] } = doc.root;
  const lines = [(props.directed ? "digraph " : "graph ") + quote(props.name) + " {"];
  for (const key of ["rankdir","layout","overlap"]) {
    if (props[key] !== undefined) lines.push(key + "=" + quote(props[key]) + ";");
  }
  const names = new Map(children.filter(n => n.type === "dot:node").map(n => [n.id,n.key]));
  for (const node of children) {
    if (node.type === "core:comment") continue;
    const values = Object.entries(node.props ?? {}).map(([k,v]) => {
      if (!attributes.includes(k)) throw Error("unsupported graph slot");
      return k + "=" + quote(v);
    });
    const get = (role: string) => quote(names.get(node.ends!.find(e => e.role === role)!.ref as string));
    const head = node.type === "dot:node" ? quote(node.key) :
      get("tail") + (props.directed ? " -> " : " -- ") + get("head");
    lines.push(head + (values.length ? " [" + values.join(",") + "]" : "") + ";");
  }
  return [...lines, "}"].join("\n");
}
