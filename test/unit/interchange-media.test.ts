import { afterAll, describe, expect, test } from "bun:test";
import { fromSvg, pngSvg, renderMedia } from "../../src/interchange/media.ts";
import { webpSize } from "../../src/interchange/media-webp.ts";
import { sanitizeSvg } from "../../src/svg/safe.ts";
import type { WorkerJob } from "../../src/worker/protocol.ts";
import { makeAssetsFolder, makeScratch, realFiles, removeScratch } from "../support/assets-fixture.ts";
import { jpegHeader, pngHeader, tinyPng } from "../support/notebook-images.ts";
import { decodePng } from "../support/png-decode.ts";
import { returned } from "../support/rejections.ts";
import { testSettings } from "../support/settings.ts";

const scratch = makeScratch("scieng-media-");
afterAll(() => removeScratch(scratch));
const assetsUrl = makeAssetsFolder(scratch, "assets", realFiles());

function request(source: string | Uint8Array, format: WorkerJob["request"]["format"]): WorkerJob["request"] {
  return { type: "dot", source, format, options: {}, settings: testSettings({ assetsUrl }) };
}

const text = (out: { bytes: Uint8Array }): string => new TextDecoder().decode(out.bytes);

describe("visual outputs of a model image", () => {
  const hostile = '<svg width="3" height="2" onload="alert(1)"><script>bad()</script>' +
    '<a href="https://example.org"><rect width="3" height="2" fill="red"/></a>' +
    '<a xlink:href="other.svg"><text>A &amp; B</text></a><image href="file:///secret"/></svg>';

  test("the root, both link spellings and descendants are checked before HTML or SVG leaves the worker", async () => {
    for (const format of ["html", "svg"] as const) {
      const out = await renderMedia("svg", request(hostile, format));
      const svg = text(out);
      expect(svg).toContain('<rect width="3" height="2" fill="red"/>');
      expect(svg).toContain("A &amp; B");
      expect(svg).not.toMatch(/script|onload|example\.org|other\.svg|secret/);
      expect(svg).toContain('xmlns="http://www.w3.org/2000/svg"');
      expect(out.warnings?.join(" ")).toContain("href");
      if (format === "html") expect(svg).toContain("Content-Security-Policy");
    }
  });

  test("generated SVG is sanitised too and rasterised with its real colours", async () => {
    const source = hostile.replace(/<text>.*<\/text>/, "");
    const out = await fromSvg(source, request("", "png"));
    expect(out.warnings?.join(" ")).toContain("onload");
    const png = decodePng(out.bytes);
    expect([png.width, png.height]).toEqual([3, 2]);
    expect([...png.rgba.slice(0, 4)]).toEqual([255, 0, 0, 255]);
  });

  test("the image route preserves local links and leaves the general sanitizer's link policy unchanged", async () => {
    const svg = '<svg><a href="#box"><rect id="box"/></a><a href="page.html"/></svg>';
    const out = text(await renderMedia("svg", request(svg, "svg")));
    expect(out).toContain('href="#box"');
    expect(out).not.toContain("page.html");
    expect(sanitizeSvg(svg).svg).toContain("page.html");
  });

  test("neither mismatched data nor malformed XML is rendered", async () => {
    for (const source of ["<html/>", "<svg/><script/>", "<svg>", new Uint8Array()]) {
      await expect(renderMedia("svg", request(source, "svg"))).rejects.toMatchObject({ code: "E_INPUT" });
    }
    await expect(renderMedia("jpeg", request("bad", "svg"))).rejects.toMatchObject({ code: "E_INPUT" });
    await expect(renderMedia("png", request(jpegHeader(2, 3), "svg"))).rejects.toMatchObject({ code: "E_INPUT" });
    await expect(renderMedia("jpeg", request(tinyPng(), "jpeg"))).rejects.toMatchObject({ code: "E_INPUT" });
    await expect(fromSvg("<svg/>", request("", "glb"))).rejects.toMatchObject({ code: "E_UNSUPPORTED" });
  });

  test("PNG and JPEG retain their checked bytes and canvas size", async () => {
    for (const type of ["png", "jpeg"] as const) {
      const bytes = type === "png" ? tinyPng(2, 3) : jpegHeader(2, 3);
      const embedded = text(await renderMedia(type, request(bytes, "html")));
      expect(embedded).toContain(`data:image/${type};base64,${Buffer.from(bytes).toString("base64")}`);
      expect(embedded).toContain('width="2" height="3"');
      expect((await renderMedia(type, request(bytes, type))).bytes).toEqual(bytes);
    }
    expect(() => pngSvg(pngHeader(8193, 1))).toThrow(/8192/);
    expect(() => pngSvg(pngHeader(4097, 4096))).toThrow(/16777216/);
    const png = await fromSvg(pngSvg(tinyPng(2, 3, [0, 255, 0])), request("", "png"));
    expect([...decodePng(png.bytes).rgba.slice(0, 4)]).toEqual([0, 255, 0, 255]);
  });
});

