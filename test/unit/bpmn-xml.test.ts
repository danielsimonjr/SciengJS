// The strict XML reader of the BPMN input: each construct that it reads, each rejection and each limit.
import { describe, expect, test } from "bun:test";
import {
  MAX_XML_ATTRIBUTES,
  MAX_XML_ELEMENTS,
  MAX_XML_NAME,
  MAX_XML_TEXT,
  MAX_XML_VALUE,
  readXml,
  xmlAttribute,
  xmlLines,
  xmlPosition,
  type XmlElement,
} from "../../src/xml/strict.ts";
import { MAX_NESTING } from "../../src/nesting.ts";

interface Caught {
  code?: string;
  message?: string;
  line?: number;
  column?: number;
}

function caught(source: string): Caught {
  try {
    readXml(source);
  } catch (error) {
    const e = error as Caught;
    return { code: e.code, message: e.message, line: e.line, column: e.column };
  }
  return {};
}

const root = (source: string): XmlElement => readXml(source).root;

describe("the XML reader reads the constructs of XML", () => {
  test("an element with a start tag and an end tag", () => {
    const r = root("<a></a>");
    expect({ name: r.name, local: r.local, namespace: r.namespace, text: r.text, children: r.children.length, offset: r.offset }).toEqual({
      name: "a",
      local: "a",
      namespace: "",
      text: "",
      children: 0,
      offset: 0,
    });
  });

  test("an empty-element tag, with and without a blank before the slash", () => {
    expect(root("<a/>").name).toBe("a");
    expect(root("<a />").name).toBe("a");
    expect(root("<a x='1' />").attributes.length).toBe(1);
  });

  test("children in the order of the source, with their offsets", () => {
    const r = root("<a><b/><c><d/></c><e></e></a>");
    expect(r.children.map((c) => c.name)).toEqual(["b", "c", "e"]);
    expect(r.children[1]!.children.map((c) => c.name)).toEqual(["d"]);
    expect(r.children.map((c) => c.offset)).toEqual([3, 7, 18]);
  });

  test("attributes in double and single quotes, with blanks around the equals sign", () => {
    const r = root(`<a x="1" y='2' z = "3"\n  w\t=\t'4'/>`);
    expect(r.attributes.map((a) => [a.name, a.value])).toEqual([
      ["x", "1"],
      ["y", "2"],
      ["z", "3"],
      ["w", "4"],
    ]);
    expect(r.attributes.every((a) => a.namespace === "" && a.local === a.name)).toBe(true);
  });

  test("a quote of the other kind in an attribute value", () => {
    expect(root(`<a x="it's" y='say "hi"'/>`).attributes.map((a) => a.value)).toEqual(["it's", 'say "hi"']);
  });

  test("a blank before the end of a start tag and of an end tag", () => {
    expect(root("<a ><b\n></b\n></a >").children[0]!.name).toBe("b");
  });

  test("the text of an element, without the text of its children", () => {
    const r = root("<a>one<b>two</b>three</a>");
    expect(r.text).toBe("onethree");
    expect(r.children[0]!.text).toBe("two");
  });

  test("the five predefined entity references in text and in an attribute value", () => {
    const r = root(`<a x="&lt;&gt;&amp;&quot;&apos;">&lt;&gt;&amp;&quot;&apos;</a>`);
    expect(r.text).toBe(`<>&"'`);
    expect(r.attributes[0]!.value).toBe(`<>&"'`);
  });

  test("a reference between plain text keeps the text on each side", () => {
    expect(root("<a>ab&amp;cd&lt;ef</a>").text).toBe("ab&cd<ef");
    expect(root(`<a x="ab&amp;cd&lt;ef"/>`).attributes[0]!.value).toBe("ab&cd<ef");
  });

  test("decimal and hexadecimal character references", () => {
    expect(root("<a>&#65;&#x42;&#x63;&#x1F600;&#10;</a>").text).toBe("ABc\u{1F600}\n");
    expect(root(`<a x="&#9;&#10;&#13;&#xD7FF;&#xE000;&#xFFFD;&#x10000;&#x10FFFF;&#x20;"/>`).attributes[0]!.value).toBe(
      "\t\n\r\uD7FF\uE000\uFFFD\u{10000}\u{10FFFF} ",
    );
    expect(root("<a>&#0000000065;&#x0000041;</a>").text).toBe("AA");
  });

  test("a CDATA section is text with no markup and no reference", () => {
    const r = root("<a>x<![CDATA[<b>&amp;]]&gt;]] >]]>y</a>");
    expect(r.text).toBe("x<b>&amp;]]&gt;]] >y");
    expect(r.children.length).toBe(0);
    expect(root("<a><![CDATA[]]></a>").text).toBe("");
  });

  test("a comment in the root, before the root and after the root", () => {
    const r = root("<!-- a - b --><a>x<!-- <b> &nope; -->y</a><!---->\n");
    expect(r.text).toBe("xy");
    expect(r.children.length).toBe(0);
  });

  test("white space before and after the root element", () => {
    expect(root(" \t\r\n<a/>\n \t\r").name).toBe("a");
  });

  test("the XML declaration at the start of the source", () => {
    expect(readXml(`<?xml version="1.0"?><a/>`).warnings).toEqual([]);
    expect(readXml(`<?xml version='1.0' encoding="UTF-8" standalone="yes" ?>\n<a/>`).warnings).toEqual([]);
    expect(readXml(`<?xml version="1.0" encoding="utf-8" standalone='no'?><a/>`).warnings).toEqual([]);
    expect(readXml(`<?xml version = "1.0" standalone="no"?><a/>`).root.name).toBe("a");
  });

  test("an encoding that is not UTF-8 gives a warning", () => {
    expect(readXml(`<?xml version="1.0" encoding="ISO-8859-1"?><a/>`).warnings).toEqual([
      "line 1: the XML declaration names the encoding ISO-8859-1; the reader does not decode the source and reads it as text",
    ]);
  });

  test("one byte order mark before the declaration or the root", () => {
    expect(root(`\uFEFF<?xml version="1.0"?><a/>`).name).toBe("a");
    expect(root("\uFEFF<a/>").offset).toBe(1);
    expect(caught("\uFEFF\uFEFF<a/>").code).toBe("E_INPUT");
    expect(caught("<a/>\uFEFF").code).toBe("E_INPUT");
  });

  test("a tab and a line end in an attribute value become one space each", () => {
    expect(root(`<a x="a\tb\nc\rd\r\ne"/>`).attributes[0]!.value).toBe("a b c d e");
  });

  test("CRLF and CR in text and in a CDATA section become LF", () => {
    expect(root("<a>a\r\nb\rc\nd</a>").text).toBe("a\nb\nc\nd");
    expect(root("<a><![CDATA[a\r\nb\rc]]></a>").text).toBe("a\nb\nc");
    expect(root("<a>a\r</a>").text).toBe("a\n");
  });

  test("a character reference to CR stays CR", () => {
    expect(root("<a>&#13;&#10;</a>").text).toBe("\r\n");
  });

  test("names with a digit, a hyphen, a dot, an underscore and a letter outside ASCII", () => {
    const r = root(`<_a-b.c1 d-1.x_="1" \u00e9l\u00e9ment="2"/>`);
    expect(r.name).toBe("_a-b.c1");
    expect(r.attributes.map((a) => a.name)).toEqual(["d-1.x_", "\u00e9l\u00e9ment"]);
  });

  test("characters outside the Basic Multilingual Plane in text and in a value", () => {
    const r = root(`<a x="\u{1F600}">\u{1F600}\uE000\uFFFD\uD7FF</a>`);
    expect(r.text).toBe("\u{1F600}\uE000\uFFFD\uD7FF");
    expect(r.attributes[0]!.value).toBe("\u{1F600}");
  });

  test("the attribute lookup reads an attribute by its local name and its namespace", () => {
    const r = root(`<a xmlns:p="urn:p" x="1" p:x="2" constructor="3"/>`);
    expect(xmlAttribute(r, "x")).toBe("1");
    expect(xmlAttribute(r, "x", "urn:p")).toBe("2");
    expect(xmlAttribute(r, "y")).toBeUndefined();
    expect(xmlAttribute(r, "x", "urn:q")).toBeUndefined();
    expect(xmlAttribute(r, "constructor")).toBe("3");
    expect(xmlAttribute(root('<a xmlns:xmlnsx="urn:x" xmlnsx:key="value"/>'), "key", "urn:x")).toBe("value");
    expect(xmlAttribute(root("<a/>"), "constructor")).toBeUndefined();
  });
});

