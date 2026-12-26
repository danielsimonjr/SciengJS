import { gzipSync } from "node:zlib";
import { arrayData, card, extensionCards, join, primaryCards, unit } from "./fits-files.ts";

/** Makes a tiled binary table with a heap gap. The final column of the image has a half-width tile. */
export function tiled(options: {
  method?: string; quantize?: string; values?: number[][]; q?: boolean; fallback?: boolean;
  cube?: boolean; data?: Uint8Array[]; bitpix?: number; offset?: number; gap?: number; width?: number;
} = {}): Uint8Array {
  const { method = "GZIP_1", values = [[1, 2, 4, 5], [3, 6]], q, fallback, quantize, cube, gap = 3 } = options;
  const bitpix = options.bitpix ?? (quantize ? -32 : 16);
  const data = options.data ?? values.map(tile => {
    const raw = arrayData(quantize && !fallback ? 32 : bitpix, tile);
    if (method !== "GZIP_2" || fallback) return gzipSync(raw);
    const shuffled = new Uint8Array(raw.length);
    const size = raw.length / tile.length;
    for (let i = 0; i < raw.length; i++) shuffled[(i % size) * tile.length + Math.floor(i / size)] = raw[i]!;
    return gzipSync(shuffled);
  });
  const columns = [["COMPRESSED_DATA", q ? "1QB(999)" : "1PB"]];
  if (fallback) columns.push(["GZIP_COMPRESSED_DATA", "1PB"]);
  if (quantize) columns.push(["ZSCALE", "1D"], ["ZZERO", "1D"], ["ZBLANK", "1J"]);
  const stride = (q ? 16 : 8) + (fallback ? 8 : 0) + (quantize ? 20 : 0);
  const rows = new Uint8Array(stride * data.length + gap);
  const view = new DataView(rows.buffer);
  let offset = options.offset ?? 0;
  for (let i = 0; i < data.length; i++) {
    let p = i * stride;
    const length = data[i]!.length;
    if (fallback) p += q ? 16 : 8;
    if (q && !fallback) {
      view.setBigInt64(p, BigInt(length));
      view.setBigInt64(p + 8, BigInt(offset));
      p += 16;
    } else {
      view.setInt32(p, length);
      view.setInt32(p + 4, offset);
      p += 8;
    }
    if (quantize) {
      view.setFloat64(p, 2);
      view.setFloat64(p + 8, 10);
      view.setInt32(p + 16, -2147483648);
    }
    offset += length;
  }
  const heap = join(...data);
  const cards = [
    ...extensionCards("BINTABLE", 8, [stride, data.length], gap + heap.length),
    card("TFIELDS", columns.length), card("THEAP", rows.length),
    ...columns.flatMap(([name, format], i) => [card("TTYPE" + (i + 1), name!), card("TFORM" + (i + 1), format!)]),
    card("ZIMAGE", true), card("ZCMPTYPE", method), card("ZBITPIX", bitpix), card("ZNAXIS", cube ? 3 : 2),
    card("ZNAXIS1", options.width ?? 3), card("ZNAXIS2", 2), card("ZTILE1", 2), card("ZTILE2", 2),
  ];
  if (cube) cards.push(card("ZNAXIS3", 2), card("ZTILE3", 2));
  if (method === "RICE_1") cards.push(card("ZNAME1", "BYTEPIX"), card("ZVAL1", 2));
  if (quantize) cards.push(card("ZQUANTIZ", quantize), card("ZDITHER0", 1));
  return join(unit(primaryCards(8, [])), unit(cards, join(rows, heap)));
}
