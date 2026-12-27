import { RenderError } from "../errors.ts";

/** Rejects a malformed HDF5 record. */
export function bad(reason: string): never {
  throw new RenderError("E_INPUT", "HDF5: " + reason);
}

/** Rejects a feature outside the supported subset. */
export function unsupported(reason: string): never {
  throw new RenderError("E_UNSUPPORTED", "HDF5: unsupported " + reason);
}

/** Checks a count or a product before a loop or an allocation. */
export function bounded(n: number, max: number, name: string): number {
  if (!Number.isSafeInteger(n) || n < 0 || n > max) throw new RenderError("E_LIMIT", `HDF5: ${name} exceeds the limit of ${max}`, { limit: "unregistered" });
  return n;
}

/** A bounded view of a record. Addresses in the record are relative to the start of the file. */
export class Bytes {
  readonly data: Uint8Array;
  readonly view: DataView;

  constructor(data: Uint8Array) {
    this.data = data;
    this.view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  }

  /** Checks a range within this view. */
  check(p: number, n: number): void {
    if (p < 0 || n < 0 || p > this.data.length - n || !Number.isSafeInteger(p + n)) bad("invalid address or size");
  }

  /** Gives a view of the indicated bytes without copying the source. */
  part(p: number, n: number): Bytes {
    this.check(p, n);
    return new Bytes(this.data.subarray(p, p + n));
  }

  /** An unsigned little-endian integer. An undefined eight-byte address gives -1. */
  u(p: number, n = 1): number {
    this.check(p, n);
    if (n === 1) return this.data[p];
    if (n === 2) return this.view.getUint16(p, true);
    if (n === 4) return this.view.getUint32(p, true);
    if (n === 8 && this.view.getBigUint64(p, true) === 0xffffffffffffffffn) return -1;
    let value = 0;
    for (let i = n - 1; i >= 0; i--) value = 256 * value + this.data[p + i];
    if (!Number.isSafeInteger(value)) bad("integer outside the safe range");
    return value;
  }

  /** A UTF-8 name or fixed string. */
  text(p: number, n: number): string {
    bounded(n, 4096, "text size");
    const data = this.part(p, n).data;
    try {
      return new TextDecoder("utf-8", { fatal: true }).decode(data).replace(/\0.*$/s, "");
    } catch {
      return bad("invalid UTF-8");
    }
  }

  /** Checks the signature of a local structure. */
  expect(p: number, signature: string): void {
    if (this.text(p, signature.length) !== signature) bad("missing " + signature);
  }
}

/** One message of an object header. */
export interface Message {
  type: number;
  body: Bytes;
}

/** A file and the shared limits of all its object and index walks. */
export class HdfFile extends Bytes {
  readonly version: number;
  readonly root: number;
  private records = 0;
  private readonly nodes = new Set<number>();

  constructor(bytes: Uint8Array) {
    super(bytes);
    if (![137, 72, 68, 70, 13, 10, 26, 10].every((b, i) => bytes[i] === b)) bad("invalid signature");
    this.version = this.u(8);
    if (this.version > 3) unsupported("superblock version");
    const modern = this.version >= 2;
    const sizes = modern ? 9 : 13;
    if (this.u(sizes) !== 8 || this.u(sizes + 1) !== 8) unsupported("address or length width");
    const base = modern ? 12 : this.version === 0 ? 24 : 28;
    if (this.u(base, 8) !== 0) unsupported("nonzero base address");
    const end = this.u(base + 16, 8);
    if (end !== bytes.length) bad("file length differs from the superblock");
    this.root = this.u(base + (modern ? 24 : 40), 8);
  }

  /** Counts all records, including the entries of an index. */
  spend(): void {
    bounded(++this.records, 65536, "records");
  }