describe("the XML reader resolves the namespaces", () => {
  test("a prefix on the element that declares it", () => {
    const r = root(`<p:a xmlns:p="urn:p"/>`);
    expect({ name: r.name, local: r.local, namespace: r.namespace }).toEqual({ name: "p:a", local: "a", namespace: "urn:p" });
    expect(r.attributes).toEqual([]);
  });

  test("a default namespace applies to an element and not to an attribute", () => {
    const r = root(`<a xmlns="urn:d" x="1"><b/></a>`);
    expect([r.namespace, r.children[0]!.namespace]).toEqual(["urn:d", "urn:d"]);
    expect(r.attributes).toEqual([{ name: "x", namespace: "", local: "x", value: "1" }]);
  });

  test("an attribute with a prefix has the namespace of the prefix", () => {
    const r = root(`<a xmlns:p="urn:p" p:x="1"/>`);
    expect(r.attributes).toEqual([{ name: "p:x", namespace: "urn:p", local: "x", value: "1" }]);
  });

  test("a declaration ends with its element", () => {
    const r = root(`<a xmlns="urn:1" xmlns:p="urn:p1"><b xmlns="urn:2" xmlns:p="urn:p2"><p:c/><d/></b><p:e/><f/></a>`);
    const b = r.children[0]!;
    expect(b.namespace).toBe("urn:2");
    expect(b.children.map((c) => c.namespace)).toEqual(["urn:p2", "urn:2"]);
    expect(r.children.slice(1).map((c) => c.namespace)).toEqual(["urn:p1", "urn:1"]);
  });

  test("a declaration on an empty-element tag ends with that tag", () => {
    const r = root(`<a xmlns:p="urn:1"><p:b xmlns:p="urn:2"/><p:c/></a>`);
    expect(r.children.map((c) => c.namespace)).toEqual(["urn:2", "urn:1"]);
    expect(caught(`<a><b xmlns:p="urn:2"/><p:c/></a>`).message).toBe("line 1: the prefix p has no declaration");
  });

  test("an empty default declaration removes the default namespace", () => {
    const r = root(`<a xmlns="urn:d"><b xmlns=""><c/></b><d/></a>`);
    expect(r.children[0]!.namespace).toBe("");
    expect(r.children[0]!.children[0]!.namespace).toBe("");
    expect(r.children[1]!.namespace).toBe("urn:d");
  });

  test("the prefix xml has its fixed namespace with no declaration", () => {
    const r = root(`<a xml:lang="en"/>`);
    expect(r.attributes[0]).toEqual({ name: "xml:lang", namespace: "http://www.w3.org/XML/1998/namespace", local: "lang", value: "en" });
    expect(root(`<a xmlns:xml="http://www.w3.org/XML/1998/namespace" xml:space="preserve"/>`).attributes.length).toBe(1);
  });

  test("a reference in a namespace URI is decoded", () => {
    expect(root(`<p:a xmlns:p="urn:a&amp;b"/>`).namespace).toBe("urn:a&b");
  });

  test("two prefixes of one URI give the same namespace", () => {
    const r = root(`<a xmlns:p="urn:x" xmlns:q="urn:x"><p:b/><q:b/></a>`);
    expect(r.children.map((c) => `${c.namespace} ${c.local}`)).toEqual(["urn:x b", "urn:x b"]);
  });

  test("a prefix that is a name of Object.prototype needs a declaration", () => {
    expect(caught("<constructor:a/>").message).toBe("line 1: the prefix constructor has no declaration");
    expect(caught("<a toString:x='1'/>").message).toBe("line 1: the prefix toString has no declaration");
  });
});

