/**
 * Shared MathJax liteAdaptor for this isolate and a fast iterative XML serializer for LiteElement trees.
 * Kept separate from `runtime.ts` so TeX-to-MathML and check paths do not load the SVG output jax.
 */
import { liteAdaptor } from "@mathjax/src/js/adaptors/liteAdaptor.js";
import { RegisterHTMLHandler } from "@mathjax/src/js/handlers/html.js";

type LiteAdaptor = ReturnType<typeof liteAdaptor>;

let cachedAdaptor: LiteAdaptor | undefined;

/** Returns the single registered liteAdaptor of this isolate. */
export function sharedAdaptor(): LiteAdaptor {
  if (cachedAdaptor === undefined) {
    cachedAdaptor = liteAdaptor();
    RegisterHTMLHandler(cachedAdaptor);
  }
  return cachedAdaptor;
}

interface LiteNodeLike {
  kind: string;
  value?: string;
  attributes?: Record<string, string>;
  children?: LiteNodeLike[];
}

const PCDATA_TAGS: Readonly<Record<string, boolean>> = {
  option: true,
  textarea: true,
  fieldset: true,
  title: true,
  style: true,
  script: true,
};

const SELF_CLOSING_TAGS: Readonly<Record<string, boolean>> = {
  area: true,
  base: true,
  br: true,
  col: true,
  command: true,
  embed: true,
  hr: true,
  img: true,
  input: true,
  keygen: true,
  link: true,
  menuitem: true,
  meta: true,
  param: true,
  source: true,
  track: true,
  wbr: true,
};

const DEFAULT_XMLNS: Readonly<Record<string, string>> = {
  svg: "http://www.w3.org/2000/svg",
  math: "http://www.w3.org/1998/Math/MathML",
  html: "http://www.w3.org/1999/xhtml",
};

function escapeXmlAttr(value: string): string {
  for (let i = 0; i < value.length; i++) {
    const c = value.charCodeAt(i);
    if (c === 38 || c === 34 || c === 60 || c === 62) {
      return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    }
  }
  return value;
}

function escapeXmlText(value: string): string {
  for (let i = 0; i < value.length; i++) {
    const c = value.charCodeAt(i);
    if (c === 38 || c === 60 || c === 62) {
      return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    }
  }
  return value;
}

interface CloseMarker {
  readonly close: true;
  readonly openIdx: number;
  readonly tag: string;
}

/**
 * Serializes a MathJax LiteElement tree to XML without per-node attribute/child array allocations.
 * Matches `liteAdaptor().serializeXML(node)` bit-for-bit, including `xmlns` defaults, PCDATA tags,
 * self-closing tags, and XML attribute/text escaping.
 */
export function serializeLiteXml(root: unknown): string {
  const parts: string[] = [];
  const stack: Array<LiteNodeLike | CloseMarker> = [root as LiteNodeLike];
  while (stack.length > 0) {
    const item = stack.pop()!;
    if ("close" in item) {
      if (parts.length === item.openIdx + 1) {
        const open = parts[item.openIdx]!;
        parts[item.openIdx] = open.slice(0, -1) + "/>";
      } else {
        parts.push(`</${item.tag}>`);
      }
      continue;
    }
    const kind = item.kind;
    if (kind === "#text") {
      const v = item.value ?? "";
      if (v.length > 0) parts.push(escapeXmlText(v));
      continue;
    }
    if (kind === "#comment") {
      const v = item.value ?? "";
      if (v.length > 0) parts.push(v);
      continue;
    }
    let open = "<" + kind;
    const attrs = item.attributes;
    let hasXmlns = false;
    if (attrs !== undefined) {
      for (const k in attrs) {
        if (!Object.hasOwn(attrs, k)) continue;
        if (k === "xmlns") hasXmlns = true;
        const raw = attrs[k];
        const s = typeof raw === "string" ? raw : String(raw);
        open += ` ${k}="${escapeXmlAttr(s)}"`;
      }
    }
    if (!hasXmlns && Object.hasOwn(DEFAULT_XMLNS, kind)) {
      open += ` xmlns="${DEFAULT_XMLNS[kind]}"`;
    }
    const children = item.children;
    if (Object.hasOwn(SELF_CLOSING_TAGS, kind) || children === undefined || children.length === 0) {
      parts.push(open + "/>");
      continue;
    }
    if (Object.hasOwn(PCDATA_TAGS, kind)) {
      let content = "";
      for (let i = 0; i < children.length; i++) {
        content += children[i]!.value ?? "";
      }
      if (content.length === 0) {
        parts.push(open + "/>");
      } else {
        parts.push(`${open}>${content}</${kind}>`);
      }
      continue;
    }
    const openIdx = parts.length;
    parts.push(open + ">");
    stack.push({ close: true, openIdx, tag: kind });
    for (let i = children.length - 1; i >= 0; i--) {
      stack.push(children[i]!);
    }
  }
  return parts.join("");
}
