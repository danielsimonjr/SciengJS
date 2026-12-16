// Invariant I4: the XML reader and the BPMN mapper read a source in linear time. The test counts the work in steps
// through src/scan-work.ts at two sizes 8 times apart, never in time. A construct that the reader reads with an
// uncounted loop fails on the floor, and a construct that it reads again for each item fails on the ceiling.
import { describe, expect, test } from "bun:test";
import { readBpmn } from "../../src/bpmn/model.ts";
import { MAX_XML_ATTRIBUTES, readXml } from "../../src/xml/strict.ts";
import { scanWork } from "../../src/scan-work.ts";

const MODEL = "http://www.omg.org/spec/BPMN/20100524/MODEL";

interface Shape {
  name: string;
  /** A source with `n` copies of the construct. */
  source: (n: number) => string;
  read?: (source: string) => unknown;
}

const attributes = Array.from({ length: MAX_XML_ATTRIBUTES - 1 }, (_, i) => `a${i}="v"`).join(" ");
const declarations = Array.from({ length: MAX_XML_ATTRIBUTES - 1 }, (_, i) => `xmlns:p${i}="urn:${i}"`).join(" ");
const bpmn = (body: string): string => `<definitions xmlns="${MODEL}"><process>${body}</process></definitions>`;

const SHAPES: Shape[] = [
  { name: "sibling elements", source: (n) => `<a>${"<b/>".repeat(n)}</a>` },
  { name: "elements with an end tag", source: (n) => `<a>${"<b></b>".repeat(n)}</a>` },
  { name: "runs of text between elements", source: (n) => `<a>${"text<b/>".repeat(n)}</a>` },
  { name: "one long text in each of many elements", source: (n) => `<a>${`<b>${"t".repeat(1000)}</b>`.repeat(n / 100)}</a>` },
  { name: "references in text", source: (n) => `<a>${`<b>${"&amp;".repeat(100)}</b>`.repeat(n / 100)}</a>` },
  { name: "an ampersand that starts no reference, at the end of many elements", source: (n) => `<a>${"<b>x</b>".repeat(n)}&` },
  { name: "character references in attribute values", source: (n) => `<a>${`<b x="${"&#65;".repeat(100)}"/>`.repeat(n / 100)}</a>` },
  { name: "many attributes on each element", source: (n) => `<a>${`<b ${attributes}/>`.repeat(n / 50)}</a>` },
  { name: "many namespace declarations on each element", source: (n) => `<a>${`<b ${declarations}><p0:c/></b>`.repeat(n / 50)}</a>` },
  { name: "a prefix on each element, declared at the root", source: (n) => `<p:a xmlns:p="urn:p">${"<p:b p:x='1'/>".repeat(n)}</p:a>` },
  { name: "one declaration of the same prefix at each of many siblings", source: (n) => `<a>${`<p:b xmlns:p="urn:p"><p:c/></p:b>`.repeat(n)}</a>` },
  { name: "blanks in a start tag", source: (n) => `<a${" ".repeat(n)}x${" ".repeat(n)}=${" ".repeat(n)}"1"${" ".repeat(n)}/>` },
  { name: "blanks in an end tag", source: (n) => `<a></a${" ".repeat(n)}>` },
  { name: "blanks outside the root", source: (n) => `${" ".repeat(n)}<a/>${"\n".repeat(n)}` },
  { name: "comments", source: (n) => `<a>${"<!-- c -->".repeat(n)}</a>` },
  { name: "one long comment with many hyphens", source: (n) => `<a><!--${" -".repeat(n)} --></a>` },
  { name: "CDATA sections", source: (n) => `<a>${"<b><![CDATA[x]]></b>".repeat(n)}</a>` },
  { name: "brackets in text", source: (n) => `<a>${`<b>${"]".repeat(100)}</b>`.repeat(n / 100)}</a>` },
  { name: "line ends in text and in a value", source: (n) => `<a>${`<b x="${"\r\n".repeat(50)}">${"\r\n".repeat(50)}</b>`.repeat(n / 100)}</a>` },
  { name: "an end tag that does not agree, after many lines", source: (n) => `<a>${"<b/>\n".repeat(n)}</c>` },
  { name: "an element that does not close, after many lines", source: (n) => `<a>${"<b/>\n".repeat(n)}` },
  { name: "the XML declaration with blanks", source: (n) => `<?xml${" ".repeat(n)}version${" ".repeat(n)}=${" ".repeat(n)}"1.0"${" ".repeat(n)}?><a/>` },
  { name: "BPMN tasks and flows", source: (n) => bpmn(`<task id="a"/>${`<task/><sequenceFlow sourceRef="a" targetRef="a"/>`.repeat(n)}`), read: readBpmn },
  { name: "BPMN elements of many kinds that are not drawn, each on its line", source: (n) => bpmn(`<task/>${Array.from({ length: n }, (_, i) => `<k${10000 + i}/>\n`).join("")}`), read: readBpmn },
  { name: "BPMN elements of one kind that is not drawn", source: (n) => bpmn(`<task/>${"<dataObject/>\n".repeat(n)}`), read: readBpmn },
  { name: "a BPMN flow with a bad reference, after many lines", source: (n) => bpmn(`${"<task/>\n".repeat(n)}<sequenceFlow sourceRef="a" targetRef="a"/>`), read: readBpmn },
];

/** The steps of one read of the shape with `n` copies. A rejection still counts its steps. */
function steps(shape: Shape, n: number): { steps: number; length: number } {
  const source = shape.source(n);
  scanWork.characters = 0;
  try {
    (shape.read ?? readXml)(source);
  } catch {
    // A rejection is fine here: the count is the subject.
  }
  return { steps: scanWork.characters, length: source.length };
}

describe("I4: each XML construct costs linear steps", () => {
  for (const shape of SHAPES) {
    test(shape.name, () => {
      const small = steps(shape, 2000);
      const large = steps(shape, 16000);
      // The reader checks each character once, so the count is not less than the length of the source.
      expect(small.steps).toBeGreaterThanOrEqual(small.length);
      expect(large.steps).toBeGreaterThanOrEqual(large.length);
      // Linear: 8 times the copies cost not more than 8 times the steps, plus the fixed part of the source.
      expect(large.steps).toBeLessThanOrEqual(8 * small.steps + 64);
      // The reader reads a character a small fixed number of times.
      expect(large.steps).toBeLessThanOrEqual(6 * large.length);
    });
  }

  test("the reader counts the character check, the search and the copy", () => {
    const n = 10000;
    const count = (source: string): number => {
      scanWork.characters = 0;
      readXml(source);
      return scanWork.characters;
    };
    // A comment: the character check and the search for its end.
    expect(count(`<a><!--${"x".repeat(n)}--></a>`)).toBeGreaterThanOrEqual(2 * n);
    // A text: the character check, the search for its end and the copy.
    expect(count(`<a>${"x".repeat(n)}</a>`)).toBeGreaterThanOrEqual(3 * n);
  });

  test("the step limit of a test ends a read early", () => {
    scanWork.limit = 100;
    try {
      expect(() => readXml(`<a>${"<b/>".repeat(1000)}</a>`)).toThrow("the scan read more than 100 characters");
    } finally {
      scanWork.limit = Number.POSITIVE_INFINITY;
    }
  });
});