describe("the XML reader rejects with E_INPUT, the line and the column", () => {
  const cases: [string, string, string, number, number | undefined][] = [
    ["a DOCTYPE", `<?xml version="1.0"?>\n<!DOCTYPE a>\n<a/>`, "line 2: a DOCTYPE declaration is not permitted; the reader reads no DTD and expands no entity", 2, 1],
    ["a DOCTYPE with an internal subset", `<!DOCTYPE a [<!ENTITY x "y">]><a>&x;</a>`, "line 1: a DOCTYPE declaration is not permitted; the reader reads no DTD and expands no entity", 1, 1],
    ["a DOCTYPE in the root", `<a><!DOCTYPE a></a>`, "line 1: a DOCTYPE declaration is not permitted; the reader reads no DTD and expands no entity", 1, 4],
    ["an entity declaration", `<a>\n  <!ENTITY x "y"></a>`, "line 2: an entity declaration is not permitted; the reader expands no entity", 2, 3],
    ["an element declaration", `<!ELEMENT a ANY><a/>`, "line 1: a <! declaration is not permitted", 1, 1],
    ["an attribute list declaration", `<a><!ATTLIST a x CDATA #IMPLIED></a>`, "line 1: a <! declaration is not permitted", 1, 4],
    ["a short comment opener", `<a><!- x --></a>`, "line 1: a <! declaration is not permitted", 1, 4],
    ["a CDATA opener in lower case", `<a><![cdata[x]]></a>`, "line 1: a <! declaration is not permitted", 1, 4],
    ["a CDATA section outside the root", `<![CDATA[x]]><a/>`, "line 1: a CDATA section is outside the root element", 1, 1],
    ["a CDATA section after the root", `<a/><![CDATA[x]]>`, "line 1: a CDATA section is outside the root element", 1, 5],
    ["a processing instruction", `<a><?php echo 1; ?></a>`, "line 1: a processing instruction is not permitted", 1, 4],
    ["a style sheet instruction", `<?xml-stylesheet href="a.xsl"?><a/>`, "line 1: a processing instruction is not permitted", 1, 1],
    ["a declaration with no blank", `<?xml?><a/>`, "line 1: a processing instruction is not permitted", 1, 1],
    ["an XML declaration after a blank", ` <?xml version="1.0"?><a/>`, "line 1: the XML declaration must be at the start of the source", 1, 2],
    ["an XML declaration in the root", `<a>\n<?xml version="1.0"?></a>`, "line 2: the XML declaration must be at the start of the source", 2, 1],
    ["a second XML declaration", `<?xml version="1.0"?><?xml version="1.0"?><a/>`, "line 1: the XML declaration must be at the start of the source", 1, 22],
    ["version 1.1", `<?xml version="1.1"?><a/>`, "line 1: the XML declaration must have the version 1.0", 1, 1],
    ["a version value on another name", `<?xml encoding="1.0"?><a/>`, "line 1: the XML declaration must have the version 1.0", 1, 1],
    ["no version", `<?xml encoding="UTF-8"?><a/>`, "line 1: the XML declaration must have the version 1.0", 1, 1],
    ["an empty declaration", `<?xml ?><a/>`, "line 1: the XML declaration must have the version 1.0", 1, 1],
    ["encoding before version", `<?xml encoding="UTF-8" version="1.0"?><a/>`, "line 1: the XML declaration must have the version 1.0", 1, 1],
    ["standalone before encoding", `<?xml version="1.0" standalone="yes" encoding="UTF-8"?><a/>`, "line 1: the XML declaration holds encoding in a place that XML does not permit", 1, 38],
    ["version two times", `<?xml version="1.0" version="1.0"?><a/>`, "line 1: the XML declaration holds version in a place that XML does not permit", 1, 21],
    ["an unknown pseudo-attribute", `<?xml version="1.0" other="1"?><a/>`, "line 1: the XML declaration holds other in a place that XML does not permit", 1, 21],
    ["a bad standalone", `<?xml version="1.0" standalone="maybe"?><a/>`, "line 1: the standalone value of the XML declaration must be yes or no", 1, 21],
    ["a bad encoding name", `<?xml version="1.0" encoding="a b"?><a/>`, "line 1: the encoding of the XML declaration is not an encoding name", 1, 21],
    ["an empty encoding name", `<?xml version="1.0" encoding=""?><a/>`, "line 1: the encoding of the XML declaration is not an encoding name", 1, 21],
    ["a declaration that does not close", `<?xml version="1.0"><a/>`, "line 1: the XML declaration does not close", 1, 1],
    ["a declaration with no end", `<?xml version="1.0" `, "line 1: the XML declaration does not close", 1, 1],
    ["a declaration value with no quote", `<?xml version=1.0?><a/>`, "line 1: the XML declaration does not close", 1, 1],
    ["a declaration value with no equals sign", `<?xml version "1.0"?><a/>`, "line 1: the XML declaration does not close", 1, 1],
    ["a declaration value with an open quote", `<?xml version="1.0?><a/>`, "line 1: the XML declaration does not close", 1, 1],
    ["an entity reference that is not predefined", `<a>&nbsp;</a>`, "line 1: the entity reference &nbsp; is not predefined; the reader expands no entity", 1, 4],
    ["an entity reference in a value", `<a x="1&xxe;"/>`, "line 1: the entity reference &xxe; is not predefined; the reader expands no entity", 1, 8],
    ["a predefined name in upper case", `<a>&AMP;</a>`, "line 1: the entity reference &AMP; is not predefined; the reader expands no entity", 1, 4],
    ["a name of Object.prototype as an entity", `<a>&constructor;</a>`, "line 1: the entity reference &constructor; is not predefined; the reader expands no entity", 1, 4],
    ["an ampersand with no reference", `<a>a & b</a>`, "line 1: the character & starts no reference; write &amp;", 1, 6],
    ["an ampersand with no semicolon", `<a>&amp</a>`, "line 1: the character & starts no reference; write &amp;", 1, 4],
    ["an ampersand before a far semicolon", `<a>&aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa;</a>`, "line 1: the character & starts no reference; write &amp;", 1, 4],
    ["an empty reference", `<a>&;</a>`, "line 1: the character & starts no reference; write &amp;", 1, 4],
    ["a reference with a blank", `<a>&a b;</a>`, "line 1: the character & starts no reference; write &amp;", 1, 4],
    ["a reference whose semicolon is in the next attribute", `<a x="&amp" y=";"/>`, "line 1: the character & starts no reference; write &amp;", 1, 7],
    ["a character reference whose semicolon is in the next attribute", `<a x="&#6" y="5;"/>`, "line 1: the character & starts no reference; write &amp;", 1, 7],
    ["a parameter entity reference", `<a>%x;&y;</a>`, "line 1: the entity reference &y; is not predefined; the reader expands no entity", 1, 7],
    ["a character reference to NUL", `<a>&#0;</a>`, "line 1: the character reference &#0; names a character that XML 1.0 does not permit", 1, 4],
    ["a character reference to a control character", `<a x="&#x1F;"/>`, "line 1: the character reference &#x1F; names a character that XML 1.0 does not permit", 1, 7],
    ["a character reference to U+0008", `<a>&#8;</a>`, "line 1: the character reference &#8; names a character that XML 1.0 does not permit", 1, 4],
    ["a character reference to U+000B", `<a>&#11;</a>`, "line 1: the character reference &#11; names a character that XML 1.0 does not permit", 1, 4],
    ["a character reference to U+000E", `<a>&#14;</a>`, "line 1: the character reference &#14; names a character that XML 1.0 does not permit", 1, 4],
    ["a character reference to a surrogate", `<a>&#xD800;</a>`, "line 1: the character reference &#xD800; names a character that XML 1.0 does not permit", 1, 4],
    ["a character reference to the last surrogate", `<a>&#xDFFF;</a>`, "line 1: the character reference &#xDFFF; names a character that XML 1.0 does not permit", 1, 4],
    ["a character reference to U+FFFE", `<a>&#xFFFE;</a>`, "line 1: the character reference &#xFFFE; names a character that XML 1.0 does not permit", 1, 4],
    ["a character reference to U+FFFF", `<a>&#65535;</a>`, "line 1: the character reference &#65535; names a character that XML 1.0 does not permit", 1, 4],
    ["a character reference over U+10FFFF", `<a>&#x110000;</a>`, "line 1: the character reference &#x110000; names a character that XML 1.0 does not permit", 1, 4],
    ["a large character reference", `<a>&#9999999999999;</a>`, "line 1: the character reference &#9999999999999; names a character that XML 1.0 does not permit", 1, 4],
    ["a character reference with no digit", `<a>&#;</a>`, "line 1: the character reference is not a number", 1, 4],
    ["a hexadecimal reference with no digit", `<a>&#x;</a>`, "line 1: the character reference is not a number", 1, 4],
    ["a decimal reference with a letter", `<a>&#1F;</a>`, "line 1: the character reference is not a number", 1, 4],
    ["a hexadecimal reference with a bad letter", `<a>&#x1G;</a>`, "line 1: the character reference is not a number", 1, 4],
    ["a reference with an upper case X", `<a>&#X41;</a>`, "line 1: the character reference is not a number", 1, 4],
    ["a reference with a sign", `<a>&#-1;</a>`, "line 1: the character reference is not a number", 1, 4],
    ["a control character in text", `<a>\u0000</a>`, "line 1: the character U+0000 is not permitted in XML 1.0", 1, 4],
    ["a control character in a value", `<a x="\u0001"/>`, "line 1: the character U+0001 is not permitted in XML 1.0", 1, 7],
    ["U+0008 in text", `<a>\b</a>`, "line 1: the character U+0008 is not permitted in XML 1.0", 1, 4],
    ["a vertical tab", `<a>\u000b</a>`, "line 1: the character U+000B is not permitted in XML 1.0", 1, 4],
    ["a form feed", `<a>\u000c</a>`, "line 1: the character U+000C is not permitted in XML 1.0", 1, 4],
    ["U+000E in text", `<a>\u000e</a>`, "line 1: the character U+000E is not permitted in XML 1.0", 1, 4],
    ["U+001F in a comment", `<a><!--\u001f--></a>`, "line 1: the character U+001F is not permitted in XML 1.0", 1, 8],
    ["U+FFFE", `<a>\ufffe</a>`, "line 1: the character U+FFFE is not permitted in XML 1.0", 1, 4],
    ["U+FFFF in a CDATA section", `<a><![CDATA[\uffff]]></a>`, "line 1: the character U+FFFF is not permitted in XML 1.0", 1, 13],
    ["a high surrogate with no partner", `<a>\ud800x</a>`, "line 1: the character U+D800 is not permitted in XML 1.0", 1, 4],
    ["a high surrogate before a high surrogate", `<a>\ud83d\ud83d\ude00</a>`, "line 1: the character U+D83D is not permitted in XML 1.0", 1, 4],
    ["a low surrogate with no partner", `<a>x\udc00</a>`, "line 1: the character U+DC00 is not permitted in XML 1.0", 1, 5],
    ["a low surrogate before a low surrogate", `<a>\udc00\udc00</a>`, "line 1: the character U+DC00 is not permitted in XML 1.0", 1, 4],
    ["the last low surrogate with no partner", `<a>\udfff</a>`, "line 1: the character U+DFFF is not permitted in XML 1.0", 1, 4],
    ["an end tag of another name", `<a>\n<b>\n</c></a>`, "line 3: the end tag c does not agree with the start tag b of line 2", 3, 1],
    ["an end tag with another prefix of the same namespace", `<p:a xmlns:p="urn:x" xmlns:q="urn:x"></q:a>`, "line 1: the end tag q:a does not agree with the start tag p:a of line 1", 1, 38],
    ["an end tag in another case", `<a></A>`, "line 1: the end tag A does not agree with the start tag a of line 1", 1, 4],
    ["crossed tags", `<a><b><c></b></c></a>`, "line 1: the end tag b does not agree with the start tag c of line 1", 1, 10],
    ["an element that does not close", `<a>\n <b>\n</a>`, "line 3: the end tag a does not agree with the start tag b of line 2", 3, 1],
    ["a root that does not close", `<a><b/>`, "line 1: the element a does not close", 1, 1],
    ["a child that does not close at the end", `<a>\n  <b>text`, "line 2: the element b does not close", 2, 3],
    ["an end tag with no start tag", `<a/></a>`, "line 1: the end tag a has no start tag", 1, 5],
    ["an end tag at the start", `</a>`, "line 1: the end tag a has no start tag", 1, 1],
    ["an end tag with an attribute", `<a></a x="1">`, "line 1: the end tag a does not close", 1, 4],
    ["an end tag with no end", `<a></a`, "line 1: the end tag a does not close", 1, 4],
    ["an end tag with no name", `<a></>`, "line 1: a name must come here", 1, 6],
    ["an end tag with a blank before the name", `<a></ a>`, "line 1: a name must come here", 1, 6],
    ["a duplicate attribute", `<a x="1"\n   x="2"/>`, "line 2: the attribute x is on the element two times", 2, 4],
    ["a duplicate attribute after another", `<a x="1" y="2" x="3"/>`, "line 1: the attribute x is on the element two times", 1, 16],
    ["a duplicate namespace declaration", `<a xmlns:p="urn:1" xmlns:p="urn:2"/>`, "line 1: the attribute xmlns:p is on the element two times", 1, 20],
    ["a duplicate default declaration", `<a xmlns="urn:1" xmlns="urn:1"/>`, "line 1: the attribute xmlns is on the element two times", 1, 18],
    ["a duplicate attribute through two prefixes", `<a xmlns:p="urn:x" xmlns:q="urn:x" p:x="1" q:x="2"/>`, "line 1: the attribute q:x is on the element two times, with the same namespace and local name", 1, 44],
    ["an attribute with no value", `<a x/>`, "line 1: the attribute x has no value", 1, 4],
    ["an attribute with no value before another", `<a x y="1"/>`, "line 1: the attribute x has no value", 1, 4],
    ["a value with no quotes", `<a x=1/>`, "line 1: the value of the attribute x has no quotes", 1, 6],
    ["a value with no end quote", `<a x="1/>\n<b/>`, "line 1: the value of the attribute x does not close", 1, 6],
    ["a value that ends with the other quote", `<a x="1'/>`, "line 1: the value of the attribute x does not close", 1, 6],
    ["a < in a value", `<a x="a<b"/>`, "line 1: the character < is not permitted in an attribute value; write &lt;", 1, 8],
    ["no blank between two attributes", `<a x="1"y="2"/>`, "line 1: white space must come before an attribute", 1, 9],
    ["a slash with no >", `<a / >`, "line 1: the tag a does not close", 1, 1],
    ["a tag with no end", `<a x="1"`, "line 1: the tag a does not close", 1, 1],
    ["a tag with no end after a blank", `<a `, "line 1: the tag a does not close", 1, 1],
    ["a tag that ends at the name", `<a`, "line 1: the tag a does not close", 1, 1],
    ["a name that starts with a digit", `<1a/>`, "line 1: a name must come here", 1, 2],
    ["a name that starts with a hyphen", `<-a/>`, "line 1: a name must come here", 1, 2],
    ["a name that starts with a dot", `<.a/>`, "line 1: a name must come here", 1, 2],
    ["a < with a blank", `<a>< b/></a>`, "line 1: a name must come here", 1, 5],
    ["a < at the end", `<a><`, "line 1: a name must come here", 1, undefined],
    ["a second < in a tag", `<a <b/>`, "line 1: a name must come here", 1, 4],
    ["an attribute name that starts with a digit", `<a 1x="1"/>`, "line 1: a name must come here", 1, 4],
    ["an attribute name with a bad character", `<a x$y="1"/>`, "line 1: the attribute x has no value", 1, 4],
    ["a name with two colons", `<a:b:c xmlns:a="urn:a"/>`, "line 1: a name holds more than one colon", 1, 2],
    ["a name that starts with a colon", `<:a/>`, "line 1: a name must come here", 1, 2],
    ["a name that ends with a colon", `<a:/>`, "line 1: a colon must be between a prefix and a local name", 1, 2],
    ["a local name that starts with a digit", `<a:1 xmlns:a="urn:a"/>`, "line 1: a colon must be between a prefix and a local name", 1, 2],
    ["a local name that starts with a hyphen", `<a xmlns:p="urn:a" p:-x="1"/>`, "line 1: a colon must be between a prefix and a local name", 1, 20],
    ["a prefix with no declaration", `<a>\n<p:b/></a>`, "line 2: the prefix p has no declaration", 2, 1],
    ["an attribute prefix with no declaration", `<a p:x="1"/>`, "line 1: the prefix p has no declaration", 1, 4],
    ["a prefix that a sibling declared", `<a><b xmlns:p="urn:p"></b><p:c/></a>`, "line 1: the prefix p has no declaration", 1, 27],
    ["a prefix that a child declared", `<a><b xmlns:p="urn:p"><c/></b><d p:x="1"/></a>`, "line 1: the prefix p has no declaration", 1, 34],
    ["an element with the prefix xmlns", `<xmlns:a/>`, "line 1: the prefix xmlns is not permitted on an element", 1, 1],
    ["a declaration of the prefix xmlns", `<a xmlns:xmlns="urn:x"/>`, "line 1: the namespace declaration xmlns:xmlns is not permitted", 1, 4],
    ["a declaration of the prefix xml with another URI", `<a xmlns:xml="urn:x"/>`, "line 1: the namespace declaration xmlns:xml is not permitted", 1, 4],
    ["an empty URI for a prefix", `<a xmlns:p=""/>`, "line 1: the namespace declaration xmlns:p is not permitted", 1, 4],
    ["text before the root", `x<a/>`, "line 1: text is outside the root element", 1, 1],
    ["text after the root", `<a/>\n x`, "line 2: text is outside the root element", 2, 2],
    ["a reference after the root", `<a/>&amp;`, "line 1: text is outside the root element", 1, 5],
    ["a second root element", `<a/>\n<b/>`, "line 2: a second root element is not permitted", 2, 1],
    ["a second root element after a closed root", `<a></a><a></a>`, "line 1: a second root element is not permitted", 1, 8],
    ["]]> in text", `<a>x]]>y</a>`, "line 1: the text holds ]]> outside a CDATA section", 1, 5],
    ["]]> at the start of text", `<a>]]></a>`, "line 1: the text holds ]]> outside a CDATA section", 1, 4],
    ["a comment with --", `<a><!-- a -- b --></a>`, "line 1: a comment holds -- before its end", 1, 11],
    ["a comment that ends with --->", `<a><!-- a ---></a>`, "line 1: a comment holds -- before its end", 1, 11],
    ["a comment that does not close", `<a>\n<!-- x </a>`, "line 2: the comment does not close", 2, 1],
    ["a comment of three hyphens", `<!---><a/>`, "line 1: the comment does not close", 1, 1],
    ["a CDATA section that does not close", `<a><![CDATA[x]]</a>`, "line 1: the CDATA section does not close", 1, 4],
  ];
  for (const [name, source, message, line, column] of cases) {
    test(name, () => {
      expect(caught(source)).toEqual({ code: "E_INPUT", message, line, column });
    });
  }

  test("a source with no element has a line and no column", () => {
    expect(caught("")).toEqual({ code: "E_INPUT", message: "line 1: the source holds no element", line: 1, column: undefined });
    expect(caught("\n\n<!-- x -->\n")).toEqual({ code: "E_INPUT", message: "line 4: the source holds no element", line: 4, column: undefined });
    expect(caught(`<?xml version="1.0"?>`).message).toBe("line 1: the source holds no element");
  });

  test("]] with no > and > with no ]] are text", () => {
    expect(root("<a>]] > ]>> x]]y ></a>").text).toBe("]] > ]>> x]]y >");
    expect(root(`<a x="]]>"/>`).attributes[0]!.value).toBe("]]>");
    expect(root("<a>]<b/>]></a>").text).toBe("]]>");
  });

  test("a > and a quote in text are text", () => {
    expect(root(`<a>a > b "c" 'd'</a>`).text).toBe(`a > b "c" 'd'`);
  });

  test("a rejection message never holds a long name of the source", () => {
    const name = "a".repeat(MAX_XML_NAME);
    expect(caught(`<${name}></b>`).message!.length).toBeLessThan(160);
    expect(caught(`<a ${name}='1' ${name}='2'/>`).message!.length).toBeLessThan(160);
    expect(caught(`<${"a".repeat(100)}:a/>`).message).toBe(`line 1: the prefix ${"a".repeat(40)}... has no declaration`);
  });
});