function chunk(name: string, payload: number[]): Buffer {
  const bytes = Buffer.alloc(8 + payload.length + payload.length % 2);
  bytes.write(name);
  bytes.writeUInt32LE(payload.length, 4);
  bytes.set(payload, 8);
  return bytes;
}

function webp(...chunks: Buffer[]): Buffer {
  const bytes = Buffer.concat([Buffer.from("RIFF    WEBP"), ...chunks]);
  bytes.writeUInt32LE(bytes.length - 8, 4);
  return bytes;
}

describe("WebP dimensions before the browser decoder", () => {
  const lossy = chunk("VP8 ", [0, 0, 0, 0x9d, 1, 0x2a, 52, 0xc1, 2, 0x80]);
  const lossless = chunk("VP8L", [0x2f, 51, 65, 0, 0]);
  const extended = chunk("VP8X", [0, 0, 0, 0, 51, 1, 0, 1, 0, 0]);

  test("lossy, lossless and extended containers agree, even with padding", () => {
    for (const bytes of [webp(lossy), webp(lossless), webp(extended, chunk("ICCP", [1]), lossless)]) {
      expect(returned(() => webpSize(bytes))).toEqual({ width: 308, height: 2 });
    }
  });

  test("the exact area limit and side limit are allowed", () => {
    expect(returned(() => webpSize(webp(chunk("VP8L", [0x2f, 255, 207, 255, 3]))))).toEqual({ width: 4096, height: 4096 });
    expect(returned(() => webpSize(webp(chunk("VP8L", [0x2f, 255, 31, 0, 0]))))).toEqual({ width: 8192, height: 1 });
    expect(returned(() => webpSize(webp(chunk("VP8L", [0x2f, 0, 192, 255, 7]))))).toEqual({ width: 1, height: 8192 });
  });

  test("invalid sizes, signatures, frame lengths and conflicting canvases fail", () => {
    const wrongRiff = webp(lossy);
    wrongRiff[0] = 0;
    const wrongWebp = webp(lossless);
    wrongWebp[8] = 0;
    const truncated = webp(lossless);
    truncated.writeUInt32LE(42, 16);
    const wrongSize = webp(lossless);
    wrongSize.writeUInt32LE(42, 4);
    for (const bytes of [Buffer.alloc(0), wrongSize, wrongRiff, wrongWebp, truncated, webp(lossless).subarray(0, 25),
      webp(chunk("VP8X", [0, 0, 0, 0, 51, 1, 0, 1, 0, 0, 0, 0]), lossless),
      webp(), webp(extended), webp(extended, extended, lossless), webp(lossless, lossy), webp(lossy, lossless),
      webp(chunk("VP8L", [0x2f])), webp(chunk("VP8L", [0, 0, 0, 0, 0])), webp(chunk("VP8X", [0]), lossless),
      webp(chunk("VP8 ", [0, 0, 0, 0x9d, 1, 0x2a, 0, 0, 1, 0])), webp(chunk("VP8 ", [0, 0, 0, 0x9d, 1, 0x2a, 1, 0, 0, 0])),
      webp(extended, chunk("VP8L", [0x2f, 51, 1, 0, 0])), webp(extended, chunk("VP8L", [0x2f, 0, 64, 0, 0])),
      webp(chunk("VP8 ", Array(10).fill(0))), webp(extended, chunk("VP8L", [0x2f, 0, 0, 0, 0]))]) {
      expect(() => webpSize(bytes)).toThrow(/WebP/);
    }
  });

  test("side, area and byte limits and animation are checked ahead of rendering", async () => {
    const wide = webp(chunk("VP8L", [0x2f, 0, 32, 0, 0]));
    const tall = webp(chunk("VP8L", [0x2f, 0, 0, 0, 8]));
    const large = webp(chunk("VP8L", [0x2f, 0, 208, 255, 3]));
    for (const bytes of [wide, tall, large, Buffer.alloc(4194305)]) {
      await expect(renderMedia("webp", request(bytes, "html"))).rejects.toMatchObject({ code: "E_LIMIT" });
    }
    for (const tag of [chunk("VP8X", [2, 0, 0, 0, 0, 0, 0, 0, 0, 0]), chunk("ANIM", []), chunk("ANMF", [])]) {
      await expect(renderMedia("webp", request(webp(tag), "html"))).rejects.toMatchObject({ code: "E_UNSUPPORTED" });
    }
  });

  test("identity preserves the source and decoding requires a configured browser", async () => {
    const bytes = webp(lossy);
    expect((await renderMedia("webp", request(bytes, "webp"))).bytes).toEqual(bytes);
    await expect(renderMedia("webp", request(bytes, "png"))).rejects.toMatchObject({ code: "E_STAGE_MISSING" });
  });
});
