// The MathML checker: the strict XML reader first, then the lists of elements and attributes, the structure and the limits.
import { describe, expect, test } from "bun:test";
import { RenderError } from "../../src/errors.ts";
import { MATHML_ATTRIBUTES, MATHML_ELEMENTS, MATHML_NAMESPACE, mathmlValueAllowed, readMathml } from "../../src/math/mathml.ts";

const NS = `xmlns="${MATHML_NAMESPACE}"`;
const math = (body: string, attrs = ""): string => `<math ${NS}${attrs}>${body}</math>`;
const LIMIT = 8000;

/** The code, the line, the column and the message of the rejection of a source. */
function rejection(source: string, limit = LIMIT): { code: string; line: number | undefined; column: number | undefined; message: string } {
  try {
    readMathml(source, limit);
  } catch (err) {
    if (!(err instanceof RenderError)) throw err;
    return { code: err.code, line: err.line, column: err.column, message: err.message };
  }
  expect("no rejection").toBe("a rejection");
  throw new Error("the source did not reject");
}

/** The result of a source that the checker must accept. A rejection fails an assertion with its message. */
function read(source: string, limit = LIMIT): ReturnType<typeof readMathml> {
  try {
    return readMathml(source, limit);
  } catch (err) {
    expect(String(err)).toBe("no rejection");
    throw err;
  }
}

/** The rejection of a body that starts on line 2 of the source. */
const bodyRejection = (body: string): ReturnType<typeof rejection> => rejection(`<math ${NS}>\n${body}\n</math>`);

describe("the lists of the checker", () => {
  test("the element list holds the 29 names of the design", () => {
    expect([...MATHML_ELEMENTS].sort()).toEqual(
      [
        "math", "semantics", "mrow", "mstyle", "mpadded", "mphantom", "mfenced", "menclose", "msqrt", "mroot", "mfrac",
        "mi", "mn", "mo", "mtext", "ms", "mspace", "none", "mprescripts",
        "msub", "msup", "msubsup", "munder", "mover", "munderover", "mmultiscripts",
        "mtable", "mtr", "mtd",
      ].sort(),
    );
  });

  test("the element list holds no element that links, acts, annotates or loads", () => {
    for (const name of ["maction", "annotation", "annotation-xml", "mglyph", "merror", "mlabeledtr", "mstack", "apply", "script", "a"]) {
      expect([name, MATHML_ELEMENTS.has(name)]).toEqual([name, false]);
    }
  });

  test("the attribute table holds 53 names in 8 kinds, and no reference, identity, style or event name", () => {
    const names = Object.keys(MATHML_ATTRIBUTES);
    expect(names).toHaveLength(53);
    expect([...new Set(Object.values(MATHML_ATTRIBUTES))].sort()).toEqual(["boolean", "colour", "integer", "length", "list", "size", "text", "words"]);
    for (const name of ["href", "xlink:href", "id", "class", "style", "alttext", "src", "onclick", "xref", "actiontype", "encoding", "definitionURL"]) {
      expect([name, names.includes(name)]).toEqual([name, false]);
    }
    expect(names.filter((name) => name.startsWith("on") || name.startsWith("data-"))).toEqual([]);
  });

  test("the table has no name from the prototype of an object", () => {
    expect(mathmlValueAllowed("constructor", "true")).toBe(false);
    expect(mathmlValueAllowed("toString", "a")).toBe(false);
    expect(mathmlValueAllowed("__proto__", "a")).toBe(false);
  });
});

