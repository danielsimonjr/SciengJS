import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";

const source = readFileSync(new URL("../../../docs/analysis/universal-model/size-inventory.md", import.meta.url), "utf8");
export const inventory = new Map<string, {file: string; bytes: number; sha256: string}>();
for (const [,type,file,size,sha256] of source.matchAll(/^\| `([^`]+)` \| `([^`]+)` \| (\d+) \| `([0-9a-f]{64})` \|/gm)) {
  if (inventory.has(type) || !/^[a-zA-Z0-9_.\/-]+$/.test(file) || file.includes("..") || file.startsWith("/")) {
    throw new Error("Invalid inventory row for " + type);
  }
  inventory.set(type, {file,bytes:Number(size),sha256});
}

export function fixture(type: string): Uint8Array {
  const entry = inventory.get(type);
  if (!entry) throw new Error("No pinned fixture for " + type);
  const bytes = readFileSync(new URL("../../corpus/" + entry.file, import.meta.url));
  if (bytes.length !== entry.bytes || createHash("sha256").update(bytes).digest("hex") !== entry.sha256) {
    throw new Error("Changed input for " + type);
  }
  return bytes;
}
