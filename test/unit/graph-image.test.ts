import { describe, expect, test } from "bun:test";
import { stripImageAttributes } from "../../src/graph/image.ts";

describe("stripImageAttributes", () => {
  test("removes an image attribute of a node and reports its line and file", () => {
    const r = stripImageAttributes('digraph G { a [image="x.png"] }');
    expect(r.source).not.toContain("image");
    expect(r.source).toContain("a [");
    expect(r.removed).toEqual([{ key: "image", line: 1, file: "x.png" }]);
  });

  test("keeps the other attributes of the list", () => {
    const r = stripImageAttributes('digraph G { a [label="A", image="x.png", shape=box] }');
    expect(r.source).toContain('label="A"');
    expect(r.source).toContain("shape=box");
    expect(r.source).not.toContain("image");
    expect(r.removed).toEqual([{ key: "image", line: 1, file: "x.png" }]);
  });

  test("removes the last attribute of a list and keeps the rest", () => {
    const r = stripImageAttributes('digraph G { a [shape=box, image="x.png"] }');
    expect(r.source).toContain("shape=box");
    expect(r.source).not.toContain("image");
    expect(r.removed).toEqual([{ key: "image", line: 1, file: "x.png" }]);
  });

  test("removes a graph-level image statement with its semicolon", () => {
    const r = stripImageAttributes('digraph G { image="g.png"; a -> b }');
    expect(r.source).not.toContain("image");
    expect(r.source).toContain("a -> b");
    expect(r.source.replace(/\s+/g, " ")).toBe("digraph G { a -> b }");
    expect(r.removed).toEqual([{ key: "image", line: 1, file: "g.png" }]);
  });

  test("removes an image default of a node statement", () => {
    const r = stripImageAttributes('digraph G { node [image="n.png", shape=box]; a -> b }');
    expect(r.source).not.toContain("image");
    expect(r.source).toContain("shape=box");
    expect(r.removed).toEqual([{ key: "image", line: 1, file: "n.png" }]);
  });

  test("removes a stylesheet attribute, which also names an external file", () => {
    const r = stripImageAttributes('digraph G { stylesheet="x.css"; a -> b }');
    expect(r.source).not.toContain("x.css");
    expect(r.removed).toEqual([{ key: "stylesheet", line: 1, file: "x.css" }]);
  });

  test("removes an image key that the source writes as two joined strings", () => {
    const r = stripImageAttributes('digraph G { a ["ima" + "ge"="x.png"] }');
    expect(r.source).not.toContain("x.png");
    expect(r.removed).toEqual([{ key: "image", line: 1, file: "x.png" }]);
  });

  test("removes a quoted image key", () => {
    const r = stripImageAttributes('digraph G { a ["image"="q.png"] }');
    expect(r.source).not.toContain("image");
    expect(r.removed).toEqual([{ key: "image", line: 1, file: "q.png" }]);
  });

  test("removes an image value given as an HTML string", () => {
    const r = stripImageAttributes("digraph G { a [image=<pic.png>] }");
    expect(r.source).not.toContain("image");
    expect(r.removed).toEqual([{ key: "image", line: 1, file: "pic.png" }]);
  });

  test("keeps keys that only contain the word image", () => {
    const src = 'digraph G { a [Image="A", images="B", image_file="C", imagepos="D"] }';
    const r = stripImageAttributes(src);
    expect(r.source).toBe(src);
    expect(r.removed).toEqual([]);
  });

  test("does not touch the word image inside a quoted string, a comment or a preprocessor line", () => {
    const src = 'digraph G {\n  a [label="image=\\"x.png\\""];\n  // image="c.png"\n  /* image="b.png" */\n# image="p.png"\n}\n';
    const r = stripImageAttributes(src);
    expect(r.source).toBe(src);
    expect(r.removed).toEqual([]);
  });

  test("does not touch the word image inside an HTML label", () => {
    const src = "digraph G { a [label=<<TABLE><TR><TD>image=\"h.png\"</TD></TR></TABLE>>] }";
    const r = stripImageAttributes(src);
    expect(r.source).toBe(src);
    expect(r.removed).toEqual([]);
  });

  test("does not take image as a key when it is a value", () => {
    const src = "digraph G { a [label=image]; b [shape=box] }";
    expect(stripImageAttributes(src).source).toBe(src);
  });

  test("reports the line of each removed attribute and keeps every line", () => {
    const src = 'digraph G {\n  a [\n    label="A",\n    image="one.png"\n  ];\n  b [image="two.png"];\n}\n';
    const r = stripImageAttributes(src);
    expect(r.removed).toEqual([
      { key: "image", line: 4, file: "one.png" },
      { key: "image", line: 6, file: "two.png" },
    ]);
    expect(r.source).not.toContain("image");
    expect(r.source.split("\n").length).toBe(src.split("\n").length);
  });

  test("keeps a newline inside a removed range, so the line count does not change", () => {
    const src = 'digraph G {\n  a [image="x.png"\n    , label="A"];\n}\n';
    const r = stripImageAttributes(src);
    expect(r.source.split("\n").length).toBe(src.split("\n").length);
    expect(r.source.split("\n")[2]!.trim()).toBe('label="A"];');
  });

  test("returns the source unchanged when it has no image attribute", () => {
    const src = "digraph G { a -> b [label=\"x\"] }";
    const r = stripImageAttributes(src);
    expect(r.source).toBe(src);
    expect(r.removed).toEqual([]);
  });

  test("does not throw on an unterminated quoted string", () => {
    expect(() => stripImageAttributes('digraph G { a [image="x.png')).not.toThrow();
  });
  test("removes a comment between the value and the separator together with the attribute", () => {
    const r = stripImageAttributes('digraph G { image="x.png" /* c */ ; a }');
    expect(r.source.replace(/\s+/g, " ")).toBe("digraph G { a }");
    expect(r.removed).toEqual([{ key: "image", line: 1, file: "x.png" }]);
  });

  test("keeps a non-ASCII file name whole, because DOT identifiers take bytes from 0x80", () => {
    const r = stripImageAttributes("digraph G { a [image=café.png] }");
    expect(r.removed).toEqual([{ key: "image", line: 1, file: "café.png" }]);
    expect(r.source).not.toContain("café");
  });

  test("reads a # anywhere outside a string as a comment to the end of the line, as the lexer of Graphviz does", () => {
    // The quote after the # is in the comment, so the attributes on the next line are code.
    const r = stripImageAttributes('digraph { a [label="x" # "\n image="file.png", fontname="bad\'font"] }');
    expect(r.removed).toEqual([
      { key: "image", line: 2, file: "file.png" },
      { key: "fontname", line: 2, file: "bad'font" },
    ]);
    expect(stripImageAttributes('digraph G {\n  # image="p.png"\n}\n').removed).toEqual([]);
    expect(stripImageAttributes('digraph G { a [label="#", image="q.png"] }').removed).toEqual([{ key: "image", line: 1, file: "q.png" }]);
  });
});



