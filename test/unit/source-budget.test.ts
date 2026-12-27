import { expect, test } from "bun:test";
import { readModel } from "../../src/model/reader.ts";
import { returned } from "../support/rejections.ts";

const version = { version: "0.1", minVersion: "0.1" };
const vocabularies = { doc: { ...version, id: "doc", required: true } };
const title = "SciengJS source v1";
const framing = Buffer.byteLength(title);
const code = (language: string, text: string) => ({ type: "doc:code", props: { language, text } });
const document = (...children: unknown[]) => ({ type: "doc:document", props: { title }, children });

function budget(root: unknown, bytes: number) {
  const file = JSON.stringify({ scieng: version, vocabularies, root });
  expect(returned(() => readModel(file)).contentBytes).toBe(bytes);
  expect(returned(() => readModel(file, { maxSourceBytes: Math.max(1, bytes) })).contentBytes).toBe(bytes);
  if (bytes > 1) {
    expect(() => readModel(file, { maxSourceBytes: bytes - 1 })).toThrow(
      expect.objectContaining({ code: "E_LIMIT", limit: "maxSourceBytes" }),
    );
  }
}

test("a stored text file counts only its UTF-8 bytes, including the empty file", () => {
  budget(document(code("dot", "")), 0);
  budget(document(code("dot", "é")), 2);
  budget(document(code("dot", "πx")), 3);
  budget(document(code("dot", "😀")), 4);
});

test("a stored binary file counts decoded bytes with each padding length", () => {
  for (const [encoded, length] of [["", 0], ["/w==", 1], ["AP8=", 2], ["AP8A", 3]] as const) {
    budget(document(code("png+base64", encoded)), length);
  }
});

test("ordinary document metadata and extra fields cost their normal byte counts", () => {
  const part = code("dot", "π");
  const root = document(part);
  budget({ ...root, props: { title: "Other" } }, 5 + 3 + 2);
  budget({ ...root, id: "saved" }, framing + 3 + 2);
  budget(document({ ...part, id: "saved" }), framing + 3 + 2);
  budget(document({ type: "doc:code", props: { text: "π" } }), framing + 2);
  budget(document({ type: "doc:paragraph", props: { text: "π" } }), framing + 2);
  budget(document(), framing);
  budget(document(part, part), framing + 2 * (3 + 2));
});

test("the source title cannot admit undeclared root or code properties", () => {
  const part = code("dot", "π");
  for (const root of [
    { ...document(part), props: { title, other: "z" } },
    document({ ...part, props: { ...part.props, other: "z" } }),
  ]) {
    const file = JSON.stringify({ scieng: version, vocabularies, root });
    expect(() => readModel(file)).toThrow(expect.objectContaining({ code: "E_INPUT" }));
  }
});

test("only the source root can use the file budget, even when an embed has that title", () => {
  const nested = { type: "core:embed", scieng: version, source: { type: "text", bytes: 0 }, vocabularies, root: document(code("dot", "π")) };
  budget({ type: "doc:document", children: [nested] }, framing + 3 + 2);
});

test("arbitrary language strings under the same title count toward the budget", () => {
  for (const language of ["", "DOT", "my-file", "a".repeat(33), "dot+base64+base64", "δ"]) {
    budget(document(code(language, "xy")), framing + Buffer.byteLength(language) + 2);
  }
});

test("noncanonical base64 cannot claim a shorter decoded size", () => {
  const language = "png+base64";
  for (const text of ["AP8", "AP9=", "A===", "____", "Zg==Zg==", " A=="]) {
    budget(document(code(language, text)), framing + language.length + text.length);
  }
});

test("a short nonfinal part disqualifies the entire file", () => {
  const part = code("png+base64", "AP8A");
  budget(document(part, part), framing + 2 * (10 + 4));
  budget(document(part, code("png+base64", "")), framing + 2 * 10 + 4);
  budget(document(part, code("jpg+base64", "AA==")), framing + 2 * (10 + 4));
});