describe("a good source", () => {
  test("the checker writes the tree again with the namespace, display block and the display style of the source", () => {
    const out = read(math("<mi>x</mi>"), LIMIT);
    expect(out.text).toBe(`<math ${NS} display="block"><mstyle displaystyle="false"><mi>x</mi></mstyle></math>`);
    expect(out.elements).toBe(2);
    expect(out.textChars).toBe(1);
    expect(out.warnings).toEqual([]);
    expect(read(math("<mi>x</mi>", ' display="block"'), LIMIT).text).toBe(`<math ${NS} display="block"><mstyle displaystyle="true"><mi>x</mi></mstyle></math>`);
    expect(read(math("<mi>x</mi>", ' display="inline"'), LIMIT).text).toContain('<mstyle displaystyle="false">');
  });

  test("the attribute displaystyle of the root wins over display, and each other root attribute stays on the root", () => {
    const out = read(math("<mi>x</mi>", ' display="block" displaystyle="false" mathcolor="red"'), LIMIT);
    expect(out.text).toBe(`<math ${NS} display="block" mathcolor="red"><mstyle displaystyle="false"><mi>x</mi></mstyle></math>`);
    expect(read(math("<mi>x</mi>", ' displaystyle="true"'), LIMIT).text).toContain('<mstyle displaystyle="true">');
  });

  test("each prefix style reads the same, and the output has no prefix", () => {
    const plain = read(math("<mfrac><mi>a</mi><mn>2</mn></mfrac>"), LIMIT).text;
    const prefixed = read(`<m:math xmlns:m="${MATHML_NAMESPACE}"><m:mfrac><m:mi>a</m:mi><m:mn>2</m:mn></m:mfrac></m:math>`, LIMIT).text;
    expect(prefixed).toBe(plain);
    expect(plain).toContain("<mfrac><mi>a</mi><mn>2</mn></mfrac>");
  });

  test("the text and the values are escaped again, and a numeric reference is its character", () => {
    const out = read(math(`<mo>&amp;</mo><mo>&lt;</mo><mo>&#x2062;</mo><mtext>a "b" 'c' &gt;</mtext><mfenced open="&lt;" close="&quot;"><mi>x</mi></mfenced>`), LIMIT);
    expect(out.text).toContain("<mo>&amp;</mo><mo>&lt;</mo><mo>\u2062</mo><mtext>a &quot;b&quot; 'c' &gt;</mtext>");
    expect(out.text).toContain('<mfenced open="&lt;" close="&quot;">');
    expect(out.textChars).toBe(15);
  });

  test("a CDATA section is text, so its markup is escaped", () => {
    expect(read(math("<mtext><![CDATA[<script>&]]></mtext>"), LIMIT).text).toContain("<mtext>&lt;script&gt;&amp;</mtext>");
  });

  test("a comment and the XML declaration leave no trace", () => {
    const out = read(`<?xml version="1.0" encoding="UTF-8"?>\n<!-- a --><math ${NS}><!-- b --><mi>x</mi></math>`, LIMIT);
    expect(out.text).toBe(`<math ${NS} display="block"><mstyle displaystyle="false"><mi>x</mi></mstyle></math>`);
  });

  test("white space between elements is permitted and is not written", () => {
    expect(read(math("\n  <mrow>\n\t<mi>x</mi>\r\n  </mrow>\n"), LIMIT).text).toContain("<mstyle displaystyle=\"false\"><mrow><mi>x</mi></mrow></mstyle>");
  });

  test("a carriage return as a reference is white space", () => {
    expect(read(math("<mrow>&#13;&#9;&#10; <mi>x</mi></mrow>"), LIMIT).elements).toBe(3);
  });

  test("an mstyle element keeps its display style, and the root has its own", () => {
    expect(read(math('<mstyle displaystyle="true"><mi>x</mi></mstyle>'), LIMIT).text).toBe(
      `<math ${NS} display="block"><mstyle displaystyle="false"><mstyle displaystyle="true"><mi>x</mi></mstyle></mstyle></math>`,
    );
  });

  test("each permitted element reads in one source", () => {
    const body =
      "<semantics><mrow><mi>a</mi><mn>1</mn><mo>+</mo><mtext>t</mtext><ms>s</ms><mspace width=\"1em\"/></mrow></semantics>" +
      "<mstyle><mpadded><mphantom><mi>p</mi></mphantom></mpadded></mstyle><mfenced><mi>f</mi></mfenced><menclose notation=\"box\"><mi>e</mi></menclose>" +
      "<msqrt><mi>q</mi></msqrt><mroot><mi>r</mi><mn>3</mn></mroot><mfrac><mi>n</mi><mi>d</mi></mfrac>" +
      "<msub><mi>a</mi><mn>1</mn></msub><msup><mi>a</mi><mn>2</mn></msup><msubsup><mi>a</mi><mn>1</mn><mn>2</mn></msubsup>" +
      "<munder><mi>a</mi><mo>_</mo></munder><mover><mi>a</mi><mo>^</mo></mover><munderover><mo>&#x2211;</mo><mi>i</mi><mi>n</mi></munderover>" +
      "<mmultiscripts><mi>X</mi><mi>a</mi><none/><mprescripts/><mi>b</mi><mi>c</mi></mmultiscripts>" +
      "<mtable><mtr><mtd><mi>c</mi></mtd></mtr></mtable>";
    const out = read(math(body), LIMIT);
    const used = new Set([...out.text.matchAll(/<([a-z]+)/g)].map((m) => m[1]!));
    expect([...used].sort()).toEqual([...MATHML_ELEMENTS].sort());
  });

  test("an empty math element and an empty token are permitted", () => {
    expect(read(math(""), LIMIT).elements).toBe(1);
    expect(read(math("<mi></mi><mrow/>"), LIMIT).text).toContain("<mi></mi><mrow></mrow>");
  });

  test("a warning of the XML reader comes out", () => {
    const out = read(`<?xml version="1.0" encoding="latin1"?><math ${NS}/>`, LIMIT);
    expect(out.warnings).toHaveLength(1);
  });
});

