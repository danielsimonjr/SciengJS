import { Buffer } from "node:buffer";
import { CrateCursor, crateTables } from "../../../../src/mesh/usdc-tables.ts";
import { readUsdzLayer } from "../../../../src/mesh/usdz-read.ts";
import { writeStoredZip } from "../../../../src/mesh/zip.ts";
import { fixture } from "../fixtures.ts";
import { fit } from "./scale.ts";

function words(values: (bigint | number)[]) {
  const bytes = Buffer.alloc(values.length * 8);
  values.forEach((n, i) => bytes.writeBigUInt64LE(BigInt(n), i * 8));
  return bytes;
}

// A crate block with one literal-only LZ4 run.
function block(data: Buffer) {
  const length = data.length;
  const prefix = [0, Math.min(length, 15) << 4];
  for (let n = length - 15; n >= 0; n -= 255) prefix.push(Math.min(n, 255));
  return Buffer.concat([words([length + prefix.length]), Buffer.from(prefix), data]);
}

// Integer streams use signed differences with a two-bit width per entry.
function integers(values: number[]) {
  const codes = Buffer.alloc(4 + Math.ceil(values.length / 4));
  const data = Buffer.alloc(4 * values.length);
  let p = 0;
  values.forEach((value, i) => {
    const diff = value - (values[i - 1] ?? 0);
    if (!diff) return;
    const code = diff >= -128 && diff <= 127 ? 1 : diff >= -32768 && diff <= 32767 ? 2 : 3;
    codes[4 + (i >> 2)] |= code << (2 * (i % 4));
    p = data.writeIntLE(diff, p, 1 << (code - 1));
  });
  return block(Buffer.concat([codes, data.subarray(0, p)]));
}

function encode(data: Buffer, sections: Record<string, Buffer>) {
  const entries = Object.entries(sections);
  const result = [data];
  const directory = [words([entries.length])];
  let offset = data.length;
  for (const [name, bytes] of entries) {
    const label = Buffer.alloc(16);
    label.write(name);
    directory.push(label, words([offset, bytes.length]));
    result.push(bytes);
    offset += bytes.length;
  }
  data.writeBigUInt64LE(BigInt(offset), 16);
  return Buffer.concat([...result, ...directory]);
}

// The pinned crate contains /root/Cube, its mesh and /root/_materials. Keep all
// original path IDs so material bindings and shader connections stay valid.
function copyBoxes(source: Uint8Array, count: number) {
  const { data, ordered, token, integers: read } = crateTables(source);
  const toc = new CrateCursor(source.subarray(new CrateCursor(source.subarray(16)).size()));
  const sections = new Map<string, Uint8Array>();
  for (let i = toc.size(); i > 0; i--) {
    const name = new TextDecoder().decode(toc.bytes(16)).split("\0")[0];
    const start = toc.size();
    sections.set(name, source.subarray(start, start + toc.size()));
  }
  const table = (name: string) => new CrateCursor(sections.get(name)!);
  const tokens = Array.from({ length: table("TOKENS").size() }, (_, i) => token(i));
  const fields = table("FIELDS");
  const keys = [...read(fields, fields.size())];
  const groups = table("FIELDSETS");
  const indexes = [...read(groups, groups.size())];
  const paths = table("PATHS");
  const total = paths.size();
  const n = paths.size();
  const ids = [...read(paths, n)];
  const elements = [...read(paths, n)];
  const jumps = [...read(paths, n)];
  const specs = table("SPECS");
  const m = specs.size();
  const refs = [...read(specs, m)];
  const starts = [...read(specs, m)];
  const types = [...read(specs, m)];
  const first = ordered.findIndex(p => p.name === "Cube");
  const end = first + jumps[first];
  const matrix = ordered.findIndex(p => p.name === "xformOp:transform");
  const spec = new Map(refs.map((id, i) => [id, i]));
  const reps: bigint[] = [];
  function group(id: number) {
    const start = starts[spec.get(id)!];
    return indexes.slice(start, indexes.indexOf(-1, start));
  }
  ordered.forEach((path, i) => {
    for (const key of group(ids[i])) reps[key] = path.fields.get(token(keys[key]))!;
  });

  // Each new Xform points at a distinct matrix and shares the box's other fields.
  const children = Buffer.alloc(8 + 4 * (count + 1));
  children.writeBigUInt64LE(BigInt(count + 1));
  children.writeUInt32LE(tokens.indexOf("Cube"), 8);
  children.writeUInt32LE(tokens.indexOf("_materials"), 8 + count * 4);
  const rootChildren = group(ids[first - 1]).find(k => token(keys[k]) === "primChildren")!;
  reps[rootChildren] = 0x0029000000000000n | BigInt(data.length);
  const matrices = Buffer.alloc(128 * (count - 1));
  const extraIds: number[] = [];
  const extraNames: number[] = [];
  const extraJumps: number[] = [];
  for (let copy = 1; copy < count; copy++) {
    const name = tokens.push("Cube_" + copy) - 1;
    children.writeUInt32LE(name, 8 + 4 * copy);
    const offset = (copy - 1) * 128;
    for (const k of [0, 5, 10, 15]) matrices.writeDoubleLE(1, offset + 8 * k);
    matrices.writeDoubleLE(copy / 10, offset + 8 * 12);
    for (let i = first; i < end; i++) {
      const id = total + extraIds.length;
      extraIds.push(id);
      extraNames.push(i === first ? name : elements[i]);
      extraJumps.push(jumps[i]);
      const original = spec.get(ids[i])!;
      refs.push(id);
      types.push(types[original]);
      if (i !== matrix) {
        starts.push(starts[original]);
        continue;
      }
      starts.push(indexes.length);
      for (const k of group(ids[i])) {
        if (token(keys[k]) === "default") {
          indexes.push(keys.length);
          keys.push(keys[k]);
          reps.push(0x000f000000000000n | BigInt(data.length + children.length + offset));
        } else indexes.push(k);
      }
      indexes.push(-1);
    }
  }
  function extend(base: number[], extra: number[]) {
    return integers([...base.slice(0, end), ...extra, ...base.slice(end)]);
  }
  const names = Buffer.from(tokens.join("\0") + "\0");
  return encode(Buffer.concat([data, children, matrices]), {
    TOKENS: Buffer.concat([words([tokens.length, names.length]), block(names)]),
    STRINGS: Buffer.from(sections.get("STRINGS")!),
    FIELDS: Buffer.concat([words([keys.length]), integers(keys), block(words(reps))]),
    FIELDSETS: Buffer.concat([words([indexes.length]), integers(indexes)]),
    PATHS: Buffer.concat([words([total + extraIds.length, n + extraIds.length]), extend(ids, extraIds),
      extend(elements, extraNames), extend(jumps, extraJumps)]),
    SPECS: Buffer.concat([words([refs.length]), integers(refs), integers(starts), integers(types)]),
  });
}

export function usdc(target: number) {
  const source = fixture("usdc");
  return fit(target, 300, count => copyBoxes(source, count));
}

export function usdz(target: number) {
  const { name, binary } = readUsdzLayer(fixture("usdz"));
  return fit(target, 300, count => writeStoredZip([{ name, data: copyBoxes(binary!, count) }], 64));
}
