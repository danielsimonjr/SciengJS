// The step that makes an SVG document safe to stand in an HTML page beside other SVGs (issue 201).
import { describe, expect, test } from "bun:test";
import { inlineSvg } from "../../src/markdown/inline-svg.ts";

const P = "p-";

describe("inlineSvg", () => {
  test("the result starts at the root element: the declaration, the DOCTYPE and the first comments go", () => {
    const svg = '<?xml version="1.0"?>\n<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN"\n "http://x/svg11.dtd">\n<!-- made by x\n -->\n<svg width="1"><g/></svg>\n';
    expect(inlineSvg(svg, P)).toBe('<svg width="1"><g/></svg>');
  });

  test("each id gets the prefix, with either quote", () => {
    expect(inlineSvg(`<svg id="a"><g id='b c'/><g ID="d" data-id="e" id = "f"/></svg>`, P)).toBe(`<svg id="p-a"><g id='p-b c'/><g ID="d" data-id="e" id = "p-f"/></svg>`);
  });

  test("a fragment reference gets the prefix, and any other reference stays", () => {
    expect(inlineSvg('<svg><use href="#a"/><use xlink:href="#b"/><a href="http://x.example/#c"/><a href="d"/></svg>', P)).toBe(
      '<svg><use href="#p-a"/><use xlink:href="#p-b"/><a href="http://x.example/#c"/><a href="d"/></svg>',
    );
  });

  test("a url reference gets the prefix in each attribute, with and without quotes", () => {
    expect(inlineSvg(`<svg><g clip-path="url(#a)" fill="url( #b )" style="filter:url('#c');mask:url(&quot;#d&quot;)" marker-end='url("#e")'/></svg>`, P)).toBe(
      `<svg><g clip-path="url(#p-a)" fill="url( #p-b )" style="filter:url('#p-c');mask:url(&quot;#p-d&quot;)" marker-end='url("#p-e")'/></svg>`,
    );
  });

  test("a colour and a url that is no fragment stay", () => {
    const svg = '<svg><g fill="#ff0000" stroke="#abc" style="background:url(data:image/png;base64,AA)"/></svg>';
    expect(inlineSvg(svg, P)).toBe(svg);
  });

  test("the id lists of the aria attributes get the prefix on each id", () => {
    expect(inlineSvg('<svg aria-labelledby="t  d" aria-describedby="x" aria-label="y"/>', P)).toBe('<svg aria-labelledby="p-t  p-d" aria-describedby="p-x" aria-label="y"/>');
  });

  test("text that looks like an attribute or a reference stays", () => {
    const svg = '<svg><text>id="a" href="#b" url(#c)</text></svg>';
    expect(inlineSvg(svg, P)).toBe(svg);
  });

  test("a greater-than sign in an attribute value does not end the tag", () => {
    expect(inlineSvg(`<svg><g data-a="x>y" id="a"/><g data-b='">' id="b"/></svg>`, P)).toBe(`<svg><g data-a="x>y" id="p-a"/><g data-b='">' id="p-b"/></svg>`);
    expect(inlineSvg(`<svg><g data-c='>' id="c"/><g id="d"/></svg>`, P)).toBe(`<svg><g data-c='>' id="p-c"/><g id="p-d"/></svg>`);
  });

  test("a url reference in a style element gets the prefix, and a style element with no content changes nothing after it", () => {
    expect(inlineSvg("<svg><style>.a{fill:url(#g)}</style><text>url(#t)</text></svg>", P)).toBe("<svg><style>.a{fill:url(#p-g)}</style><text>url(#t)</text></svg>");
    expect(inlineSvg("<svg><style/><text>url(#t)</text></svg>", P)).toBe("<svg><style/><text>url(#t)</text></svg>");
    expect(inlineSvg('<svg><style type="a"/><text>url(#t)</text></svg>', P)).toBe('<svg><style type="a"/><text>url(#t)</text></svg>');
    expect(inlineSvg('<svg><style type="text/css">a{fill:url(#g)}</style></svg>', P)).toBe('<svg><style type="text/css">a{fill:url(#p-g)}</style></svg>');
    expect(inlineSvg("<svg><styles>url(#t)</styles></svg>", P)).toBe("<svg><styles>url(#t)</styles></svg>");
  });

  test("each comment goes, so that no comment can end early in an HTML parser", () => {
    expect(inlineSvg('<svg><!-- a --!><img src=x onerror=alert(1)> --><g id="a"/><!----></svg>', P)).toBe('<svg><g id="p-a"/></svg>');
    expect(inlineSvg("<svg><g/><!-- no end", P)).toBe("<svg><g/>");
  });

  test("a CDATA section becomes escaped text", () => {
    expect(inlineSvg("<svg><title><![CDATA[><img src=x onerror=alert(1)> & 'q']]></title></svg>", P)).toBe(
      "<svg><title>&gt;&lt;img src=x onerror=alert(1)&gt; &amp; &apos;q&apos;</title></svg>",
    );
    expect(inlineSvg("<svg><style><![CDATA[a{fill:url(#g)}]]></style></svg>", P)).toBe("<svg><style>a{fill:url(#p-g)}</style></svg>");
    expect(inlineSvg("<svg><text><![CDATA[a<", P)).toBe("<svg><text>a&lt;");
  });

  test("a processing instruction in the root goes", () => {
    expect(inlineSvg("<svg><?pi x?><g/><?pi", P)).toBe("<svg><g/>");
  });

  test("text before the root and after the last tag", () => {
    expect(inlineSvg("  \n<svg>a</svg>\n", P)).toBe("<svg>a</svg>");
    expect(inlineSvg("<svg>a</svg>tail", P)).toBe("<svg>a</svg>tail");
    expect(inlineSvg("no tag", P)).toBe("");
    expect(inlineSvg('<svg id="a"', P)).toBe('<svg id="p-a"');
  });

  test("the work is linear in the size", () => {
    const start = performance.now();
    const out = inlineSvg("<svg>" + '<g id="a" clip-path="url(#a)"/>'.repeat(200000) + "</svg>", P);
    expect(out.length).toBeGreaterThan(6000000);
    expect(performance.now() - start).toBeLessThan(5000);
  }, 30000);
});
