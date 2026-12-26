import { describe, expect, test } from "bun:test";
import {
  checkImageSize,
  DEFAULT_QUALITY,
  IMAGE_FORMATS,
  isImageFormat,
  MAX_DEVICE_PIXELS,
  MAX_JPEG_SIDE,
  MAX_WEBP_SIDE,
  parseImageOptions,
  parsePngOptions,
  rasterFormatOf,
  readQuality,
} from "../../src/browser/input.ts";
import { encoding, RASTER_UNIT_FACTOR, RASTER_UNITS_SCRIPT } from "../../src/browser/render.ts";
import { capabilitiesWithRegistry } from "../../src/core.ts";
import { checkOptions, OPTION_TABLE, type OptionSpec } from "../../src/options.ts";
import { PAIRS, findPair } from "../../src/pairs.ts";
import { DEFAULT_REGISTRY } from "../../src/registry.ts";
import { BINARY_INPUT_TYPES, OUTPUT_FORMATS, type InputType } from "../../src/types.ts";
import { rejection, rejectionOf, returned } from "../support/rejections.ts";
import { ISOLATED_CONFIG_DEPS, renderIsolated } from "../support/test-registry.ts";

const NEW_FORMATS = ["webp", "jpeg"] as const;
const pngTypes = PAIRS.filter((p) => p.format === "png").map((p) => p.type);
const specsOf = (key: string): Record<string, OptionSpec> => (OPTION_TABLE as Record<string, Record<string, OptionSpec>>)[key]!;

/** A source that passes the checks before the stage check, for each input type. */
function sourceOf(type: InputType): string | Uint8Array {
  return (BINARY_INPUT_TYPES as readonly string[]).includes(type) ? new Uint8Array([1]) : "x";
}

describe("the webp and jpeg formats", () => {
  test("the two formats are output formats", () => {
    expect(OUTPUT_FORMATS).toContain("webp");
    expect(OUTPUT_FORMATS).toContain("jpeg");
    expect([...IMAGE_FORMATS]).toEqual(["webp", "jpeg"]);
    expect(isImageFormat("webp")).toBe(true);
    expect(isImageFormat("jpeg")).toBe(true);
    expect(isImageFormat("png")).toBe(false);
  });

  test("50 input types have png, and each one has webp and jpeg on the browser stage", () => {
    expect(pngTypes).toHaveLength(50);
    for (const format of NEW_FORMATS) {
      expect(PAIRS.filter((p) => p.format === format).map((p) => p.type)).toEqual(pngTypes);
      for (const type of pngTypes) {
        expect({ type, stage: findPair(type, format)?.stage }).toEqual({ type, stage: "browser" });
        expect(DEFAULT_REGISTRY[`${type}:${format}`]).toBeDefined();
      }
    }
    expect(PAIRS).toHaveLength(376);
  });

  test("the mermaid pairs name both routes, and both need the browser", () => {
    for (const format of NEW_FORMATS) {
      expect(findPair("mermaid", format)?.routes?.map((r) => [r.route, r.stage])).toEqual([
        ["native", "browser"],
        ["browser", "browser"],
      ]);
    }
  });

  test("the tikz pairs keep the preload and the bundle service of the tex stage", () => {
    for (const format of NEW_FORMATS) {
      const entry = DEFAULT_REGISTRY[`tikz:${format}`]!;
      expect(entry.preload).toBe(DEFAULT_REGISTRY["tikz:png"]!.preload);
      expect(entry.serve).toBe(DEFAULT_REGISTRY["tikz:png"]!.serve);
    }
  });

  test("each pair takes the options of its png pair, and quality", () => {
    for (const type of pngTypes) {
      for (const format of NEW_FORMATS) {
        const names = Object.keys(specsOf(`${type}:${format}`)).sort();
        expect(names).toEqual([...Object.keys(specsOf(`${type}:png`)), "quality"].sort());
        expect(specsOf(`${type}:${format}`).quality).toMatchObject({ kind: "number", integer: true, min: 1, max: 100 });
        // One pixel of a FITS file is one pixel of the image in each format, so the fits pairs have no scale.
        if (type === "dicom" || type === "fits" || type === "netcdf" || type === "hdf5" || type === "netcdf4") expect(names).not.toContain("scale");
        else expect(specsOf(`${type}:${format}`).scale).toMatchObject({ kind: "number", min: 0, minExclusive: true, max: 8 });
      }
    }
  });

  test("a quality outside 1 to 100, or not whole, rejects with E_INPUT", () => {
    for (const bad of [0, 101, 50.5, -1, "90", Number.NaN]) {
      const err = rejection(() => checkOptions("dot", "webp", { quality: bad }));
      expect(err.code).toBe("E_INPUT");
      expect(err.message).toContain("quality");
    }
    for (const good of [1, 90, 100]) returned(() => checkOptions("html", "jpeg", { quality: good }));
    expect(rejection(() => checkOptions("dot", "png", { quality: 90 })).code).toBe("E_INPUT");
    expect(rejection(() => checkOptions("dot", "jpeg", { scale: 8.5 })).code).toBe("E_INPUT");
  });

  test("readQuality gives the default of 90 and reads a whole number", () => {
    expect(DEFAULT_QUALITY).toBe(90);
    expect(readQuality({})).toBe(90);
    expect(readQuality({ quality: undefined })).toBe(90);
    expect(readQuality({ quality: 1 })).toBe(1);
    expect(readQuality({ quality: 100 })).toBe(100);
    for (const bad of [0, 101, 2.5, "9"]) expect(rejection(() => readQuality({ quality: bad })).code).toBe("E_INPUT");
  });

  test("each new pair rejects with E_STAGE_MISSING on a host with no browser", async () => {
    for (const type of pngTypes) {
      for (const format of NEW_FORMATS) {
        const err = await rejectionOf(renderIsolated({ type, format, source: sourceOf(type) }));
        expect({ type, format, code: err.code }).toEqual({ type, format, code: "E_STAGE_MISSING" });
      }
    }
  });

  test("capabilities reports each new pair as not ready without a browser", async () => {
    const caps = await capabilitiesWithRegistry({}, DEFAULT_REGISTRY, ISOLATED_CONFIG_DEPS);
    const images = caps.filter((c) => c.format === "webp" || c.format === "jpeg");
    expect(images).toHaveLength(2 * pngTypes.length);
    for (const cap of images) expect({ type: cap.type, ready: cap.ready, stage: cap.stage }).toEqual({ type: cap.type, ready: false, stage: "browser" });
  });
});