describe("stripImageAttributes: font names", () => {
  test("removes a fontname with a quote or a markup character and reports it", () => {
    const r = stripImageAttributes('digraph G {\n  a [fontname="x\\"><script>"]\n}');
    expect(r.source).not.toContain("script");
    expect(r.removed).toEqual([{ key: "fontname", line: 2, file: 'x"><script>' }]);
  });

  test("removes a labelfontname with an ampersand, and an HTML-string font name with a quote", () => {
    const r = stripImageAttributes('digraph G { a -> b [labelfontname="a&b"]; c [fontname=<q&quot;>] }');
    expect(r.removed.map((x) => x.key)).toEqual(["labelfontname", "fontname"]);
  });

  test("keeps a font name of letters, digits, space, comma, period, underscore, plus and hyphen", () => {
    const src = 'digraph G { a [fontname="DejaVu Sans Mono-Bold, Times_New.Roman+2"]; b [fontname=Helvetica]; c [fontname="Ｍｉｎｃｈｏ"] }';
    expect(stripImageAttributes(src)).toEqual({ source: src, removed: [] });
  });

  test("removes a FACE of an HTML-like label that decodes to a quote or markup, and keeps a plain FACE", () => {
    const src = `digraph G { a [label=<<FONT FACE="q&quot;&gt;x">a</FONT><FONT face='Arial'>b</FONT><FONT FACE="&#60;s">c</FONT><FONT FACE="&#x22;">d</FONT><FONT FACE="&nbsp;">e</FONT>>] }`;
    const r = stripImageAttributes(src);
    expect(r.removed.map((x) => [x.key, x.file])).toEqual([["FACE", 'q">x'], ["FACE", "<s"], ["FACE", '"'], ["FACE", "&"]]);
    expect(r.source).toContain("face='Arial'");
    expect(r.source).not.toContain("q&quot;");
    expect(r.source.length).toBe(src.length);
  });

  test("blanks exactly the FACE attribute, and reads a lower-case face", () => {
    const r = stripImageAttributes('a [label=<<FONT face="&quot;">x</FONT>>]');
    expect(r.source).toBe("a [label=<<FONT " + " ".repeat('face="&quot;"'.length) + ">x</FONT>>]");
  });

  test("decodes an HTML-string font name before the check", () => {
    const src = "a [fontname=<Times&#32;New>]";
    expect(stripImageAttributes(src).removed).toEqual([]);
  });
});