describe("the strict XML reader runs first", () => {
  test("a DOCTYPE rejects before the checker reads an element", () => {
    const out = rejection(`<!DOCTYPE math PUBLIC "-//W3C//DTD MathML 2.0//EN" "http://www.w3.org/Math/DTD/mathml2/mathml2.dtd">\n<maction/>`);
    expect([out.code, out.line]).toEqual(["E_INPUT", 1]);
    expect(out.message).toContain("DOCTYPE");
  });

  test("an entity declaration rejects", () => {
    const out = rejection(`<!DOCTYPE math [<!ENTITY a "aaaa"><!ENTITY b "&a;&a;">]>\n${math("<mi>&b;</mi>")}`);
    expect([out.code, out.line]).toEqual(["E_INPUT", 1]);
  });

  test("a named entity rejects, and the message names the fix", () => {
    const out = bodyRejection("<mrow><mi>a</mi><mo>&InvisibleTimes;</mo><mi>b</mi></mrow>");
    expect([out.code, out.line, out.column]).toEqual(["E_INPUT", 2, 21]);
    expect(out.message).toBe(
      "line 2: the entity reference &InvisibleTimes; is not predefined; the reader expands no entity; write the character or a numeric reference such as &#x2062;",
    );
  });

  test("a named entity in an attribute value rejects with the same advice", () => {
    const out = bodyRejection('<mfenced open="&lang;"><mi>a</mi></mfenced>');
    expect([out.code, out.line]).toEqual(["E_INPUT", 2]);
    expect(out.message).toContain("write the character or a numeric reference");
  });

  test("each other fault of the reader keeps its message", () => {
    const out = bodyRejection("<mi>a</mn>");
    expect([out.code, out.line]).toEqual(["E_INPUT", 2]);
    expect(out.message).not.toContain("numeric reference");
  });

  test("a processing instruction rejects", () => {
    expect(rejection(`<?xml-stylesheet href="a.xsl"?>${math("")}`).code).toBe("E_INPUT");
  });

  test("a source that nests deeper than the bound rejects with E_LIMIT", () => {
    const out = rejection(math("<mrow>".repeat(300) + "</mrow>".repeat(300)));
    expect(out.code).toBe("E_LIMIT");
  });
});