  /** Reads the header and continuation blocks of one object. */
  messages(address: number): Message[] {
    const modern = this.u(address) !== 1;
    let offset: number;
    let length: number;
    let order = 0;
    if (modern) {
      this.expect(address, "OHDR");
      if (this.u(address + 4) !== 2) unsupported("object header version");
      const flags = this.u(address + 5);
      const width = 1 << (flags & 3);
      offset = address + 6 + (flags & 32 ? 16 : 0) + (flags & 16 ? 4 : 0);
      length = this.u(offset, width);
      offset += width;
      order = flags & 4 ? 2 : 0;
      this.check(offset, length + 4);
    } else {
      offset = address + 16;
      length = this.u(address + 8, 4);
    }
    const pending = [this.part(offset, length)];
    const messages: Message[] = [];
    const seen = new Set<number>();
    while (pending.length) {
      const block = pending.pop()!;
      const header = modern ? 4 + order : 8;
      for (let p = 0; p + header <= block.data.length;) {
        this.spend();
        const type = block.u(p, modern ? 1 : 2);
        const size = block.u(p + (modern ? 1 : 2), 2);
        if (block.u(p + (modern ? 3 : 4)) & 2) unsupported("shared message");
        const body = block.part(p + header, size);
        p += header + size;
        if (type === 16) {
          const addr = body.u(0, 8);
          if (seen.has(addr)) bad("header cycle");
          seen.add(addr);
          const more = this.part(addr, body.u(8, 8));
          if (modern) more.expect(0, "OCHK");
          pending.push(modern ? more.part(4, more.data.length - 8) : more);
        } else if (type === 7) unsupported("external file");
        else if (type) messages.push({ type, body });
      }
    }
    return messages;
  }

  /** Walks a version 1 B-tree. Leaf entries give a key and the address of the data. */
  tree(address: number, kind: number, keySize: number, visit: (key: Bytes, address: number) => void, depth = 0): void {
    bounded(depth, 16, "index depth");
    if (this.nodes.has(address)) bad("index cycle");
    this.nodes.add(address);
    this.expect(address, "TREE");
    if (this.u(address + 4) !== kind) bad("wrong B-tree type");
    const level = this.u(address + 5);
    const count = this.u(address + 6, 2);
    this.check(address + 24, count * (keySize + 8) + keySize);
    for (let i = 0; i < count; i++) {
      this.spend();
      const p = address + 24 + i * (keySize + 8);
      const child = this.u(p + keySize, 8);
      if (level) this.tree(child, kind, keySize, visit, depth + 1);
      else visit(this.part(p, keySize), child);
    }
  }

  /** Reads hard links of compact groups and of older symbol tables. */
  links(messages: Message[]): Map<string, number> {
    const result = new Map<string, number>();
    const add = (name: string, address: number) => {
      if (!name || name.includes("/") || result.has(name)) bad("invalid or duplicate link name");
      result.set(name, address);
    };
    for (const { type, body } of messages) {
      if (type === 2) {
        const p = body.u(1) & 1 ? 10 : 2;
        if (body.u(p, 8) !== -1) unsupported("dense links");
      } else if (type === 6) {
        if (body.u(0) !== 1) unsupported("link version");
        const flags = body.u(1);
        if ((flags & 8) && body.u(2) !== 0) unsupported("soft or external link");
        const p = 2 + (flags & 8 ? 1 : 0) + (flags & 4 ? 8 : 0) + (flags & 16 ? 1 : 0);
        const width = 1 << (flags & 3);
        const n = body.u(p, width);
        add(body.text(p + width, n), body.u(p + width + n, 8));
      } else if (type === 17) {
        const heap = body.u(8, 8);
        this.expect(heap, "HEAP");
        const names = this.part(this.u(heap + 24, 8), this.u(heap + 8, 8));
        this.tree(body.u(0, 8), 0, 8, (_, leaf) => {
          this.expect(leaf, "SNOD");
          const n = this.u(leaf + 6, 2);
          for (let i = 0; i < n; i++) {
            this.spend();
            const p = leaf + 8 + i * 40;
            if (this.u(p + 16, 4) > 1) unsupported("symbolic link");
            const start = this.u(p, 8);
            let end = start;
            while (names.u(end) !== 0) bounded(++end - start, 4096, "link length");
            add(names.text(start, end - start), this.u(p + 8, 8));
          }
        });
      }
    }
    return result;
  }
}