describe("the limits of the XML reader reject with E_LIMIT before the reader copies text", () => {
  test("the limits have the values of the design", () => {
    expect([MAX_XML_ELEMENTS, MAX_XML_ATTRIBUTES, MAX_XML_NAME, MAX_XML_VALUE, MAX_XML_TEXT]).toEqual([20000, 64, 256, 4096, 65536]);
  });

  const nest = (n: number): string => "<a>".repeat(n) + "</a>".repeat(n);

  test(`${MAX_NESTING} open elements pass, and one more rejects`, () => {
    let r = root(nest(MAX_NESTING));
    let depth = 1;
    while (r.children.length > 0) {
      r = r.children[0]!;
      depth += 1;
    }
    expect(depth).toBe(MAX_NESTING);
    expect(caught(nest(MAX_NESTING + 1))).toEqual({
      code: "E_LIMIT",
      message: `the XML source nests deeper than ${MAX_NESTING} levels`,
      line: 1,
      column: MAX_NESTING * 3 + 1,
    });
  });

  test("an empty-element tag at the deepest level counts as a level", () => {
    expect(root("<a>".repeat(MAX_NESTING - 1) + "<b/>" + "</a>".repeat(MAX_NESTING - 1)).name).toBe("a");
    expect(caught("<a>".repeat(MAX_NESTING) + "<b/>" + "</a>".repeat(MAX_NESTING)).code).toBe("E_LIMIT");
  });

  test("a very deep source rejects and does not fill the call stack", () => {
    expect(caught("<a>".repeat(200000)).message).toBe(`the XML source nests deeper than ${MAX_NESTING} levels`);
  });

  test(`${MAX_XML_ELEMENTS} elements pass, and one more rejects`, () => {
    expect(root("<a>" + "<b/>".repeat(MAX_XML_ELEMENTS - 1) + "</a>").children.length).toBe(MAX_XML_ELEMENTS - 1);
    expect(caught("<a>\n" + "<b/>".repeat(MAX_XML_ELEMENTS - 1) + "\n<c/></a>")).toEqual({
      code: "E_LIMIT",
      message: `line 3: the XML source holds more than ${MAX_XML_ELEMENTS} elements`,
      line: 3,
      column: 1,
    });
  });

  test(`${MAX_XML_ATTRIBUTES} attributes pass, and one more rejects`, () => {
    const attributes = (n: number): string => Array.from({ length: n }, (_, i) => `a${i}="1"`).join(" ");
    expect(root(`<a ${attributes(MAX_XML_ATTRIBUTES)}/>`).attributes.length).toBe(MAX_XML_ATTRIBUTES);
    const over = caught(`<a ${attributes(MAX_XML_ATTRIBUTES)}\n  last="1"/>`);
    expect(over).toEqual({ code: "E_LIMIT", message: `line 2: the element a holds more than ${MAX_XML_ATTRIBUTES} attributes`, line: 2, column: 3 });
  });

  test("a namespace declaration counts as an attribute", () => {
    const declarations = (n: number): string => Array.from({ length: n }, (_, i) => `xmlns:p${i}="urn:${i}"`).join(" ");
    expect(root(`<a ${declarations(MAX_XML_ATTRIBUTES)}/>`).attributes.length).toBe(0);
    expect(caught(`<a ${declarations(MAX_XML_ATTRIBUTES)} x="1"/>`).code).toBe("E_LIMIT");
    expect(caught(`<a ${declarations(MAX_XML_ATTRIBUTES + 1)}/>`).code).toBe("E_LIMIT");
  });

  test(`a name of ${MAX_XML_NAME} characters passes, and one more rejects`, () => {
    const name = "n".repeat(MAX_XML_NAME);
    expect(root(`<${name} ${name}="1"></${name}>`).attributes[0]!.name).toBe(name);
    expect(caught(`<${name}x/>`)).toEqual({ code: "E_LIMIT", message: `line 1: a name holds more than ${MAX_XML_NAME} characters`, line: 1, column: 2 });
    expect(caught(`<a ${name}x="1"/>`).column).toBe(4);
    expect(caught(`<a></${name}x>`).code).toBe("E_LIMIT");
    const prefixed = `${"p".repeat(MAX_XML_NAME - 2)}:a`;
    expect(caught(`<${prefixed}/>`).code).toBe("E_INPUT");
    expect(caught(`<${prefixed}b/>`).code).toBe("E_LIMIT");
  });

  test(`an attribute value of ${MAX_XML_VALUE} characters passes, and one more rejects`, () => {
    expect(root(`<a x="${"v".repeat(MAX_XML_VALUE)}"/>`).attributes[0]!.value.length).toBe(MAX_XML_VALUE);
    expect(caught(`<a x="${"v".repeat(MAX_XML_VALUE + 1)}"/>`)).toEqual({
      code: "E_LIMIT",
      message: `line 1: the value of the attribute x holds more than ${MAX_XML_VALUE} characters`,
      line: 1,
      column: 6,
    });
  });

  test("the value limit counts the characters as written, and applies before the duplicate check and the decode", () => {
    expect(caught(`<a x="${"&amp;".repeat(Math.ceil((MAX_XML_VALUE + 1) / 5))}"/>`).code).toBe("E_LIMIT");
    expect(root(`<a x="${"&amp;".repeat(Math.floor(MAX_XML_VALUE / 5))}"/>`).attributes[0]!.value.length).toBe(Math.floor(MAX_XML_VALUE / 5));
    expect(caught(`<a x="1" x="${"v".repeat(MAX_XML_VALUE + 1)}"/>`).code).toBe("E_LIMIT");
    expect(caught(`<a x="${"&bad;".repeat(MAX_XML_VALUE)}"/>`).code).toBe("E_LIMIT");
  });

  test(`a text of ${MAX_XML_TEXT} characters passes, and one more rejects`, () => {
    expect(root(`<a>${"t".repeat(MAX_XML_TEXT)}</a>`).text.length).toBe(MAX_XML_TEXT);
    expect(caught(`<a>${"t".repeat(MAX_XML_TEXT + 1)}</a>`)).toEqual({
      code: "E_LIMIT",
      message: `line 1: the text of the element a holds more than ${MAX_XML_TEXT} characters`,
      line: 1,
      column: 4,
    });
  });

  test("the text limit adds the runs and the CDATA sections of one element, and not the text of a child", () => {
    const half = "t".repeat(MAX_XML_TEXT / 2);
    expect(root(`<a>${half}<b>${half}${half}</b>${half}</a>`).text.length).toBe(MAX_XML_TEXT);
    expect(caught(`<a>${half}<b/>${half}<b/>t</a>`).code).toBe("E_LIMIT");
    expect(root(`<a>${half}<![CDATA[${half}]]></a>`).text.length).toBe(MAX_XML_TEXT);
    const over = caught(`<a>${half}<![CDATA[${half}t]]></a>`);
    expect([over.code, over.column]).toEqual(["E_LIMIT", 4 + MAX_XML_TEXT / 2 + 9]);
    expect(caught(`<a><b>${half}</b>${half}${half}t</a>`).code).toBe("E_LIMIT");
  });

  test("the text limit applies before the decode of a reference", () => {
    expect(caught(`<a>${"&bad;".repeat(MAX_XML_TEXT)}</a>`).code).toBe("E_LIMIT");
  });

  test("a reference of 16 characters passes, and a longer reference rejects", () => {
    expect(root("<a>&#x000000000041;</a>").text).toBe("A");
    expect(caught("<a>&#x0000000000041;</a>").message).toBe("line 1: the character & starts no reference; write &amp;");
  });
});