describe("the root and the namespace", () => {
  test("a root that is not math rejects", () => {
    const out = rejection(`<mrow ${NS}><mi>x</mi></mrow>`);
    expect([out.code, out.line, out.column]).toEqual(["E_INPUT", 1, 1]);
    expect(out.message).toBe("line 1: the root element of a MathML source must be math; got mrow");
  });

  test("a math element with no namespace rejects, and the message shows the declaration", () => {
    const out = rejection("<math><mi>x</mi></math>");
    expect([out.code, out.line, out.column]).toEqual(["E_INPUT", 1, 1]);
    expect(out.message).toBe(`line 1: the element math is not in the MathML namespace; write xmlns="${MATHML_NAMESPACE}" on the root`);
  });

  test("the namespace is the URI of the W3C, with no slash at its end", () => {
    expect(MATHML_NAMESPACE).toBe("http://www.w3.org/1998/Math/MathML");
  });

  test("the advice on the declaration is for a root with the name math only", () => {
    expect(rejection("<mrow><mi>x</mi></mrow>").message).toBe("line 1: the element mrow is not in the MathML namespace");
    expect(rejection(math('<math xmlns="urn:x"/>')).message).toBe("line 1: the element math is not in the MathML namespace");
  });

  test("a math element in another namespace rejects", () => {
    expect(rejection('<math xmlns="http://www.w3.org/2000/svg"/>').message).toContain("is not in the MathML namespace");
  });

  test("an element of another namespace rejects with its line and column", () => {
    const out = bodyRejection('<mrow>\n  <svg:script xmlns:svg="http://www.w3.org/2000/svg">alert(1)</svg:script></mrow>');
    expect([out.code, out.line, out.column]).toEqual(["E_INPUT", 3, 3]);
    expect(out.message).toContain("the element svg:script is not in the MathML namespace");
  });

  test("an XHTML element in a token rejects", () => {
    const out = bodyRejection('<mtext><a xmlns="http://www.w3.org/1999/xhtml" href="http://example.com">x</a></mtext>');
    expect([out.code, out.line, out.column]).toEqual(["E_INPUT", 2, 8]);
  });

  test("a math element inside the root rejects", () => {
    const out = bodyRejection("<mrow><math><mi>x</mi></math></mrow>");
    expect([out.code, out.line, out.column]).toEqual(["E_INPUT", 2, 7]);
    expect(out.message).toBe("line 2: the element math is the root only");
  });
});

describe("the element list", () => {
  const cases: [string, string, string][] = [
    ["maction", '<maction actiontype="toggle"><mi>a</mi><mi>b</mi></maction>', "the element maction is not permitted"],
    ["mglyph", '<mrow><mglyph src="http://example.com/a.png" alt="a"/></mrow>', "the element mglyph is not permitted"],
    ["mglyph in a token", '<mi><mglyph src="http://example.com/a.png" alt="a"/></mi>', "the element mi holds text only; got the element mglyph"],
    ["merror", "<merror><mtext>x</mtext></merror>", "the element merror is not permitted"],
    ["mlabeledtr", "<mtable><mlabeledtr><mtd><mn>1</mn></mtd></mlabeledtr></mtable>", "the element mlabeledtr is not permitted"],
    ["mstack", "<mstack><mn>1</mn></mstack>", "the element mstack is not permitted"],
    ["a content element", "<apply><plus/><ci>a</ci></apply>", "the element apply is not permitted"],
    ["an unknown element", "<script>alert(1)</script>", "the element script is not permitted"],
    ["annotation alone", "<annotation>x</annotation>", "the element annotation is not permitted"],
    ["annotation-xml alone", "<annotation-xml><mi>x</mi></annotation-xml>", "the element annotation-xml is not permitted"],
    ["a name in capitals", "<MI>x</MI>", "the element MI is not permitted"],
    ["a name of the prototype", "<constructor>x</constructor>", "the element constructor is not permitted"],
  ];
  for (const [name, body, message] of cases) {
    test(`${name} rejects with E_INPUT and the line`, () => {
      const out = bodyRejection(body);
      expect([out.code, out.line]).toEqual(["E_INPUT", 2]);
      expect(out.message).toContain(message);
    });
  }

  test("the message of a rejected element says that the stage reads presentation MathML", () => {
    expect(bodyRejection("<maction><mi>a</mi></maction>").message).toBe("line 2: the element maction is not permitted; the stage reads presentation MathML only");
  });
});

