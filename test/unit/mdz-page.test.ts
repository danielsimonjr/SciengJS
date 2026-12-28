// The static page of an MDZ archive (issue 352).
import { describe, expect, test } from "bun:test";
import { MAX_IMAGE_BYTES } from "../../src/ipynb/image.ts";
import { LIMITS } from "../../src/limits.ts";
import { buildDocument } from "../../src/markdown/document.ts";
import { MAX_DOCUMENT_WARNINGS } from "../../src/markdown/reader.ts";
import type { MdzDocument } from "../../src/mdz/archive.ts";
import { mdzPage } from "../../src/mdz/page.ts";
import { jpegHeader, pngHeader, tinyPng } from "../support/notebook-images.ts";
import { rejectionOf, resolved } from "../support/rejections.ts";
import { testSettings } from "../support/settings.ts";

const settings = testSettings({});
const png = tinyPng(2, 3);
const encoded = Buffer.from(png).toString("base64");

function document(markdown: string, files: Record<string, Uint8Array> = {}, images: unknown[] = []): MdzDocument {
  return { entryPoint: "document.md", markdown, files: new Map(Object.entries(files)), manifest: { assets: { images } }, warnings: [] };
}

describe("the offline MDZ page", () => {
  test("archive and entry-relative paths, MIME declarations and escaped alt text", async () => {
    const doc = document(
      '# ![](assets/figure)\n\n**![a "quote" & b](./my%20photo.jpg)** ![root](../assets/figure)',
      { "assets/figure": png, "chapter/my photo.jpg": jpegHeader(2, 1) },
      [{ path: "assets/figure", mime_type: "image/png", alt_text: 'A <figure> "x"' }],
    );
    doc.entryPoint = "chapter/document.md";
    doc.warnings.push("archive warning");
    const page = await mdzPage(doc, false, settings);
    expect(page.warnings).toEqual(["archive warning"]);
    expect(page.html).toContain("Content-Security-Policy");
    expect(page.html).toContain("<title>A &lt;figure&gt; &quot;x&quot;</title>");
    expect(page.html).toContain('alt="a &quot;quote&quot; &amp; b"');
    expect(page.html).toContain('alt="root"');
    expect(page.html).toContain("data:image/jpeg;base64,");
    expect(page.html.split("data:image/png;base64," + encoded)).toHaveLength(3);
  });

  test("only MDZ resolves images, and only in Markdown text outside literals", async () => {
    const source = "`![code](a.png)`\n\n\\![escaped](a.png)\n\n```text\n![sample](a.png)\n```\n\n![picture](a.png)";
    const { html } = await mdzPage(document(source, { "a.png": png }), false, settings);
    expect(html.match(/<img /g)).toHaveLength(1);
    expect(html).toContain("<code>![code](a.png)</code>");
    expect(html).toContain("![sample](a.png)");
    expect((await buildDocument(source, false, settings)).html).not.toContain("<img ");
  });

  test("reference-style images resolve forward names outside code, including a still WebP", async () => {
    const webp = "UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==";
    const doc = document([
      "![photo][Chart] ![chart][] ![figure]", "", "```", "[chart]: other.png", "```", "",
      '[chart]: <my chart.webp> "title"', "[figure]: plot.png",
    ].join("\n"), { "my chart.webp": Buffer.from(webp, "base64"), "plot.png": png });
    const { html, warnings } = await mdzPage(doc, false, settings);
    expect(warnings).toEqual([]);
    expect(html.split("data:image/webp;base64," + webp)).toHaveLength(3);
    expect(html).toContain('alt="photo"');
    expect(html).toContain("data:image/png;base64," + encoded);
    expect(html).not.toContain("[figure]:");
    expect(html).toContain("[chart]: other.png");
  });

  test("no external resource, untrusted URL, path outside the archive or invalid image reaches an img element", async () => {
    const targets = ["https://example.org/x", "file:///a.png", "//host/a.png", "/a.png", "../a.png", "%2e%2e/a.png", "%Q", "missing", "bad.png",
      "a.PNG", "wrong", "a%5Cb.png", "bad.svg", "bad.webp", "data:image/png;base64," + encoded];
    const source = targets.map((url, i) => "![alt" + i + "](" + url + ")").join("\n") + "\n[site](https://example.org) [here](#here)";
    const doc = document(source, { "a.png": png, "bad.png": jpegHeader(2, 1), wrong: png, "bad.svg": Buffer.from("<html/>"), "bad.webp": png },
      [{ path: "wrong", mime_type: "image/jpeg" }]);
    const { html, warnings } = await mdzPage(doc, false, settings);
    expect(html).not.toMatch(/<img |example\.org|file:|data:image/);
    expect(html).toContain('href="#here"');
    for (const [i] of targets.entries()) expect(html).toContain("alt" + i);
    expect(warnings).toHaveLength(targets.length + 1);
  });

  test("sanitises local SVG and removes scripts, resource references and external links", async () => {
    const svg = '<svg width="4" height="4" onload="bad()"><script>alert(0)</script><image href="file:///a"/>' +
      '<a href="https://example.org"><rect width="4" height="4"/></a></svg>';
    const page = await mdzPage(document("![vector](a.svg)", { "a.svg": Buffer.from(svg) }), false, settings);
    const match = /data:image\/svg\+xml;base64,([^"]+)/.exec(page.html);
    expect(match).not.toBeNull();
    const clean = Buffer.from(match![1], "base64").toString();
    expect(clean).toContain("<rect");
    expect(clean).not.toMatch(/onload|script|example\.org|file:|bad/);
    expect(page.warnings.join(" ")).toContain("onload");
  });

  test("source and cached cell outputs are inert, including fences with diagram names", async () => {
    const markdown = [
      "# MathTS workbook", "", '::cell{language="mathts" id="cell-squares" frozen="true"}',
      "```mathts", "_x .^ 2", "```",
      '::cell{language="dot"}', "```dot", "invalid graph", "```",
      '::output{type="html"}', "```dot", "<script>bad()</script>", "```",
      '::output{type="image" mime="image/png" src="assets/plot.png"}',
      '::include[path="appendix.md"]', '::include[target="mdz://external"]',
      '::video[src="movie.mp4"]', "```text", '::include[path="literal.md"]', "```",
    ].join("\n");
    const doc = document(markdown, { "assets/plot.png": png, "appendix.md": Buffer.from("secret") });
    const { html } = await resolved(mdzPage(doc, true, settings));
    expect(html).toContain('<code class="language-mathts">_x .^ 2');
    expect(html).toContain('<code class="language-dot">invalid graph');
    expect(html).toContain("&lt;script&gt;bad()&lt;/script&gt;");
    expect(html).toContain("data:image/png;base64," + encoded);
    expect(html).toContain("[Included: appendix.md]");
    expect(html).toContain("[Included: mdz://external]");
    expect(html).toContain("::include[path=&quot;literal.md&quot;]");
    expect(html).not.toMatch(/<script|<video|class="diagram|secret/);
  });

  test("other diagrams render and follow the strict option", async () => {
    const good = document('```dot\ndigraph { a [URL="https://example.org"] }\n```');
    const { html } = await mdzPage(good, true, settings);
    expect(html).toContain('class="diagram"');
    expect(html).not.toContain('href="https://example.org"');
    const bad = document("```dot\ndigraph {\n```");
    expect((await mdzPage(bad, false, settings)).html).toContain('class="diagram-error"');
    expect((await rejectionOf(mdzPage(bad, true, settings))).code).toBe("E_INPUT");
  });

  test("bounds line counts, including CRLF and an optional final line end", async () => {
    const count = LIMITS.maxMdzLines.default;
    const lines = "\r\n".repeat(count - 1) + "end\r";
    expect((await mdzPage(document(lines), false, settings)).html).toContain("<p>end</p>");
    expect((await rejectionOf(mdzPage(document(lines + "overflow"), false, settings))).limit).toBe("maxMdzLines");
  });

  test("bounds the padded table cell count across tables and quoted blocks", async () => {
    const width = 100;
    const head = "h|".repeat(width) + "\n" + "-|".repeat(width) + "\n";
    const rows = "x\n".repeat(LIMITS.maxMdzCells.default / width - 1);
    const doc = document(head + rows + "\n> a|b\n> -|-\n");
    expect((await rejectionOf(mdzPage(doc, false, settings))).limit).toBe("maxMdzCells");
  });

  test("a long reference target is skipped before URL decoding", async () => {
    const doc = document("![left][a] ![right][a]\n\n[a]: " + "./".repeat(2048) + "a.png", { "a.png": png });
    const { html, warnings } = await mdzPage(doc, false, settings);
    expect(html).toContain("<p>left right</p>");
    expect(warnings).toHaveLength(2);
  });

  test("bounds failed lookups, individual images and repeated image data before building HTML", async () => {
    const many = document("![x](none)\n".repeat(MAX_DOCUMENT_WARNINGS + 2));
    expect((await mdzPage(many, false, settings)).warnings.at(-1)).toContain("2 more warnings");
    for (const image of [pngHeader(8193, 1), Buffer.alloc(MAX_IMAGE_BYTES + 1)]) {
      expect((await rejectionOf(mdzPage(document("![x](a.png)", { "a.png": image }), false, settings))).code).toBe("E_LIMIT");
    }
    const oversizedSvg = document("![x](a.svg)", { "a.svg": Buffer.alloc(MAX_IMAGE_BYTES + 1, 32) });
    expect((await rejectionOf(mdzPage(oversizedSvg, false, settings))).limit).toBe("maxEmbeddedImageBytes");
    const large = Buffer.alloc(MAX_IMAGE_BYTES);
    large.set(png);
    const doc = document("![x](a.png)\n".repeat(7), { "a.png": large });
    expect((await rejectionOf(mdzPage(doc, false, settings))).limit).toBe("maxTotalImageBytes");
    const repeated = document("![x](a.png)\n".repeat(257), { "a.png": png });
    expect((await rejectionOf(mdzPage(repeated, false, settings))).limit).toBe("maxEmbeddedImages");
  });
});
