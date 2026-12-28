/** Independent ZIP fixtures for the static MDZ reader. */
import { describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { readMdz, validateMdzPath, validateMdzPaths } from "../../src/mdz/archive.ts";
import { rejection } from "../support/rejections.ts";
import { zipFile, type ZipPart } from "../support/zip-files.ts";

const utf8 = (text: string) => new TextEncoder().encode(text);
const file = (name: string, text = ""): ZipPart => ({ name, data: utf8(text) });
const stamp = "2026-01-01T00:00:00Z";
const document = { id: "550e8400-e29b-41d4-a716-446655440000", title: "Résumé", created: stamp, modified: stamp };
const content = { entry_point: "document.md" };
const root = { mdz_version: "2.0.0", document, content };
const manifest = (value: unknown = root) => file("manifest.json", JSON.stringify(value));
const page = file("document.md", "# MDZ");
const build = (fields: Record<string, unknown> = {}, ...extra: ZipPart[]) => zipFile([manifest({ ...root, ...fields }), page, ...extra]);
const fault = (bytes: Uint8Array, limit?: number) => rejection(() => readMdz(bytes, limit)).code;
const data = file("assets/data/workbook.mtsw", "math: [1, 4, 9]\n");
const digest = (bytes: Uint8Array) => createHash("sha512").update(bytes).digest("hex");

describe("MDZ container", () => {
  test("reads compressed or stored members and preserves embedded workbook bytes and case", () => {
    const path = "lecture/📖.md";
    const info = manifest({
      ...root, mdz_version: "2.0.2", content: { entry_point: path, encoding: "utf8" },
      assets: { data: [{ path: data.name, size_bytes: data.data.length, content_hash: "sha512:" + digest(data.data) }] },
      extensions: { mathts: { version: "1.0.0", config: { source: data.name } } },
    });
    const bytes = zipFile([info, file("lecture/"), { ...file(path, "# π"), method: 8, descriptor: {} }, data, file("lecture/A"), file("lecture/a")]);
    const result = readMdz(bytes);
    expect(result.entryPoint).toBe(path);
    expect(result.markdown).toBe("# π");
    expect(result.manifest.document).toEqual(document);
    expect([...result.files.keys()]).toEqual(["manifest.json", path, data.name, "lecture/A", "lecture/a"]);
    expect(result.files.get(data.name)).toEqual(data.data);
    expect(result.warnings).toEqual([]);
  });

  test("accepts legacy 1.1, maps mdx_version only in memory and rejects ambiguous or unknown versions", () => {
    const old = manifest({ mdx_version: "1.1.0", document, content });
    const result = readMdz(zipFile([page, old]));
    expect(result.manifest).toEqual({ ...root, mdz_version: "1.1.0" });
    expect(result.files.get("manifest.json")).toEqual(old.data);
    expect(readMdz(build({ mdz_version: "1.1.0" })).markdown).toBe("# MDZ");
    expect(fault(build({ mdx_version: "2.0.0" }))).toBe("E_INPUT");
    expect(fault(build({ mdz_version: undefined }))).toBe("E_INPUT");
    for (const mdz_version of ["3.0.0", "2.1.0", "2.0.01", "2.0.0-rc"]) expect(fault(build({ mdz_version }))).toBe("E_UNSUPPORTED");
  });

  test("checks required metadata and unambiguous JSON before use", () => {
    for (const raw of ["{", "[]", "null", '{"mdz_version":"2.0.0",' + JSON.stringify(root).slice(1)]) {
      expect(fault(zipFile([file("manifest.json", raw), page]))).toBe("E_INPUT");
    }
    for (const fields of [
      { document: [] }, { document: { ...document, id: "broken" } }, { document: { ...document, title: "" } },
      { document: { ...document, created: "2026-02-29T00:00:00Z" } }, { document: { ...document, modified: "2026-01-02T11:53:59" } },
      { content: null }, { content: {} }, { content: { entry_point: "DOCUMENT.MD" } }, { content: { entry_point: "manifest.json" } },
    ]) expect(fault(build(fields))).toBe("E_INPUT");
    expect(fault(build({ content: { ...content, encoding: "UTF-16" } }))).toBe("E_UNSUPPORTED");
    expect(fault(zipFile([page]))).toBe("E_INPUT");
    expect(fault(zipFile([manifest()]))).toBe("E_INPUT");
    for (const index of [0, 1]) {
      const entries = [manifest(), page];
      entries[index] = { ...entries[index], data: Uint8Array.of(255) };
      expect(fault(zipFile(entries))).toBe("E_INPUT");
    }
  });

  test("enforces names on every file and directory, including unreferenced entries", () => {
    for (const path of ["", "../x", "a/b/", "/root", "x\\y", "x:y", "./x", "x//y", "x/.", "x./y", "x /y",
      "x?", "<a>", "a|b", "a*b", '"', "a\u0007", "a\u007f", "a\u009f", "\ud800", "x".repeat(256)]) {
      expect(rejection(() => validateMdzPath(path)).code).toBe("E_INPUT");
    }
    for (const name of ["a//", "a//b", "a/./", "a/../", "a?b", "x./y", "a\u0090", "x".repeat(256)]) {
      expect(fault(build({}, file(name)))).toBe("E_INPUT");
    }
    expect(readMdz(build({}, file("📖".repeat(255)))).files.size).toBe(3);
    expect(fault(build({}, file("dir/", "abc")))).toBe("E_INPUT");
    for (const names of [["x", "x"], ["x", "x/"], ["x/y/z", "x"], ["x", "x/y/"]]) {
      expect(rejection(() => validateMdzPaths(names)).code).toBe("E_INPUT");
      expect(fault(build({}, ...names.map(name => file(name))))).toBe("E_INPUT");
    }
  });

  test("rejects unsupported, corrupt or oversized archive members, even if never referenced", () => {
    for (const bad of [{ flags: 1 }, { method: 9 }]) expect(fault(build({}, { ...data, ...bad }))).toBe("E_UNSUPPORTED");
    expect(fault(build({}, { ...data, local: { crc: 0 }, central: { crc: 0 } }))).toBe("E_INPUT");
    for (const size of [0, 1, data.data.length + 1]) {
      expect(fault(build({}, { ...data, method: 8, local: { size }, central: { size } }))).toBe("E_INPUT");
    }
    const bytes = build({}, { ...data, method: 8 });
    const exact = manifest().data.length + page.data.length + data.data.length;
    expect(readMdz(bytes, exact).files.size).toBe(3);
    expect(fault(bytes, exact - 1)).toBe("E_LIMIT");
    expect(fault(bytes, NaN)).toBe("E_CONFIG");
    expect(fault(build({}, { ...data, method: 8, local: { size: 32 << 20 }, central: { size: 32 << 20 } }))).toBe("E_LIMIT");
    expect(fault(zipFile([page], { entries: 1025 }))).toBe("E_LIMIT");
  });

  test("reports MDZ bounds and rejects deep or non-finite manifest values", () => {
    const limit = (bytes: Uint8Array, max?: number) => rejection(() => readMdz(bytes, max)).limit;
    expect(limit(build(), 2)).toBe("maxMdzBytes");
    expect(limit(build({}, file("p".repeat(1022))))).toBe("maxMdzNameBytes");
    expect(limit(zipFile([page], { entries: 1025 }))).toBe("maxMdzEntries");
    expect(limit(build({ custom: Array(100_000).fill(1) }))).toBe("maxMdzValues");
    const custom = (json: string) => zipFile([file("manifest.json", '{"custom":' + json + "," + JSON.stringify(root).slice(1)), page]);
    expect(fault(custom("1e500"))).toBe("E_INPUT");
    expect(limit(custom("[".repeat(256) + "]".repeat(256)))).toBe("maxNesting");
  });

  test("rejects links, hidden path aliases and overlapping payloads", () => {
    const link = build({}, data);
    const header = link.length - 22 - 46 - data.name.length;
    new DataView(link.buffer).setUint16(header + 40, 0xa1ff, true);
    expect(fault(link)).toBe("E_INPUT");
    expect(fault(zipFile([{ ...manifest(), name: "\ufeffmanifest.json" }, page]))).toBe("E_INPUT");
    const offset = (name: string) => 30 + name.length;
    const embedded = zipFile([data]).slice(0, offset(data.name) + data.data.length);
    const at = offset("manifest.json") + manifest().data.length + offset(page.name);
    const overlap = zipFile([manifest(), { ...page, data: embedded }, { ...data, central: { offset: at } }]);
    expect(rejection(() => readMdz(overlap)).message).toContain("overlap");
  });

  test("uses physical order regardless of central directory order and warns on out-of-order 2.0 archives", () => {
    const bytes = build();
    const end = bytes.length - 22;
    const start = new DataView(bytes.buffer).getUint32(end + 16, true);
    const first = bytes.slice(start, start + 46 + "manifest.json".length);
    bytes.copyWithin(start, start + first.length, end);
    bytes.set(first, end - first.length);
    expect(readMdz(bytes).warnings).toEqual([]);
    expect(readMdz(zipFile([page, manifest()])).warnings.join(" ")).toMatch(/order/i);
    for (const parts of [[file("styles/b"), file("styles/a")], [file("assets/x"), data], [file("assets/x", "1"), file("assets/y")]]) {
      expect(readMdz(build({}, ...parts)).warnings.join(" ")).toMatch(/order/i);
    }
  });
});

describe("MDZ dependencies and integrity", () => {
  test("verifies §9.6 published JCS vector, including the original UTF-8 BOM and CRLF in content_id", () => {
    // https://github.com/danielsimonjr/mdz/blob/master/spec/integrity-vectors.json
    const csv = file("assets/data/example.csv", "2,3\n");
    const main = file("document.md", "\ufeff# Résumé\r\nMDZ 📖\r\n");
    const vector = {
      ...root,
      document: { ...document, content_id: "sha256:e7c4e9190a40e6dccca93690516a6a47d3a63acde899ba5f25604c55ffb9ffb7" },
      assets: { data: [{ path: csv.name, content_hash: "sha256:72f79a8a3b0abb46b637b6de8761e09c6e147a6ebb3abb952cc05462535fdbb8", size_bytes: 4 }] },
      security: { integrity: { algorithm: "sha256", manifest_checksum: "sha256:be7fbf465fb29864d08692039b023e6d5bc92361fe8fac4651c76e7336eb8ee1" } },
      custom: { amount: 1.25, "📖": "first", "דּ": "second" },
    };
    const result = readMdz(zipFile([manifest(vector), main, csv]));
    expect(result.markdown).toBe("# Résumé\r\nMDZ 📖\r\n");
    expect(result.files.get(page.name)).toEqual(main.data);
    expect(result.warnings).toEqual([]);
    expect(fault(zipFile([manifest(vector), file(page.name, result.markdown), csv]))).toBe("E_INTEGRITY");
    expect(fault(zipFile([manifest(vector), main, file(csv.name, "3,2\n")]))).toBe("E_INTEGRITY");
    expect(fault(zipFile([manifest({ ...vector, custom: {} }), main, csv]))).toBe("E_INTEGRITY");
  });

  test("checks declared paths, sizes, hash aliases, variants and content-addressed files", () => {
    const path = data.name;
    const checksum = "sha512:" + digest(data.data);
    const content_hash = "sha512:" + digest(page.data);
    const asset = (fields: Record<string, unknown>) => build({ assets: { data: [{ path, ...fields }] } }, data);
    expect(readMdz(asset({ checksum })).warnings.join(" ")).toContain("checksum");
    expect(readMdz(asset({ checksum, content_hash: checksum })).warnings).toEqual([]);
    for (const fields of [{ size_bytes: 1 }, { content_hash }, { variants: [{ path, content_hash }] }]) expect(fault(asset(fields))).toBe("E_INTEGRITY");
    for (const fields of [
      { path: "missing" }, { checksum, content_hash }, { content_hash: "sha256:ab" }, { variants: [{ path: "missing" }] },
      { locales: [{ tag: "fr", path: "missing" }] }, { captions: [{ path: "missing" }] }, { accessibility: { transcript: "missing" } },
    ]) expect(fault(asset(fields))).toBe("E_INPUT");
    const name = "assets/by-hash/sha512/" + digest(data.data) + ".mtsw";
    expect(readMdz(build({}, { ...data, name })).files.has(name)).toBe(true);
    expect(fault(build({}, file(name, "different")))).toBe("E_INTEGRITY");
    expect(fault(build({}, file("assets/by-hash/sha256/wrong")))).toBe("E_INPUT");
  });

  test("validates locales and variants while permitting shared entry points", () => {
    const en = { tag: "en", ...content };
    const fr = { tag: "fr", entry_point: "fr.md" };
    const locales = { default: "EN", available: [en, fr] };
    const variant = { id: "short", ...content };
    const parts = (fields: Record<string, unknown>) => build({ content: { ...content, ...fields } }, file("fr.md", "Bonjour"));
    expect(readMdz(parts({ locales, variants: [variant] })).markdown).toBe("# MDZ");
    expect(fault(build({ content: { ...content, locales } }))).toBe("E_INPUT");
    for (const fields of [
      { locales: { ...locales, default: "es" } }, { locales: { ...locales, available: [en, { ...fr, tag: "EN" }] } },
      { variants: [variant, variant] }, { variants: [{ id: "x", entry_point: "no" }] }, { additional_files: [{ path: "no" }] },
    ]) expect(fault(parts(fields))).toBe("E_INPUT");
  });

  test("reports unverified signatures and unsupported BLAKE3 without claiming authentication", () => {
    const signature = { signed_by: "X", algorithm: "Ed25519", signature: "AA==" };
    const warnings = readMdz(build({ security: { signature }, document: { ...document, content_id: "blake3:" + "1".repeat(64) } })).warnings;
    expect(warnings.join(" ")).toMatch(/signature.*(unverified|not verified)/i);
    expect(warnings.join(" ")).toMatch(/blake3.*(unverified|not verified)/i);
    expect(fault(build({ security: { signature, signatures: [signature] } }))).toBe("E_INPUT");
  });

  test("checks local script, kernel and include references without dereferencing remote includes", () => {
    const includes = [{ id: "chapter", target: data.name + "#section", content_hash: "sha512:" + digest(data.data) }];
    const interactivity = { scripts: [{ path: data.name }], kernels: [{ id: "k", language: "x", spec_path: data.name }] };
    const result = readMdz(build({ content: { ...content, includes }, interactivity }, data));
    expect(result.files.get(data.name)).toEqual(data.data);
    expect(fault(build({ interactivity }))).toBe("E_INPUT");
    expect(fault(build({ content: { ...content, includes } }))).toBe("E_INPUT");
    expect(fault(build({ content: { ...content, includes: [...includes, ...includes] } }, data))).toBe("E_INPUT");
    const remote = { ...content, includes: [{ id: "remote", target: "https://example.invalid/chapter.md" }] };
    expect(readMdz(build({ content: remote })).warnings.join(" ")).toMatch(/external includes/i);
  });
});