describe("the structure rules", () => {
  test("a second child of semantics rejects at that child, and the message names the annotation", () => {
    const out = bodyRejection('<semantics><mi>a</mi>\n<annotation encoding="application/x-tex">a</annotation></semantics>');
    expect([out.code, out.line, out.column]).toEqual(["E_INPUT", 3, 1]);
    expect(out.message).toBe("line 3: a semantics element has one child; remove the element annotation");
  });

  test("an annotation-xml child and a second presentation child of semantics reject", () => {
    expect(bodyRejection('<semantics><mi>a</mi><annotation-xml encoding="text/html"><b xmlns="http://www.w3.org/1999/xhtml">x</b></annotation-xml></semantics>').message).toContain("remove the element annotation-xml");
    expect(bodyRejection("<semantics><mi>a</mi><mi>b</mi></semantics>").message).toContain("remove the element mi");
  });

  test("a semantics element with no child rejects", () => {
    expect(bodyRejection("<semantics/>").message).toBe("line 2: a semantics element has one child; got 0");
  });

  for (const [name, count] of [["mfrac", 2], ["mroot", 2], ["msub", 2], ["msup", 2], ["munder", 2], ["mover", 2], ["msubsup", 3], ["munderover", 3]] as const) {
    test(`${name} with ${count - 1} or ${count + 1} children rejects, and with ${count} it reads`, () => {
      const kids = (n: number): string => `<${name}>${"<mi>a</mi>".repeat(n)}</${name}>`;
      expect(read(math(kids(count)), LIMIT).elements).toBe(2 + count);
      for (const n of [count - 1, count + 1]) {
        const out = bodyRejection(kids(n));
        expect([out.code, out.line, out.column]).toEqual(["E_INPUT", 2, 1]);
        expect(out.message).toBe(`line 2: the element ${name} must have ${count} children; got ${n}`);
      }
    });
  }

  for (const name of ["mi", "mn", "mo", "mtext", "ms"]) {
    test(`the token ${name} with a child element rejects`, () => {
      const out = bodyRejection(`<${name}>a<mrow/></${name}>`);
      expect([out.code, out.line]).toEqual(["E_INPUT", 2]);
      expect(out.message).toBe(`line 2: the element ${name} holds text only; got the element mrow`);
    });
  }

  for (const name of ["mspace", "none", "mprescripts"]) {
    test(`the empty element ${name} with text or a child rejects`, () => {
      const wrap = (inner: string): string => (name === "mspace" ? inner : `<mmultiscripts><mi>a</mi>${inner}</mmultiscripts>`);
      expect(bodyRejection(wrap(`<${name}>x</${name}>`)).message).toBe(`line 2: the element ${name} must be empty`);
      expect(bodyRejection(wrap(`<${name}><mi>x</mi></${name}>`)).message).toBe(`line 2: the element ${name} must be empty`);
      expect(read(math(wrap(`<${name}> \n</${name}>`)), LIMIT).text).toContain(`<${name}></${name}>`);
    });
  }

  for (const name of ["math-root", "mrow", "msqrt", "mstyle", "mtable", "mtr", "mtd", "mfrac", "semantics", "mmultiscripts"]) {
    test(`text in ${name} rejects`, () => {
      const source =
        name === "math-root" ? `<math ${NS}>\nabc</math>`
        : name === "mtr" ? math(`\n<mtable><mtr>abc<mtd/></mtr></mtable>`)
        : name === "mtd" ? math(`\n<mtable><mtr><mtd>abc</mtd></mtr></mtable>`)
        : name === "mfrac" ? math(`\n<mfrac>abc<mi>a</mi><mi>b</mi></mfrac>`)
        : name === "semantics" || name === "mmultiscripts" ? math(`\n<${name}>abc<mi>a</mi></${name}>`)
        : math(`\n<${name}>abc</${name}>`);
      const out = rejection(source);
      expect(out.code).toBe("E_INPUT");
      const element = name === "math-root" ? "math" : name;
      expect(out.message).toContain(`the element ${element} holds text outside a token element; put the text in mi, mn, mo, mtext or ms`);
    });
  }

  test("the table elements reject outside their parent", () => {
    expect(bodyRejection("<mtd><mi>a</mi></mtd>").message).toBe("line 2: the element mtd must be a child of mtr");
    expect(bodyRejection("<mtr><mtd><mi>a</mi></mtd></mtr>").message).toBe("line 2: the element mtr must be a child of mtable");
    expect(bodyRejection("<mtable><mtd><mi>a</mi></mtd></mtable>").message).toBe("line 2: the element mtd must be a child of mtr");
    expect(bodyRejection("<mrow><mtr/></mrow>").message).toBe("line 2: the element mtr must be a child of mtable");
  });

  test("a table holds rows only, and a row holds cells only", () => {
    expect(bodyRejection("<mtable><mi>a</mi></mtable>").message).toBe("line 2: an mtable element holds mtr elements only; got mi");
    expect(bodyRejection("<mtable><mtr><mi>a</mi></mtr></mtable>").message).toBe("line 2: an mtr element holds mtd elements only; got mi");
    expect(bodyRejection("<mtable><mtr><mtr/></mtr></mtable>").message).toBe("line 2: the element mtr must be a child of mtable");
    expect(bodyRejection("<mtable><mtr><mtable/></mtr></mtable>").message).toBe("line 2: an mtr element holds mtd elements only; got mtable");
  });

  test("none and mprescripts reject outside mmultiscripts", () => {
    expect(bodyRejection("<mrow><none/></mrow>").message).toBe("line 2: the element none must be a child of mmultiscripts");
    expect(bodyRejection("<mprescripts/>").message).toBe("line 2: the element mprescripts must be a child of mmultiscripts");
  });

  test("mmultiscripts needs a base first and takes one mprescripts", () => {
    expect(bodyRejection("<mmultiscripts/>").message).toBe("line 2: the element mmultiscripts must have a base as its first child");
    expect(bodyRejection("<mmultiscripts><mprescripts/><mi>a</mi></mmultiscripts>").message).toBe("line 2: the element mmultiscripts must have a base as its first child");
    expect(bodyRejection("<mmultiscripts><none/><mi>a</mi></mmultiscripts>").message).toBe("line 2: the element mmultiscripts must have a base as its first child");
    expect(bodyRejection("<mmultiscripts><mi>a</mi><mprescripts/><mi>b</mi><mi>c</mi><mprescripts/></mmultiscripts>").message).toBe("line 2: the element mmultiscripts takes one mprescripts element");
    expect(read(math("<mmultiscripts><mi>a</mi><mprescripts/><mi>b</mi><mi>c</mi></mmultiscripts>"), LIMIT).elements).toBe(6);
  });
});