describe("checkImageSize", () => {
  const MB = 1048576;
  test("a size inside each limit passes", () => {
    returned(() => checkImageSize("webp", MAX_WEBP_SIDE, 100, 2048));
    returned(() => checkImageSize("webp", 100, MAX_WEBP_SIDE, 2048));
    returned(() => checkImageSize("jpeg", MAX_JPEG_SIDE, 100, 2048));
    returned(() => checkImageSize("jpeg", 100, MAX_JPEG_SIDE, 2048));
    returned(() => checkImageSize("png", 100000, 100, 2048));
    returned(() => checkImageSize("webp", 8192, 8192, 2048));
  });

  test("a side over the limit of the format rejects with E_LIMIT", () => {
    expect(MAX_WEBP_SIDE).toBe(16383);
    expect(MAX_JPEG_SIDE).toBe(65535);
    const wide = rejection(() => checkImageSize("webp", MAX_WEBP_SIDE + 1, 100, 2048));
    expect(wide.code).toBe("E_LIMIT");
    expect(wide.message).toContain("16384 by 100");
    expect(wide.message).toContain("16383");
    expect(rejection(() => checkImageSize("webp", 100, MAX_WEBP_SIDE + 1, 2048)).code).toBe("E_LIMIT");
    const tall = rejection(() => checkImageSize("jpeg", 100, MAX_JPEG_SIDE + 1, 2048));
    expect(tall.code).toBe("E_LIMIT");
    expect(tall.message).toContain("65535");
    expect(rejection(() => checkImageSize("jpeg", MAX_JPEG_SIDE + 1, 100, 2048)).code).toBe("E_LIMIT");
  });

  test("more device pixels than the limit of the browser stage rejects with E_INPUT", () => {
    returned(() => checkImageSize("jpeg", 8192, 8192, 2048));
    const err = rejection(() => checkImageSize("jpeg", 8193, 8192, 2048));
    expect(err.code).toBe("E_INPUT");
    expect(err.message).toContain(String(MAX_DEVICE_PIXELS));
  });

  test("pixels that need more than maxMemoryMb reject with E_LIMIT", () => {
    // 2048 by 2048 pixels are 16 MiB of RGBA.
    returned(() => checkImageSize("webp", 2048, 2048, 16));
    const err = rejection(() => checkImageSize("webp", 2049, 2048, 16));
    expect(err.code).toBe("E_LIMIT");
    expect(err.message).toContain(String(2049 * 2048 * 4));
    expect(err.message).toContain(String(16 * MB));
  });

  test("a side of less than 1 pixel rejects with E_INPUT and names the option scale", () => {
    for (const [w, h] of [[0, 10], [10, 0]] as const) {
      const err = rejection(() => checkImageSize("webp", w, h, 2048));
      expect(err.code).toBe("E_INPUT");
      expect(err.message).toContain("scale");
    }
  });
});

