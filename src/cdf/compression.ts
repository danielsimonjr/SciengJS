import { gunzipSync } from "node:zlib";
import { RenderError } from "../errors.ts";

/** The largest number of bytes of the expanded records of a whole file. */
export const MAX_EXPANDED_BYTES = 64 * 1024 * 1024;

const invalid = (): RenderError => new RenderError("E_INPUT", "the CDF compression stream is invalid or has the wrong expanded size");

/** A bit reader for a Huffman code. The first bit of each byte is the most significant bit. */
class Bits {
  private at: number;
  private readonly data: Uint8Array;

  constructor(data: Uint8Array, start: number) {
    this.data = data;
    this.at = start * 8;
  }

  /** Takes one bit, or rejects the truncated code. */
  bit(): number {
    const at = this.at++;
    if (at >= this.data.length * 8) throw invalid();
    return (this.data[Math.floor(at / 8)]! >>> (7 - (at & 7))) & 1;
  }
}

const END = 256;
const ESCAPE = 257;

/** Reads a static frequency table, then builds the binary tree in increasing weight and node order. */
function staticHuffman(data: Uint8Array, out: Uint8Array): void {
  const weight = new Uint32Array(513);
  let at = 0;
  let previous = -1;
  for (;;) {
    const first = data[at++]!;
    if (first === 0 && previous >= 0) break;
    const last = data[at++]!;
    if (first <= previous || last < first || last === undefined || at + last - first >= data.length) throw invalid();
    for (let i = first; i <= last; i++) weight[i] = data[at++]!;
    previous = last;
  }
  weight[END] = 1;
  const active = Array.from({ length: 257 }, (_, i) => i).filter((i) => weight[i]);
  const child: number[] = [];
  let next = 257;
  while (active.length > 1) {
    active.sort((a, b) => weight[b]! - weight[a]! || b - a);
    const left = active.pop()!;
    const right = active.pop()!;
    child[2 * next] = left;
    child[2 * next + 1] = right;
    weight[next] = weight[left]! + weight[right]!;
    active.push(next++);
  }
  const bits = new Bits(data, at);
  for (let i = 0; i <= out.length; i++) {
    let node = active[0]!;
    while (node > END) node = child[2 * node + bits.bit()]!;
    if (node === END && i === out.length) return;
    if (node === END || i === out.length) throw invalid();
    out[i] = node;
  }
}

/** A node of the adaptive code. A branch gives the index of the first of its two children. */
interface Node {
  weight: number;
  leaf: boolean;
  value: number;
}

/** Reads the adaptive tree. A symbol that first occurs follows the escape code as eight literal bits. */
function adaptiveHuffman(data: Uint8Array, out: Uint8Array): void {
  const bits = new Bits(data, 0);
  const nodes: Node[] = [{ weight: 2, leaf: false, value: 1 }, { weight: 1, leaf: true, value: END }, { weight: 1, leaf: true, value: ESCAPE }];
  const parent = new Int16Array(515);
  const known = new Set<number>();
  const link = (at: number) => {
    const node = nodes[at]!;
    if (!node.leaf) parent[node.value] = parent[node.value + 1] = at;
  };
  const rebuild = (symbol: number): number => {
    const leaves = nodes.filter((node) => node.leaf);
    for (const leaf of leaves) leaf.weight = Math.ceil(leaf.weight / 2);
    let start = nodes.length - leaves.length;
    nodes.splice(start, leaves.length, ...leaves);
    for (let right = nodes.length - 1; right > 0; right -= 2) {
      const weight = nodes[right]!.weight + nodes[right - 1]!.weight;
      let position = right - 2;
      while (position >= start && nodes[position]!.weight <= weight) position--;
      for (let i = start; i <= position; i++) nodes[i - 1] = nodes[i]!;
      nodes[position] = { weight, leaf: false, value: right - 1 };
      start--;
    }
    nodes.forEach((_node, i) => link(i));
    return nodes.findIndex((node) => node.leaf && node.value === symbol);
  };
  for (let i = 0; i <= out.length; i++) {
    let at = 0;
    while (!nodes[at]!.leaf) at = nodes[at]!.value + bits.bit();
    let symbol = nodes[at]!.value;
    if (symbol === END && i === out.length) return;
    if (symbol === END || i === out.length) throw invalid();
    if (symbol === ESCAPE) {
      symbol = 0;
      for (let j = 0; j < 8; j++) symbol = symbol * 2 + bits.bit();
      if (known.has(symbol)) throw invalid();
      known.add(symbol);
      const last = nodes.length - 1;
      const old = nodes[last]!;
      nodes[last] = { weight: old.weight, leaf: false, value: last + 1 };
      nodes.push(old, { weight: 0, leaf: true, value: symbol });
      link(last);
      at = last + 2;
    }
    out[i] = symbol;
    if (nodes[0]!.weight >= 32768) at = rebuild(symbol);
    while (at > 0) {
      const node = nodes[at]!;
      node.weight++;
      let to = at;
      while (to > 1 && nodes[to - 1]!.weight < node.weight) to--;
      if (to !== at) {
        nodes[at] = nodes[to]!;
        nodes[to] = node;
        link(at);
        link(to);
      }
      at = parent[to]!;
    }
    nodes[0]!.weight++;
  }
}

/** Expands one CDF block to exactly the byte count of its records. */
export function expandCdf(data: Uint8Array, method: string, size: number): Uint8Array {
  if (!Number.isSafeInteger(size) || size <= 0) throw invalid();
  if (size > MAX_EXPANDED_BYTES) throw new RenderError("E_LIMIT", "the expanded CDF file exceeds 64 MiB", { limit: "unregistered" });
  if (method === "gzip") {
    try {
      const bytes = gunzipSync(data, { maxOutputLength: size });
      if (bytes.length === size) return bytes;
    } catch {
      throw invalid();
    }
    throw invalid();
  }
  const out = new Uint8Array(size);
  if (method === "rle") {
    let cursor = 0;
    for (let i = 0; i < data.length; i++) {
      const value = data[i]!;
      if (value !== 0) out[cursor++] = value;
      else {
        if (++i >= data.length) throw invalid();
        cursor += data[i]! + 1;
      }
      if (cursor > size) throw invalid();
    }
    if (cursor !== size) throw invalid();
  } else if (method === "huffman") staticHuffman(data, out);
  else if (method === "adaptive-huffman") adaptiveHuffman(data, out);
  else throw new RenderError("E_UNSUPPORTED", `the CDF compression ${method} is not supported`);
  return out;
}
