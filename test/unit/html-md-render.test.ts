import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { capabilities, render, type SciengConfig } from "../../src/index.ts";
import { convertPage } from "../../src/html/md.ts";
import type { FetchImage } from "../../src/html/images.ts";
import { readAsLabelled } from "../support/xml-label.ts";

const decoder = new TextDecoder();
const browserPath = process.env.SCIENG_BROWSER ?? "";
const haveBrowser = browserPath !== "" && existsSync(browserPath);
if (!haveBrowser) {
  console.log(`html browser tests skipped: SCIENG_BROWSER is ${browserPath === "" ? "not set" : `not an existing file (${browserPath})`}`);
}

/** One html to md render through the public render function. */
async function md(source: string, options?: Record<string, unknown>, config?: Partial<SciengConfig>) {
  const out = await render({ type: "html", format: "md", source, options }, config);
  return { text: decoder.decode(out.bytes), mime: out.mime, backend: out.backend, warnings: out.warnings, assets: out.assets ?? [] };
}

const PNG_BYTES = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]);
const PNG_B64 = Buffer.from(PNG_BYTES).toString("base64");
const REMOTE = "https://img.sciengjs.invalid/a.jpg";
/** The remote URL as an image destination writes it: the colon after the scheme gets a backslash. */
const REMOTE_MD = "https\\://img.sciengjs.invalid/a.jpg";
const SCRIPT_PAGE = '<body><div id="d"></div><script>document.getElementById("d").textContent = "SCRIPT-BUILT";</script></body>';

describe("html to md through render()", () => {
  test("the markdown comes back with the text markdown mime", async () => {
    const out = await md("<h2>Title</h2><p>Body</p>");
    expect(out.text).toBe("## Title\n\nBody\n");
    expect(out.mime).toBe("text/markdown; charset=utf-8");
    expect(out.backend).toBe("html/md");
    expect(out.assets).toEqual([]);
  });

  test("capabilities lists html to md as ready in the html stage", async () => {
    const cap = (await capabilities()).find((c) => c.type === "html" && c.format === "md");
    expect(cap).toMatchObject({ stage: "html", ready: true });
  });

  test("an unknown option rejects with E_INPUT", async () => {
    await expect(md("<p>x</p>", { nope: 1 })).rejects.toMatchObject({ code: "E_INPUT" });
  });

  test("a data: image becomes image-1.png with no network", async () => {
    const out = await md(`<p><img alt="dot" src="data:image/png;base64,${PNG_B64}"></p>`, { downloadImages: true }, { allowNetwork: "none" });
    expect(out.text).toBe("![dot](image-1.png)\n");
    expect(out.assets.map((a) => a.name)).toEqual(["image-1.png"]);
    expect(out.assets[0]?.mime).toBe("image/png");
    expect(Array.from(out.assets[0]?.bytes ?? [])).toEqual(Array.from(PNG_BYTES));
    expect(out.warnings).toEqual([]);
  });

  describe("the encoding label of an SVG image asset", () => {
    const SVG = '<svg xmlns="http://www.w3.org/2000/svg"><text>\u00e9\u65e5\u672c\u00a0x</text></svg>';
    const declared = (label: string | undefined): string =>
      `${label === undefined ? '<?xml version="1.0"?>' : `<?xml version="1.0" encoding="${label}"?>`}\n${SVG}`;
    const page = (labels: Array<string | undefined>): string =>
      `<p>${labels.map((label, n) => `<img alt="${n}" src="data:image/svg+xml,${encodeURIComponent(declared(label))}">`).join("")}</p>`;

    test("a reader that obeys the label of a saved SVG reads the text that the sanitiser checked", async () => {
      const labels = ["Shift_JIS", "EUC-JP", "Big5", "GBK", "gb18030", "EUC-KR", "ISO-8859-1", "UTF-16"];
      const out = await md(page(labels), { downloadImages: true }, { allowNetwork: "none" });
      expect(out.assets.map((a) => [a.name, readAsLabelled(a.bytes)])).toEqual(out.assets.map((a) => [a.name, decoder.decode(a.bytes)]));
      expect(out.assets.map((a) => [a.name, a.mime, decoder.decode(a.bytes)])).toEqual(
        labels.map((_, n) => [`image-${n + 1}.svg`, "image/svg+xml", declared("UTF-8")]),
      );
      expect(out.warnings).toEqual(labels.map((label, n) => `image-${n + 1}.svg: the encoding ${label} of the XML declaration was changed to UTF-8`));
    });

    test("a saved SVG with no label or a UTF-8 label keeps its bytes", async () => {
      const labels = [undefined, "UTF-8", "utf-8", "utf8"];
      const out = await md(page(labels), { downloadImages: true }, { allowNetwork: "none" });
      expect(out.assets.map((a) => [a.name, Array.from(a.bytes)])).toEqual(
        labels.map((label, n) => [`image-${n + 1}.svg`, Array.from(new TextEncoder().encode(declared(label)))]),
      );
      expect(out.warnings).toEqual([]);
    });
  });

  test("a remote image is kept with a warning when the network rule denies it", async () => {
    const out = await md(`<p><img alt="x" src="${REMOTE}"></p>`, { downloadImages: true }, { allowNetwork: "tex-bundles" });
    expect(out.text).toBe(`![x](${REMOTE_MD})\n`);
    expect(out.assets).toEqual([]);
    expect(out.warnings).toHaveLength(1);
    expect(out.warnings[0]).toContain(REMOTE);
  });

  test("an inline svg asset gives the warnings of the SVG sanitiser", async () => {
    const out = await md('<p><svg><g onclick="x"/></svg></p>');
    expect(out.text).toBe("![](image-1.svg)\n");
    expect(decoder.decode(out.assets[0]?.bytes)).toBe('<svg xmlns="http://www.w3.org/2000/svg"><g/></svg>');
    expect(out.warnings).toEqual(["image-1.svg: an attribute onclick of g was removed"]);
  });

  test("a link and an image with a URL that is not allowed become text, with one warning each", async () => {
    const out = await md('<p><a href="javascript:x">t</a> <img alt="a" src="data:text/html,x"> <a href="vbscript:y">u</a></p>');
    expect(out.text).toBe("t a u\n");
    expect(out.warnings).toEqual([
      "a link with a URL that is not allowed is shown as its text",
      "an image with a URL that is not allowed is shown as its alt text",
    ]);
  });

  test("a remote image is not downloaded without downloadImages", async () => {
    const out = await md(`<p><img alt="x" src="${REMOTE}"></p>`, undefined, { allowNetwork: "tex-bundles,images" });
    expect(out.text).toBe(`![x](${REMOTE_MD})\n`);
    expect(out.warnings).toEqual([]);
  });

  test("without browser: true the script-built content is absent", async () => {
    const out = await md(SCRIPT_PAGE);
    expect(out.text).not.toContain("SCRIPT-BUILT");
  });

  test("browser: true without a browser executable rejects with E_STAGE_MISSING", async () => {
    if (process.env.SCIENG_BROWSER) return;
    await expect(md(SCRIPT_PAGE, { browser: true })).rejects.toMatchObject({ code: "E_STAGE_MISSING" });
  });

  (haveBrowser ? test : test.skip)("browser: true converts the script-built page to the script content", async () => {
    const out = await md(SCRIPT_PAGE, { browser: true }, { browser: browserPath });
    expect(out.text).toContain("SCRIPT-BUILT");
    // A headless browser start can take more than the 5 s default of bun test on a CI runner.
  }, 30000);
});

