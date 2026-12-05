import { describe, expect, test } from "bun:test";
import { embeddedVersions, versionStrings } from "../../scripts/embedded-versions.mjs";

const DOMPURIFY = { name: "dompurify", pattern: "DOMPurify (\\d+\\.\\d+\\.\\d+)" };
const KATEX = { name: "katex", pattern: 'renderToHTMLTree"\\),[A-Za-z0-9_$]+="(\\d+\\.\\d+\\.\\d+)"' };

describe("versionStrings", () => {
  test("returns each different version string once, in the order of the first match", () => {
    expect(versionStrings(DOMPURIFY, "DOMPurify 3.4.12 and DOMPurify 3.4.9 and DOMPurify 3.4.12")).toEqual(["3.4.12", "3.4.9"]);
  });

  test("returns an empty list when the text holds no match", () => {
    expect(versionStrings(DOMPURIFY, "no version here")).toEqual([]);
  });

  test("reads the first capture group of the pattern", () => {
    expect(versionStrings(KATEX, 'x.renderToHTMLTree"),zz="0.16.47"')).toEqual(["0.16.47"]);
  });
});

describe("embeddedVersions", () => {
  test("gives the version of each component, by name", () => {
    const text = 'DOMPurify 3.4.12 ... renderToHTMLTree"),ab="0.16.47"';
    expect([...embeddedVersions([DOMPURIFY, KATEX], text)]).toEqual([
      ["dompurify", "3.4.12"],
      ["katex", "0.16.47"],
    ]);
  });

  test("accepts the same version string twice", () => {
    expect(embeddedVersions([DOMPURIFY], "DOMPurify 3.4.12 DOMPurify 3.4.12").get("dompurify")).toBe("3.4.12");
  });

  test("throws, with the name of the component, when the text holds no version string", () => {
    expect(() => embeddedVersions([DOMPURIFY, KATEX], "DOMPurify 3.4.12")).toThrow(/0 version strings for katex/);
  });

  test("throws, with the name of the component, when the text holds two different version strings", () => {
    expect(() => embeddedVersions([DOMPURIFY], "DOMPurify 3.4.12 DOMPurify 3.4.17")).toThrow(/2 version strings for dompurify/);
  });
});
