import { createHash } from "node:crypto";
import { RenderError } from "../errors.ts";

const RESERVED = new Set(["__proto__", "constructor", "prototype"]);

/** Check the common restriction on each fixed name. */
export function validFixedName(name: unknown): name is string {
  return typeof name === "string" && name.length > 0 && !RESERVED.has(name);
}

/** Check a vocabulary prefix before the separate check of its binding. */
export function validPrefix(name: unknown): name is string {
  return validFixedName(name) && /^[a-z][a-z0-9]{0,31}$/.test(name);
}

/** Check a two-part version with a unique spelling. */
export function validVersion(name: unknown): name is string {
  return typeof name === "string" && /^(?:0|[1-9]\d{0,5})\.(?:0|[1-9]\d{0,5})$/.test(name);
}

/** Check an id or axis name. The scope checks uniqueness and the root rule. */
export function validId(name: unknown): name is string {
  return validFixedName(name) && /^[A-Za-z0-9_.:#%~/-]{1,1024}$/.test(name);
}

/** Check an open name by code point, with no Unicode normalisation. */
export function validOpenName(name: unknown): name is string {
  return typeof name === "string" && name.length > 0 && name.length <= 512 &&
    !/[\p{Cc}\p{Cs}\p{Bidi_Control}]/u.test(name) && [...name].length <= 256;
}

function direct(key: string): boolean {
  return validId(key) && !/[/:#%]/.test(key);
}

function escapeName(name: string): string {
  if (/[\uD800-\uDFFF]/u.test(name)) throw new RenderError("E_INPUT", "lone surrogate in a name");
  return encodeURIComponent(name).replace(/[!'()*]/g, c => "%" + c.charCodeAt(0).toString(16).toUpperCase());
}

function bounded(path: string): string {
  return path.length <= 1024 ? path : "h:" + createHash("sha256").update(path).digest("hex").slice(0, 32);
}

/** Make the axis handle without a change to the source key. */
export function axisName(name: string): string {
  return direct(name) ? name : bounded("axis:" + escapeName(name));
}

/** The index counts earlier siblings with this kind and the same key or absence of a key. */
export interface IdParts {
  parentId: string;
  kind: string;
  key?: string;
  index: number;
  keySpace?: boolean;
  copy?: boolean;
  level?: number;
}

/** Make one reader id under the final id of its parent. */
export function makeId({ parentId, kind, key, index, keySpace, copy, level }: IdParts): string {
  const parent = parentId === "#root" ? "" : parentId + "/";
  if (!validId(parentId) || !Number.isSafeInteger(index) || index < 0) throw new RenderError("E_INPUT", "invalid id path");
  if (level !== undefined) {
    if (!Number.isSafeInteger(level) || level < 0) throw new RenderError("E_INPUT", "invalid level index");
    return bounded(parent + "core.level#" + level);
  }
  if (keySpace && !copy && key !== undefined && direct(key)) return key;
  const split = kind.indexOf(":");
  const prefix = kind.slice(0, split);
  const local = kind.slice(split + 1);
  if (split < 1 || !validPrefix(prefix) || !validFixedName(local)) throw new RenderError("E_INPUT", "invalid kind");
  const tail = key === undefined ? "#" + index : ":" + escapeName(key) + (index ? "#" + index : "");
  return bounded(parent + prefix + "." + escapeName(local) + tail);
}

/** Ids of one scope, with a counter per candidate for repeated copies. */
export class IdScope {
  private readonly used = new Set(["#root"]);
  private readonly next = new Map<string, number>();

  constructor(written: Iterable<string> = []) {
    for (const id of written) {
      if (!validId(id) || this.used.has(id)) throw new RenderError("E_INPUT", "invalid or duplicate id");
      this.used.add(id);
    }
  }

  /** Remove the ids of levels to replace before the allocation pass. */
  release(ids: Iterable<string>): void {
    for (const id of ids) if (id !== "#root") this.used.delete(id);
    this.next.clear();
  }

  /** Allocate the path for an added element, including an unwritten parent. */
  allocate(parts: IdParts): string {
    const base = makeId(parts);
    let candidate = base;
    let n = this.next.get(base) ?? 1;
    while (this.used.has(candidate)) candidate = bounded(base + "~" + n++);
    this.next.set(base, n);
    this.used.add(candidate);
    return candidate;
  }
}
