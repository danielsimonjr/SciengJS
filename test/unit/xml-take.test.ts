/**
 * The function `take` of the strict XML reader (design section "The XML reader"): the reader gives each element that
 * closes to the caller, and an element that the caller takes leaves the tree and the element count.
 */
import { describe, expect, test } from "bun:test";
import { MAX_XML_ELEMENTS, readXml, xmlAttribute, type XmlDocument, type XmlElement, type XmlReadOptions } from "../../src/xml/strict.ts";
import { rejection, returned } from "../support/rejections.ts";

/** Reads a source that the reader must accept. A throw fails as an assertion. */
const xml = (source: string, options?: XmlReadOptions): XmlDocument => returned(() => readXml(source, options))!;

describe("the function take of the XML reader", () => {
  test("gets each element below the root when the element closes, with its parent, in the order of the end tags", () => {
    const seen: string[] = [];
    const { root } = xml('<a><b n="1"><c/>text<d></d></b><e/></a>', {
      take: (element, parent) => {
        seen.push(`${element.local}<${parent.local} children=${element.children.length} text=${JSON.stringify(element.text)}`);
        return false;
      },
    });
    expect(seen).toEqual(['c<b children=0 text=""', 'd<b children=0 text=""', 'b<a children=2 text="text"', 'e<a children=0 text=""']);
    expect(root.children.map((c) => c.local)).toEqual(["b", "e"]);
    expect(root.children[0]!.children.map((c) => c.local)).toEqual(["c", "d"]);
  });

  test("the root element is not given", () => {
    let calls = 0;
    xml("<a/>", { take: () => ((calls += 1), true) });
    xml("<a></a>", { take: () => ((calls += 1), true) });
    expect(calls).toBe(0);
  });

  test("an element that the caller takes leaves the tree, and each other element stays in its place", () => {
    const values: string[] = [];
    const take = (element: XmlElement): boolean => {
      if (element.local !== "v") return false;
      values.push(xmlAttribute(element, "n")!);
      return true;
    };
    const { root } = xml('<a><v n="1"/><k/><v n="2"></v><l><v n="3"/><m/></l><v n="4"/></a>', { take });
    expect(values).toEqual(["1", "2", "3", "4"]);
    expect(root.children.map((c) => c.local)).toEqual(["k", "l"]);
    expect(root.children[1]!.children.map((c) => c.local)).toEqual(["m"]);
  });

  test("an element that the caller takes does not count against the element limit", () => {
    const many = `<a>${'<v n="1"/>'.repeat(MAX_XML_ELEMENTS + 5)}</a>`;
    expect(rejection(() => readXml(many)).code).toBe("E_LIMIT");
    expect(rejection(() => readXml(many, { take: () => false })).code).toBe("E_LIMIT");
    let taken = 0;
    const { root } = xml(many, { take: () => ((taken += 1), true) });
    expect(taken).toBe(MAX_XML_ELEMENTS + 5);
    expect(root.children).toEqual([]);
    // The elements that stay still count: the root, and 19999 elements that the caller does not take.
    const kept = `<a>${'<v n="1"/>'.repeat(30000)}${"<k/>".repeat(MAX_XML_ELEMENTS - 1)}</a>`;
    const takeV = (element: XmlElement): boolean => element.local === "v";
    expect(xml(kept, { take: takeV }).root.children.length).toBe(MAX_XML_ELEMENTS - 1);
    expect(rejection(() => readXml(kept.replace("</a>", "<k/></a>"), { take: takeV })).message).toContain(`more than ${MAX_XML_ELEMENTS} elements`);
  });

  test("an error that the caller throws leaves the reader", () => {
    expect(() => readXml("<a><b/></a>", { take: () => { throw new RangeError("stop"); } })).toThrow("stop");
  });

  test("the namespace declarations of a taken element end with the element", () => {
    const { root } = xml('<a><p:b xmlns:p="urn:p"/><c/></a>', { take: (element) => element.namespace === "urn:p" });
    expect(root.children.map((c) => c.local)).toEqual(["c"]);
    expect(rejection(() => readXml('<a><p:b xmlns:p="urn:p"/><p:c/></a>', { take: () => true })).message).toContain("the prefix p has no declaration");
  });

  test("skipBlankText drops the text of white space only, and such text does not count against the text limit", () => {
    const blank = " \n\t\r\n".repeat(20000);
    expect(rejection(() => readXml(`<a>${blank}<b/>${blank}</a>`)).message).toContain("holds more than 65536 characters");
    const { root } = xml(`<a>${blank}<b> </b>${blank}<c> x </c>y \n</a>`, { skipBlankText: true });
    expect(root.text).toBe("y \n");
    expect(root.children.map((c) => c.text)).toEqual(["", " x "]);
    expect(xml("<a> <b/> </a>").root.text).toBe("  ");
    expect(xml("<a> <b/> </a>", { skipBlankText: false }).root.text).toBe("  ");
    // Text with a character that is not white space still counts.
    expect(rejection(() => readXml(`<a>${"x".repeat(65537)}</a>`, { skipBlankText: true })).code).toBe("E_LIMIT");
    // White space outside the root element is read as before.
    expect(xml(" <a/> ", { skipBlankText: true }).root.local).toBe("a");
  });
});