describe("the attribute list", () => {
  const rejected: [string, string][] = [
    ["href", '<mi href="javascript:alert(1)">a</mi>'],
    ["href with a plain URL", '<mrow href="https://example.com"><mi>a</mi></mrow>'],
    ["xlink:href", '<mi xmlns:xlink="http://www.w3.org/1999/xlink" xlink:href="#a">a</mi>'],
    ["id", '<mi id="a">a</mi>'],
    ["class", '<mi class="a">a</mi>'],
    ["style", '<mi style="color:red">a</mi>'],
    ["onclick", '<mi onclick="alert(1)">a</mi>'],
    ["onmouseover", '<mrow onmouseover="x()"><mi>a</mi></mrow>'],
    ["ONCLICK", '<mi ONCLICK="alert(1)">a</mi>'],
    ["src", '<mi src="a.png">a</mi>'],
    ["alttext", '<mrow alttext="a"><mi>a</mi></mrow>'],
    ["data-x", '<mi data-x="1">a</mi>'],
    ["xml:space", '<mtext xml:space="preserve">a</mtext>'],
    ["encoding", '<semantics encoding="x"><mi>a</mi></semantics>'],
    ["actiontype", '<mrow actiontype="toggle"><mi>a</mi></mrow>'],
    ["constructor", '<mi constructor="a">a</mi>'],
    ["an attribute in the MathML namespace", `<mi xmlns:m="${MATHML_NAMESPACE}" m:mathcolor="red">a</mi>`],
  ];
  for (const [name, body] of rejected) {
    test(`${name} rejects with E_INPUT, the line and the column of its element`, () => {
      const out = bodyRejection(body);
      expect([out.code, out.line, out.column]).toEqual(["E_INPUT", 2, 1]);
      expect(out.message).toMatch(/^line 2: the attribute \S+ of \S+ is not permitted$/);
    });
  }

  test("the message names the attribute and the element as the source writes them", () => {
    expect(bodyRejection('<mi href="x">a</mi>').message).toBe("line 2: the attribute href of mi is not permitted");
    expect(rejection(`<m:math xmlns:m="${MATHML_NAMESPACE}"><m:mi xmlns:x="http://www.w3.org/1999/xlink" x:href="#a">a</m:mi></m:math>`).message).toBe(
      "line 1: the attribute x:href of m:mi is not permitted",
    );
  });

  test("alttext on the root rejects", () => {
    expect(rejection(math("<mi>a</mi>", ' alttext="a"')).message).toBe("line 1: the attribute alttext of math is not permitted");
  });

  test("display is an attribute of the root only", () => {
    expect(bodyRejection('<mrow display="block"><mi>a</mi></mrow>').message).toBe("line 2: the attribute display of mrow is not permitted");
  });

  const values: [string, string[], string[]][] = [
    ["displaystyle", ["true", "false"], ["", "TRUE", "1", "yes", "true false", " true"]],
    ["stretchy", ["true", "false"], ["maybe"]],
    ["scriptlevel", ["0", "1", "+1", "-2", "999"], ["", "x", "1.5", "1000", "+-1", "1 2", "0x1"]],
    ["rowspan", ["1", "0", "999"], ["-1", "+1", "1000", "x", ""]],
    ["columnspan", ["2"], ["-1", "two"]],
    ["width", ["1em", "0", "-0.5em", "+2pt", ".5ex", "200%", "0.5width", "thickmathspace", "negativeveryverythinmathspace", "auto", "fit", "1.5px", "123456.123456mm", "1em 2em 3em", "  1em  2em  ", "1em\t2em\n3em\r4em"],
      ["", " ", "abc", "1e9em", "1em;", "1 em", "1234567em", "1.1234567em", "1.em", "calc(1em)", "1em,2em", "1emem", "1em%", "1em url(x)", "url(x)", "1EM", "--1em", "mathspace", "negativemathspace", "1in1"]],
    ["columnspacing", ["1em 2em", Array.from({ length: 64 }, () => "1em").join(" ")], [Array.from({ length: 65 }, () => "1em").join(" ")]],
    ["linethickness", ["thin", "medium", "thick", "2px", "0"], ["heavy"]],
    ["maxsize", ["infinity", "3em"], ["Infinity", "inf"]],
    ["mathsize", ["small", "normal", "big", "2em", "150%", "0.0001", "1.5"], ["", "0", "0.0", "0em", "-3em", "+2em", "1em 2em", "huge", "thin", "auto", "infinity", ".000000"]],
    ["columnalign", ["left", "left center right", "axis 1", "baseline -1", "bottom", "left\tright\ncenter"], ["", "Left", "left a_b", "a_b left", "left;right", "left,right", "a_b", "x".repeat(33), "1234", "url(x)"]],
    ["notation", ["box", "updiagonalstrike box", "a-b-c-d"], ["a-b-c-d-e", "-a", "a-", "a--b"]],
    ["display", ["block", "inline"], ["", "Block", "none", "block inline"]],
    ["dir", ["ltr", "rtl"], ["auto", "RTL"]],
    ["form", ["prefix", "infix", "postfix"], ["zz", "Prefix", ""]],
    ["mathvariant", ["normal", "bold", "italic", "bold-italic", "double-struck", "bold-fraktur", "script", "bold-script", "fraktur", "sans-serif", "bold-sans-serif", "sans-serif-italic", "sans-serif-bold-italic", "monospace"],
      ["initial", "tailed", "looped", "stretched", "bogus", "-tex-calligraphic", "-mhchem", "Bold", ""]],
    ["mathcolor", ["red", "Red", "#f00", "#f00f", "#ff0000", "#ff0000ff", "transparent"], ["", "#f", "#ff", "#fffff", "#fffffff", "#fffffffff", "#ggg", "#gggggg", "#ggggggff", "rgb(1,2,3)", "red;", "url(#a)", "a b", "x".repeat(33), "re-d"]],
    ["mathbackground", ["yellow"], ["expression(1)"]],
    ["open", ["(", "[", "", "<", '"', "\u27e8", "x".repeat(16)], ["x".repeat(17)]],
    ["separators", [",", ";,", ""], ["x".repeat(17)]],
    ["lquote", ["\u00ab"], ["x".repeat(17)]],
  ];
  for (const [name, good, bad] of values) {
    test(`the values of ${name}`, () => {
      for (const value of good) expect([value, mathmlValueAllowed(name, value)]).toEqual([value, true]);
      for (const value of bad) expect([value, mathmlValueAllowed(name, value)]).toEqual([value, false]);
    });
  }

  test("each name of the table has a kind that accepts some value and rejects a markup value", () => {
    const sample: Record<string, string> = { boolean: "true", integer: "1", length: "1em", size: "2em", words: "left", colour: "red", text: "(" };
    const lists: Record<string, string> = { display: "block", dir: "ltr", form: "infix", mathvariant: "bold" };
    for (const [name, kind] of Object.entries(MATHML_ATTRIBUTES)) {
      expect([name, mathmlValueAllowed(name, kind === "list" ? lists[name]! : sample[kind]!)]).toEqual([name, true]);
      expect([name, mathmlValueAllowed(name, "javascript:alert(1)//" + "x".repeat(20))]).toEqual([name, false]);
    }
  });

  test("a bad value rejects with E_INPUT, the line, and the value in the message", () => {
    const out = bodyRejection('<mstyle scriptlevel="x"><mi>a</mi></mstyle>');
    expect([out.code, out.line, out.column]).toEqual(["E_INPUT", 2, 1]);
    expect(out.message).toBe('line 2: the value "x" of the attribute scriptlevel of mstyle is not permitted');
  });

  test("a long bad value is cut in the message", () => {
    const out = bodyRejection(`<mi mathcolor="${"x".repeat(200)}">a</mi>`);
    expect(out.message).toBe(`line 2: the value "${"x".repeat(40)}..." of the attribute mathcolor of mi is not permitted`);
  });

  test("a bad value of 40 characters is shown whole", () => {
    expect(bodyRejection(`<mi mathcolor="${"x".repeat(40)}">a</mi>`).message).toBe(`line 2: the value "${"x".repeat(40)}" of the attribute mathcolor of mi is not permitted`);
  });

  test("a good value is written as the source has it", () => {
    const out = read(math('<mtable columnalign="left right" rowspacing="1em 2em"><mtr><mtd columnspan="2"><mi mathvariant="bold" mathcolor="#f00">a</mi></mtd></mtr></mtable>'), LIMIT);
    expect(out.text).toContain('<mtable columnalign="left right" rowspacing="1em 2em"><mtr><mtd columnspan="2"><mi mathvariant="bold" mathcolor="#f00">a</mi></mtd></mtr></mtable>');
  });
});