describe("parseImageOptions", () => {
  test("a png takes the options of parsePngOptions, and no quality", () => {
    expect(parseImageOptions({ width: 10, height: 20, scale: 2 }, "png", 2048)).toEqual(parsePngOptions({ width: 10, height: 20, scale: 2 }));
    expect(rejection(() => parseImageOptions({ quality: 90 }, "png", 2048)).code).toBe("E_INPUT");
  });

  test("a webp or a jpeg takes the same options and quality, with the default of 90", () => {
    expect(parseImageOptions({}, "webp", 2048)).toEqual({ width: 800, height: 600, scale: 1, quality: 90 });
    expect(parseImageOptions({ width: 10, height: 20, scale: 2, quality: 7 }, "jpeg", 2048)).toEqual({ width: 10, height: 20, scale: 2, quality: 7 });
    expect(parseImageOptions({ selector: "#a", quality: 100 }, "webp", 2048)).toEqual({ width: 800, height: 600, scale: 1, selector: "#a", quality: 100 });
    expect(rejection(() => parseImageOptions({ quality: 0 }, "webp", 2048)).code).toBe("E_INPUT");
    expect(rejection(() => parseImageOptions({ nope: 1 }, "webp", 2048)).code).toBe("E_INPUT");
  });

  test("the size of the page goes through the limits of the format, at the device scale", () => {
    expect(rejection(() => parseImageOptions({ width: 16384, height: 10 }, "webp", 2048)).code).toBe("E_LIMIT");
    returned(() => parseImageOptions({ width: 16383, height: 10 }, "webp", 2048));
    returned(() => parseImageOptions({ width: 16384, height: 10 }, "jpeg", 2048));
    expect(rejection(() => parseImageOptions({ width: 9000, height: 10, scale: 2 }, "webp", 2048)).code).toBe("E_LIMIT");
    expect(rejection(() => parseImageOptions({ width: 10, height: 9000, scale: 8 }, "jpeg", 2048)).code).toBe("E_LIMIT");
    expect(rejection(() => parseImageOptions({ width: 4096, height: 4096 }, "jpeg", 32)).code).toBe("E_LIMIT");
    returned(() => parseImageOptions({ width: 4096, height: 2048 }, "jpeg", 32));
  });

  test("with a selector the page size is not the image size, so the page check does not run", () => {
    returned(() => parseImageOptions({ width: 16384, height: 10, selector: "p" }, "webp", 2048));
  });

  test("rasterFormatOf takes png, webp and jpeg only", () => {
    expect(["png", "webp", "jpeg"].map(rasterFormatOf)).toEqual(["png", "webp", "jpeg"]);
    expect(rejection(() => rasterFormatOf("pdf")).code).toBe("E_INTERNAL");
  });
});

describe("the arguments of the screenshot", () => {
  test("a png has no quality, and a webp or a jpeg has one", () => {
    expect(encoding({ format: "png", quality: 50 })).toEqual({ format: "png" });
    expect(encoding({ format: "webp" })).toEqual({ format: "webp", quality: 90 });
    expect(encoding({ format: "jpeg", quality: 40 })).toEqual({ format: "jpeg", quality: 40 });
  });

  test("the unit script covers the five absolute units of SVGLength and writes pixels", () => {
    expect(RASTER_UNIT_FACTOR).toBe(72 / 96);
    expect(RASTER_UNITS_SCRIPT).toContain("len.unitType >= 6 && len.unitType <= 10");
    expect(RASTER_UNITS_SCRIPT).toContain("newValueSpecifiedUnits(5, len.value * 0.75)");
    expect(RASTER_UNITS_SCRIPT).toContain('["width", "height"]');
  });
});
