import { bodyHtml, pageHtml, sourceAttributes } from "../../../../src/markdown/document.ts";
import { inlineSvg } from "../../../../src/markdown/inline-svg.ts";
import { readMarkdown, type Block, type CodeBlock } from "../../../../src/markdown/reader.ts";
import { linkAllowed, type Inline } from "../../../../src/markdown/inline.ts";
import { modelDotToSvg } from "../../../../src/graph/dot.ts";
import { readModel, type Element, type Model } from "../../../../src/model/reader.ts";
import type { Vocabulary } from "../../../../src/model/vocabulary.ts";
import { dotToModel, registry as dotRegistry, version, writeDot } from "../dot/route.ts";

const children = ["md:text","md:em","md:strong","md:code","md:break","md:link"];
export const registry: Record<string,Vocabulary> = {
  ...dotRegistry,
  md: { name: "md", kinds: {
    page: { props: {}, children: ["md:heading","md:paragraph","core:embed"] },
    heading: { props: { level: "int" }, children },
    paragraph: { props: {}, children },
    text: { props: { text: "text" } }, code: { props: { text: "text" } }, break: { props: {} },
    link: { props: { url: "text" }, children }, strong: { props: {}, children }, em: { props: {}, children },
  } },
};

function nativeInline(input: Inline): Element {
  const node: Element = { type: "md:" + input.kind };
  if ("children" in input) node.children = input.children.map(nativeInline);
  if ("text" in input) node.props = { text: input.text };
  if ("url" in input) node.props = { url: input.url };
  return node;
}

export async function markdownToModel(source: string): Promise<Model> {
  const doc = readMarkdown(source);
  if (doc.hidden || doc.warnings.length) throw Error("unmapped Markdown warning");
  const blocks: Element[] = [];
  for (const block of doc.blocks) {
    if (block.kind === "code" && block.language === "dot") {
      const embedded = await dotToModel(block.text);
      blocks.push({ ...embedded, type: "core:embed", position: { start: { line: block.line } },
        source: { type: "dot", bytes: Buffer.byteLength(block.text), text: block.text } });
    } else if (block.kind === "heading" || block.kind === "paragraph") {
      blocks.push({ type: "md:" + block.kind, children: block.inlines.map(nativeInline),
        props: block.kind === "heading" ? { level: block.level } : {} });
    } else throw Error("outside the Markdown slice");
  }
  return readModel(JSON.stringify({ scieng: version, source: { type: "markdown", bytes: Buffer.byteLength(source) },
    vocabularies: { md: { ...version, required: true, id: "md" } }, root: { type:"md:page", children: blocks } }), {}, registry).model;
}

function inline(node: Element): Inline {
  const kind = node.type.slice(3);
  if (kind === "text" || kind === "code") return { kind, text: String(node.props!.text) };
  if (kind === "break") return { kind };
  const children = (node.children ?? []).map(inline);
  if (kind === "em" || kind === "strong") return { kind, children };
  const url = String(node.props?.url);
  if (kind !== "link" || !linkAllowed(url)) throw Error("invalid link");
  return { kind, url, children };
}

export async function renderChecked(model: Model) {
  const blocks: Block[] = [];
  const drawings = new Map<CodeBlock,string>();
  const svgs: string[] = [];
  if (model.root.type !== "md:page") throw Error("expected a page");
  for (const node of model.root.children ?? []) {
    if (node.type === "core:embed") {
      if (svgs.length >= 64 || (node.root as Element).type !== "dot:graph") throw Error("outside the fence slice");
      const generated = writeDot(node as unknown as Model);
      const svg = await modelDotToSvg(generated);
      const original = (node.source as { text?: string }).text;
      const block: CodeBlock = { kind: "code", language: "dot", text: original ?? generated,
        line: (node.position as { start: { line:number } }).start.line };
      blocks.push(block);
      svgs.push(svg.svg);
      const prefix = "sciengjs-" + svgs.length + "-";
      drawings.set(block, '<div class="diagram" ' + sourceAttributes("dot", block.text) + '>' + inlineSvg(svg.svg, prefix) + "</div>");
    } else {
      const inlines = (node.children ?? []).map(inline);
      if (node.type === "md:heading") {
        const level = Number(node.props?.level);
        if (!(level >= 1 && level <= 6)) throw Error("invalid heading level");
        blocks.push({ kind: "heading", level, inlines });
      } else blocks.push({ kind: "paragraph", inlines });
    }
  }
  return { html: pageHtml(bodyHtml(blocks, b => drawings.get(b))), svgs };
}

export async function renderPage(model: Model) {
  return renderChecked(readModel(JSON.stringify(model), {}, registry).model);
}
