import { tokenize } from "./dot/route.ts";
import type { Model, Element } from "../../../src/model/reader.ts";

export type Range = { start: number; end: number } & ({ kind: "typed"; pointer: string } | { kind: "syntax" });

function span(start: number, end: number, pointer?: string): Range {
  return pointer ? { start, end, kind: "typed", pointer } : { start, end, kind: "syntax" };
}

function plain(s: string) {
  return s.startsWith('"') ? s.slice(1,-1).replace(/\\"/g,'"') : s;
}

/** Resolve assignment names and values together, including defaults materialized by Graphviz. */
export function dotRanges(source: string, doc: Model, prefix = "", base = 0) {
  const tokens = tokenize(source);
  const code = tokens.filter(t => t.kind !== "comment" && !/^\s/.test(t.text));
  const paths = new Map<typeof tokens[number], string>();
  const root = prefix + "/root";
  const nodes = new Map<string,string>();
  const byOffset = new Map<number,string>();
  const targets = new Map<string,string>();
  function attrs(node: Element, path: string, group: string) {
    for (const [k,v] of Object.entries(node.props ?? {})) {
      targets.set(JSON.stringify([group,k,v]), path + "/props/" + k);
    }
  }
  attrs(doc.root,root,"graph");
  for (const [index,node] of (doc.root.children ?? []).entries()) {
    const p = root + "/children/" + index;
    const position = node.position as { start: { offset: number } };
    byOffset.set(position.start.offset,p);
    if (node.type === "dot:node") nodes.set(String(node.key),p);
    attrs(node,p,node.type.slice(4));
  }
  if (plain(code[1].text) !== doc.root.props?.name || code[2].text !== "{") throw Error("unmatched graph");
  paths.set(code[0],root + "/props/directed");
  paths.set(code[1],root + "/props/name");
  let group = "graph";
  let current: string | undefined;
  for (let i = 3; i < code.length; i++) {
    const token = code[i];
    const word = plain(token.text);
    if (token.text === "node" || token.text === "edge") {
      group = token.text;
      current = undefined;
    } else if (token.text === "->" || token.text === "--") {
      group = "edge";
      current = byOffset.get(token.start.offset);
      if (!current) throw Error("unmatched arrow");
      paths.set(token,current + "/ends");
    } else if (token.text === ";") {
      group = "graph";
      current = undefined;
    } else if (code[i+1]?.text === "=") {
      const value = code[i+2];
      const literal = plain(value.text);
      let pointer = targets.get(JSON.stringify([group,word,literal]));
      if (current) {
        const node = doc.root.children![Number(current.split("/").at(-1))];
        if (node.props?.[word] !== literal) throw Error("unmapped attribute value");
        pointer = current + "/props/" + word;
      }
      if (!pointer) throw Error("unmapped assignment");
      paths.set(token,pointer);
      paths.set(value,pointer);
      i += 2;
    } else if (token.kind === "word") {
      const path = nodes.get(word);
      if (!path) throw Error("unmapped node");
      paths.set(token,path + "/key");
      if (group !== "edge") {
        current = path;
        group = "node";
      }
    }
  }
  return tokens.map(token => {
    let path = paths.get(token);
    if (token.kind === "comment") {
      const node = byOffset.get(token.start.offset);
      if (!node) throw Error("unmapped comment");
      path = node + "/props/text";
    }
    if (!path && token.kind !== "syntax") throw Error("DOT gap");
    const range = span(base, base + token.bytes,path);
    base += token.bytes;
    return range;
  });
}

/** Consume the exact subset of Markdown markers in the sample. Gaps cannot become syntax. */
export function pageRanges(source: string, doc: Model) {
  const ranges: Range[] = [];
  let offset = 0, bytes = 0;
  function take(text: string, pointer?: string) {
    if (!text || !source.startsWith(text,offset)) throw Error("Markdown gap at " + offset);
    const end = bytes + Buffer.byteLength(text);
    ranges.push(span(bytes,end,pointer));
    bytes = end;
    offset += text.length;
  }
  function inlines(node: Element, p: string) {
    for (const [i,child] of (node.children ?? []).entries()) {
      const path = p + "/children/" + i;
      if (child.type === "md:text") take(String(child.props!.text),path + "/props/text");
      else if (child.type === "md:link") {
        take("[");
        inlines(child,path);
        take("](");
        take(String(child.props!.url),path + "/props/url");
        take(")");
      } else {
        const marker = child.type === "md:strong" ? "**" : "*";
        take(marker);
        inlines(child,path);
        take(marker);
      }
    }
  }
  const fence = String.fromCharCode(96).repeat(3);
  for (const [i,node] of doc.root.children!.entries()) {
    const p = "/root/children/" + i;
    if (node.type === "core:embed") {
      take(fence);
      take("dot",p + "/source/type");
      take("\n");
      const original = (node.source as { text: string }).text;
      if (!source.startsWith(original,offset)) throw Error("fence gap");
      ranges.push(...dotRanges(original,node as unknown as Model,p,bytes));
      bytes += Buffer.byteLength(original);
      offset += original.length;
      take(fence);
    } else {
      if (node.type === "md:heading") {
        take("#".repeat(Number(node.props!.level)),p + "/props/level");
        take(" ");
      }
      inlines(node,p);
    }
    while (source[offset] === "\n") take("\n");
  }
  if (offset !== source.length) throw Error("trailing Markdown gap");
  return ranges;
}
