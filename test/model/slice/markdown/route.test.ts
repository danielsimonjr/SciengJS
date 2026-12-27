import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { buildDocument } from "../../../../src/markdown/document.ts";
import { dotToSvg } from "../../../../src/graph/dot.ts";
import { testSettings } from "../../../support/settings.ts";
import { markdownToModel, renderPage } from "./route.ts";

const source = readFileSync(new URL("../../../corpus/markdown/report.md", import.meta.url), "utf8").split("```mermaid")[0];
const settings = testSettings({ allowNetwork: "none" });

test("the embedded DOT tree draws the same fence with and without source text", async () => {
  const native = await buildDocument(source, true, settings);
  const model = await markdownToModel(source);
  const embed = model.root.children!.at(-1)!;
  expect(embed.type).toBe("core:embed");
  const src = embed.source as { text?: string };
  const original = await dotToSvg(src.text!);
  expect((await renderPage(model)).html).toBe(native.html);
  delete src.text;
  expect((await renderPage(model)).svgs).toEqual([original.svg]);
  const graph = embed.root as typeof model.root;
  const pump = graph.children!.find(node => node.key === "pump")!;
  pump.props = { label: "Replacement" };
  const { html } = await renderPage(model);
  expect(html).toContain("Replacement");
});

test("untrusted link targets are filtered again on model input", async () => {
  const model = await markdownToModel("[safe](#abc)\n");
  const link = model.root.children![0].children![0];
  link.props!.url = "javascript:alert(0)";
  await expect(renderPage(model)).rejects.toThrow("link");
});
