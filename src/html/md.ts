import { addWarning, cappedWarnings } from "../diagnostics.ts";
import { parse, serialize, type DefaultTreeAdapterMap } from "parse5";
import { checkHtmlDepth, convertHtml, prescanHtmlDepth, isDropped, type AssetCounter } from "./convert.ts";
import { decodeDataUrl, extensionForMime, isDataUrl, type FetchImage } from "./images.ts";
import type { NetworkPolicy } from "../config.ts";
import { RenderError } from "../errors.ts";
import { sanitizeSvg } from "../svg/safe.ts";
import type { RenderAsset } from "../types.ts";

type Element = DefaultTreeAdapterMap["element"];
type Node = DefaultTreeAdapterMap["node"];

/** The options of one page conversion. */
export interface PageOptions {
  /** The archive path for images in a packaged page. */
  assetPrefix?: string;
  /** True saves each image as an asset. False keeps every image URL. */
  downloadImages: boolean;
  /** The network rule of the configuration. Remote images need "tex-bundles,images". */
  allowNetwork: NetworkPolicy;
  /** Fetches one remote image. Omitted, a download fails with a warning. */
  fetchImage?: FetchImage;
}

/** The Markdown, its assets and the warnings of one conversion. */
export interface PageResult {
  markdown: string;
  assets: RenderAsset[];
  warnings: string[];
}


/** The result of one image: the image, or the reason of its failure. */
interface Outcome {
  image?: { bytes: Uint8Array; mime: string };
  failure?: string;
}

/** The most remote image downloads of one page that run at the same time. */
export const IMAGE_CONCURRENCY = 4;

/** Runs the task of each item, with at most `limit` tasks at a time. Each task handles its own errors. */
export async function inPool<T>(items: readonly T[], limit: number, task: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  const runner = async (): Promise<void> => {
    while (next < items.length) {
      const item = items[next]!;
      next += 1;
      await task(item);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, runner));
}

/** The img elements that the Markdown emits, in document order. A dropped element and a scieng block are not read. */
function imagesIn(nodes: readonly Node[], out: Element[]): Element[] {
  for (const node of nodes) {
    if (!("tagName" in node)) continue;
    const el = node as Element;
    if (isDropped(el)) continue;
    if (el.tagName === "img") out.push(el);
    imagesIn(el.childNodes, out);
  }
  return out;
}

/**
 * The bytes of an SVG image after the SVG sanitiser, with its warnings, or the reason that the image is not saved. An
 * SVG asset gets the same check as an inline svg, because a reader can open the file and run its script.
 */
function cleanSvg(bytes: Uint8Array): { bytes: Uint8Array; warnings: string[] } | { failure: string } {
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return { failure: "the SVG is not UTF-8 text" };
  }
  try {
    const result = sanitizeSvg(text);
    return { bytes: new TextEncoder().encode(result.svg), warnings: result.warnings };
  } catch (err) {
    if (!(err instanceof RenderError)) throw err;
    return { failure: err.message };
  }
}

function srcOf(el: Element): { value: string; index: number } | undefined {
  const index = el.attrs.findIndex((a) => a.name === "src");
  if (index === -1) return undefined;
  return { value: el.attrs[index]!.value, index };
}

/**
 * Converts one page to Markdown. An image that is a data: URL becomes an asset without a network call. A remote
 * image is saved only when downloadImages is set and the network rule allows images. Any other remote image keeps its URL.
 * A data: URL must have an image type, as a download must. An SVG image goes through the SVG sanitiser before it is
 * saved. An SVG that the sanitiser refuses is not saved, and the image keeps its URL, with a warning.
 */
export async function convertPage(html: string, options: PageOptions): Promise<PageResult> {
  prescanHtmlDepth(html);
  const document = parse(html);
  checkHtmlDepth(document);
  const assets: RenderAsset[] = [];
  const warnings: string[] = [];
  const counter: AssetCounter = { count: 0 };
  // Each image gets one slot, in document order. The remote downloads run at most IMAGE_CONCURRENCY at a time, so a
  // stalled host costs one image its own time limit, and the asset names keep the document order.
  const slots: { el: Element; index: number; outcome: Promise<Outcome> }[] = [];
  const remote: { url: string; fetch: FetchImage; done: (outcome: Outcome) => void }[] = [];
  for (const el of imagesIn(document.childNodes, [])) {
    const src = srcOf(el);
    if (src === undefined) continue;
    const url = src.value;
    if (isDataUrl(url)) {
      if (!options.downloadImages) continue;
      const image = decodeDataUrl(url);
      // A download must have an image type, and so must a data URL.
      if (image !== undefined && !image.mime.startsWith("image/")) {
        addWarning(warnings, `the image ${url} is not saved: the data URL is ${image.mime}, not an image`);
        continue;
      }
      slots.push({ el, index: src.index, outcome: Promise.resolve({ image }) });
    } else if (options.downloadImages) {
      if (!/^https?:\/\//i.test(url)) {
        addWarning(warnings, `the image ${url} is not downloaded: only http and https images are fetched`);
        continue;
      }
      const fetchImage = options.fetchImage;
      if (options.allowNetwork !== "tex-bundles,images" || fetchImage === undefined) {
        addWarning(warnings, `the image ${url} is not downloaded: the network rule does not allow images`);
        continue;
      }
      const outcome = new Promise<Outcome>((done) => remote.push({ url, fetch: fetchImage, done }));
      slots.push({ el, index: src.index, outcome });
    }
  }
  await inPool(remote, IMAGE_CONCURRENCY, async (job) => {
    try {
      job.done({ image: await job.fetch(job.url) });
    } catch (err) {
      job.done({ failure: err instanceof Error ? err.message : String(err) });
    }
  });
  const assetPrefix = options.assetPrefix ?? "";
  for (const slot of slots) {
    const { image: fetched, failure } = await slot.outcome;
    if (failure !== undefined) addWarning(warnings, `the image ${slot.el.attrs[slot.index]!.value} is not downloaded: ${failure}`);
    if (fetched === undefined) continue;
    const extension = extensionForMime(fetched.mime);
    let bytes = fetched.bytes;
    let svgWarnings: string[] = [];
    if (extension === "svg") {
      const clean = cleanSvg(bytes);
      if ("failure" in clean) {
        addWarning(warnings, `the image ${slot.el.attrs[slot.index]!.value} is not saved: ${clean.failure}`);
        continue;
      }
      bytes = clean.bytes;
      svgWarnings = clean.warnings;
    }
    counter.count += 1;
    const name = `${assetPrefix}image-${counter.count}.${extension}`;
    for (const warning of svgWarnings) addWarning(warnings, `${name}: ${warning}`);
    assets.push({ name, bytes, mime: fetched.mime });
    slot.el.attrs[slot.index] = { name: "src", value: name };
  }
  const converted = convertHtml(serialize(document), { counter, assetPrefix });
  const svgAssets: RenderAsset[] = converted.assets.map((a) => ({ name: assetPrefix + a.name, bytes: a.data, mime: a.mediaType }));
  return { markdown: converted.markdown, assets: [...assets, ...svgAssets], warnings: cappedWarnings([...warnings, ...converted.warnings]) };
}