describe("the limits", () => {
  test("a source with more elements than the limit rejects with E_LIMIT, and one at the limit reads", () => {
    expect(read(math("<mi>a</mi>".repeat(9)), 10).elements).toBe(10);
    const out = rejection(math("<mi>a</mi>\n".repeat(10)), 10);
    expect([out.code, out.line, out.column]).toEqual(["E_LIMIT", 10, 1]);
    expect(out.message).toBe("line 10: the MathML source holds more than 10 elements (maxMathChars)");
  });

  test("the text of all tokens over the limit rejects with E_LIMIT, and text at the limit reads", () => {
    expect(read(math("<mtext>abcde</mtext><mi>fgh</mi>"), 8).textChars).toBe(8);
    const out = rejection(math("<mtext>abcde</mtext>\n<mi>fghi</mi>"), 8);
    expect([out.code, out.line, out.column]).toEqual(["E_LIMIT", 2, 1]);
    expect(out.message).toBe("line 2: the token elements of the MathML source hold more than 8 characters (maxMathChars)");
  });

  test("the element limit of the XML reader applies before the checker", () => {
    expect(rejection(math("<mi/>".repeat(20001)), 1e9).code).toBe("E_LIMIT");
  });

  test("the checker walks a deep tree and a wide tree with no recursion fault", () => {
    const deep = read(math("<mrow>".repeat(250) + "<mi>a</mi>" + "</mrow>".repeat(250)), LIMIT);
    expect(deep.elements).toBe(252);
    const wide = read(math("<mo>+</mo>".repeat(7999)), LIMIT);
    expect(wide.elements).toBe(8000);
  });
});