describe("convertPage image download rules", () => {
  const ok = (mime: string): FetchImage => async () => ({ bytes: Uint8Array.from([1, 2, 3]), mime });

  test("an allowed remote image is fetched and saved as image-1 with its extension", async () => {
    const fetched: string[] = [];
    const fetchImage: FetchImage = async (url) => {
      fetched.push(url);
      return { bytes: Uint8Array.from([255, 216]), mime: "image/jpeg" };
    };
    const out = await convertPage(`<p><img alt="" src="${REMOTE}"></p>`, { downloadImages: true, allowNetwork: "tex-bundles,images", fetchImage });
    expect(fetched).toEqual([REMOTE]);
    expect(out.markdown).toBe("![](image-1.jpg)\n");
    expect(out.assets.map((a) => a.name)).toEqual(["image-1.jpg"]);
    expect(out.warnings).toEqual([]);
  });

  test("a denied remote image is never fetched", async () => {
    const fetched: string[] = [];
    const fetchImage: FetchImage = async (url) => {
      fetched.push(url);
      return { bytes: new Uint8Array(0), mime: "image/png" };
    };
    const out = await convertPage(`<img src="${REMOTE}">`, { downloadImages: true, allowNetwork: "tex-bundles", fetchImage });
    expect(fetched).toEqual([]);
    expect(out.markdown).toBe(`![](${REMOTE_MD})\n`);
    expect(out.warnings).toHaveLength(1);
  });

  test("a failed download keeps the URL and warns", async () => {
    const fetchImage: FetchImage = async () => {
      throw new Error("offline");
    };
    const out = await convertPage(`<img src="${REMOTE}">`, { downloadImages: true, allowNetwork: "tex-bundles,images", fetchImage });
    expect(out.markdown).toBe(`![](${REMOTE_MD})\n`);
    expect(out.warnings).toHaveLength(1);
  });

  test("a downloaded http image links its asset, and an image with a URL that is not allowed becomes its alt text", async () => {
    const page = '<p><img alt="a" src="http://img.sciengjs.invalid/a.png"><img alt="b" src="javascript:x"></p>';
    const out = await convertPage(page, { downloadImages: true, allowNetwork: "tex-bundles,images", fetchImage: ok("image/png") });
    expect(out.markdown).toBe("![a](image-1.png)b\n");
    expect(out.assets.map((a) => a.name)).toEqual(["image-1.png"]);
    expect(out.warnings).toEqual([
      "the image javascript:x is not downloaded: only http and https images are fetched",
      "an image with a URL that is not allowed is shown as its alt text",
    ]);
  });

  test("a downloaded image of an unknown media type is named .bin", async () => {
    const out = await convertPage(`<img src="${REMOTE}">`, { downloadImages: true, allowNetwork: "tex-bundles,images", fetchImage: ok("application/x-odd") });
    expect(out.assets.map((a) => a.name)).toEqual(["image-1.bin"]);
  });

  test("the scheme of a data: URL is read in any case", async () => {
    const page = `<p><img alt="a" src="DATA:image/png;base64,${PNG_B64}"><img alt="b" src="Data:image/png;base64,${PNG_B64}"></p>`;
    const out = await convertPage(page, { downloadImages: true, allowNetwork: "none" });
    expect(out.markdown).toBe("![a](image-1.png)![b](image-2.png)\n");
    expect(out.assets.map((a) => [a.name, Array.from(a.bytes)])).toEqual([
      ["image-1.png", Array.from(PNG_BYTES)],
      ["image-2.png", Array.from(PNG_BYTES)],
    ]);
    expect(out.warnings).toEqual([]);
  });

  const SVG_NS = "http://www.w3.org/2000/svg";
  const svgOk = (text: string): FetchImage => async () => ({ bytes: new TextEncoder().encode(text), mime: "image/svg+xml" });

  test("an SVG image from a data: URL or from the network goes through the SVG sanitiser", async () => {
    const svg = `<svg xmlns="${SVG_NS}"><g onclick="x"/><rect width="1" height="1"/></svg>`;
    const page = `<p><img alt="a" src="data:image/svg+xml,${encodeURIComponent(svg)}"><img alt="b" src="${REMOTE}"></p>`;
    const out = await convertPage(page, { downloadImages: true, allowNetwork: "tex-bundles,images", fetchImage: svgOk(svg) });
    expect(out.markdown).toBe("![a](image-1.svg)![b](image-2.svg)\n");
    const clean = `<svg xmlns="${SVG_NS}"><g/><rect width="1" height="1"/></svg>`;
    expect(out.assets.map((a) => [a.name, a.mime, decoder.decode(a.bytes)])).toEqual([
      ["image-1.svg", "image/svg+xml", clean],
      ["image-2.svg", "image/svg+xml", clean],
    ]);
    expect(out.warnings).toEqual(["image-1.svg: an attribute onclick of g was removed", "image-2.svg: an attribute onclick of g was removed"]);
  });

  test("an SVG image that the SVG sanitiser refuses is not saved, with a warning", async () => {
    const bad = `<svg xmlns="${SVG_NS}"><g></svg>`;
    const data = `data:image/svg+xml,${encodeURIComponent(bad)}`;
    const page = `<p><img alt="a" src="${data}"><img alt="b" src="${REMOTE}"></p>`;
    const out = await convertPage(page, { downloadImages: true, allowNetwork: "tex-bundles,images", fetchImage: svgOk(bad) });
    expect(out.assets).toEqual([]);
    expect(out.markdown).toBe(`a![b](${REMOTE_MD})\n`);
    expect(out.warnings.filter((w) => w.includes("is not saved"))).toHaveLength(2);
    expect(out.warnings[0]?.startsWith(`the image ${data} is not saved: `)).toBe(true);
    expect(out.warnings[1]?.startsWith(`the image ${REMOTE} is not saved: `)).toBe(true);
  });

  test("a data: URL of a type that is not an image is not saved, with a warning", async () => {
    const out = await convertPage('<p><img alt="h" src="data:text/html,%3Cb%3Ex"></p>', { downloadImages: true, allowNetwork: "none" });
    expect(out.assets).toEqual([]);
    expect(out.markdown).toBe("h\n");
    expect(out.warnings).toEqual([
      "the image data:text/html,%3Cb%3Ex is not saved: the data URL is text/html, not an image",
      "an image with a URL that is not allowed is shown as its alt text",
    ]);
  });

  test("an SVG image that is not UTF-8 text is not saved, with a warning", async () => {
    const fetchImage: FetchImage = async () => ({ bytes: Uint8Array.from([0x3c, 0x73, 0x76, 0x67, 0xff, 0x3e]), mime: "image/svg+xml" });
    const out = await convertPage(`<img alt="b" src="${REMOTE}">`, { downloadImages: true, allowNetwork: "tex-bundles,images", fetchImage });
    expect(out.assets).toEqual([]);
    expect(out.warnings).toEqual([`the image ${REMOTE} is not saved: the SVG is not UTF-8 text`]);
  });
});
