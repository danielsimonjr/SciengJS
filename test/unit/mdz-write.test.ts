import { expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { readMdz, writeMdz } from "../../src/mdz/index.ts";
import { rejection } from "../support/rejections.ts";

const source = "# Lab\r\n\nA μm";
const asset = (name: string, size: number) => ({ name, mime: "application/octet-stream", bytes: new Uint8Array(size) });
const data = asset("assets/data/β.bin", 8);
const large = asset("assets/images/large.bin", 7);
const small = asset("assets/other/small", 2);
const other = asset("assets/extra", 2);
const assets = [large, data, small, other];
const hash = (value: string | Uint8Array) => "sha256:" + createHash("sha256").update(value).digest("hex");

test("MDZ 2.0 output is deterministic, ordered by file group, size, then path", () => {
  const bytes = writeMdz(source, { assets });
  expect(bytes).toEqual(writeMdz(source, { assets: [...assets].reverse() }));
  expect(assets[0]).toBe(large);
  const doc = readMdz(bytes);
  expect(doc.warnings).toEqual([]);
  expect([...doc.files.keys()]).toEqual(["manifest.json", "document.md", data.name, other.name, small.name, large.name]);
  expect(doc.markdown).toBe(source);
  expect(doc.manifest.mdz_version).toBe("2.0.0");
  expect(doc.manifest.document).toMatchObject({ title: "Lab", content_id: hash(source) });
  expect(doc.manifest.assets).toMatchObject({
    data: [{ path: data.name, mime_type: data.mime, size_bytes: 8, content_hash: hash(data.bytes) }],
    images: [{ path: large.name, mime_type: large.mime, size_bytes: 7, content_hash: hash(large.bytes) }],
  });
  expect(doc.manifest.security).toEqual({ permissions: {
    allow_external_images: false, allow_scripts: false, allow_kernels: false, allow_external_links: false, allow_external_includes: false,
  } });
  const id = (doc.manifest.document as { id: string }).id;
  expect(id).toMatch(/^[a-f0-9-]{14}8[a-f0-9]{3}-[89ab][a-f0-9-]{16}$/);
  expect(readMdz(writeMdz(source)).manifest.document).not.toMatchObject({ id });
  expect(readMdz(writeMdz("body")).manifest.document).toMatchObject({ title: "Untitled" });
});

test("MDZ refuses invalid text, paths, media types and duplicate entries", () => {
  for (const name of ["outside", "assets/../x", "assets/by-hash/sha256/file", "assets/x/", "assets/é\\test"]) {
    expect(rejection(() => writeMdz(source, { assets: [asset(name, 1)] })).code).toBe("E_INPUT");
  }
  for (const files of [[data, data], [data, asset("assets/data", 1)], [{ ...data, mime: "a/b\nx" }]]) {
    expect(rejection(() => writeMdz(source, { assets: files })).code).toBe("E_INPUT");
  }
  expect(rejection(() => writeMdz("\ud800")).code).toBe("E_INPUT");
  expect(rejection(() => writeMdz(source, null as never)).code).toBe("E_INPUT");
  expect(readMdz(writeMdz("\ufeff# Test")).manifest.document).toMatchObject({ title: "Test" });
  expect(rejection(() => writeMdz(source, { title: " " })).code).toBe("E_INPUT");
});

test("MDZ caps include the manifest and the primary document", () => {
  const many = Array.from({ length: 1023 }, (_, i) => asset(`assets/${i}`, 0));
  expect(rejection(() => writeMdz(source, { assets: many })).limit).toBe("maxMdzEntries");
  expect(readMdz(writeMdz(source, { assets: many.slice(1) })).files.size).toBe(1024);
  const full = asset("assets/full.bin", 32 * 1024 * 1024 - 100);
  expect(rejection(() => writeMdz(source, { assets: [full] })).limit).toBe("maxMdzBytes");
});