describe("xmlPosition", () => {
  test("gives the one-based line and column of an offset", () => {
    const source = "ab\ncd\r\n\nef";
    expect(xmlPosition(source, 0)).toEqual({ line: 1, column: 1 });
    expect(xmlPosition(source, 2)).toEqual({ line: 1, column: 3 });
    expect(xmlPosition(source, 3)).toEqual({ line: 2, column: 1 });
    expect(xmlPosition(source, 6)).toEqual({ line: 2, column: 4 });
    expect(xmlPosition(source, 7)).toEqual({ line: 3, column: 1 });
    expect(xmlPosition(source, 8)).toEqual({ line: 4, column: 1 });
    expect(xmlPosition(source, 9)).toEqual({ line: 4, column: 2 });
  });

  test("an offset at the end of the source has no column", () => {
    expect(xmlPosition("ab\nc", 4)).toEqual({ line: 2 });
    expect(xmlPosition("", 0)).toEqual({ line: 1 });
    expect(xmlPosition("a\n", 2)).toEqual({ line: 2 });
  });

  test("the column counts UTF-16 code units, and a tab counts as one", () => {
    expect(xmlPosition("\t\u{1F600}x", 3)).toEqual({ line: 1, column: 4 });
  });
});

describe("xmlLines", () => {
  test("gives the line of each offset of an ascending list in one pass", () => {
    const source = "ab\ncd\n\nef";
    expect(xmlLines(source, [0, 2, 3, 3, 5, 6, 7, 9])).toEqual([1, 1, 2, 2, 2, 3, 4, 4]);
    expect(xmlLines(source, [])).toEqual([]);
    expect(xmlLines("abc", [0, 2, 3])).toEqual([1, 1, 1]);
    expect(xmlLines("\n\n", [0, 1, 2])).toEqual([1, 2, 3]);
  });
});
