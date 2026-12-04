import { describe, expect, test } from "bun:test";
import { ANIMATED_ATTRIBUTES, sanitizeSvg, SVG_ATTRIBUTES } from "../../src/svg/safe.ts";
import { invariantFaults } from "../support/svg-invariant.ts";

/**
 * The design lets an animation change a drawing attribute. These rows hold the attributes that an animation may change
 * (geometry and presentation), the attributes that it never changes, and the URL rule for the values of an animation.
 * Every attribute of the static allow-list sits in exactly one of the two tables, so a new attribute forces a decision.
 */
const doc = (raw: string): string => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10">${raw}</svg>`;
const animate = (name: string, extra = 'from="1" to="5"'): string => `<animate attributeName="${name}" ${extra} dur="1s"/>`;

/** A from value and a to value for the animated attributes whose values are not plain numbers. */
const SAMPLES: Record<string, [string, string]> = {
  d: ["M0 0L1 1", "M0 0L2 2"],
  points: ["0,0 1,1", "0,0 2,2"],
  viewBox: ["0 0 1 1", "0 0 2 2"],
  preserveAspectRatio: ["xMidYMid meet", "xMinYMin slice"],
  transform: ["translate(0 0)", "translate(1 1)"],
  gradientTransform: ["rotate(0)", "rotate(90)"],
  patternTransform: ["rotate(0)", "rotate(90)"],
  "transform-origin": ["0 0", "5 5"],
  orient: ["auto", "90"],
  fill: ["red", "blue"],
  stroke: ["red", "blue"],
  "fill-rule": ["nonzero", "evenodd"],
  "stroke-dasharray": ["1 2", "2 1"],
  "stroke-linecap": ["butt", "round"],
  "stroke-linejoin": ["miter", "round"],
  visibility: ["hidden", "visible"],
  display: ["none", "inline"],
  color: ["red", "blue"],
  overflow: ["hidden", "visible"],
  "pointer-events": ["none", "all"],
  "vector-effect": ["none", "non-scaling-stroke"],
  "shape-rendering": ["auto", "crispEdges"],
  "text-rendering": ["auto", "optimizeSpeed"],
  "image-rendering": ["auto", "optimizeSpeed"],
  "color-interpolation-filters": ["sRGB", "linearRGB"],
  "clip-path": ["none", "url(#c)"],
  "clip-rule": ["nonzero", "evenodd"],
  mask: ["none", "url(#m)"],
  filter: ["none", "url(#f)"],
  "marker-start": ["none", "url(#k)"],
  "marker-mid": ["none", "url(#k)"],
  "marker-end": ["none", "url(#k)"],
  "stop-color": ["red", "blue"],
  "flood-color": ["red", "blue"],
  "font-family": ["serif", "monospace"],
  "font-style": ["normal", "italic"],
  "font-variant": ["normal", "small-caps"],
  "font-stretch": ["normal", "condensed"],
  "font-weight": ["normal", "bold"],
  "text-anchor": ["start", "end"],
  "text-decoration": ["none", "underline"],
  "dominant-baseline": ["auto", "middle"],
  "alignment-baseline": ["auto", "middle"],
  "baseline-shift": ["baseline", "super"],
  rotate: ["0", "90"],
  dx: ["0", "2"],
  dy: ["0", "2"],
};

/** The attributes that an animation may change: geometry, then presentation. */
const GEOMETRY = [
  "d", "points", "x", "y", "x1", "y1", "x2", "y2", "cx", "cy", "r", "rx", "ry", "fx", "fy", "width", "height", "viewBox",
  "preserveAspectRatio", "transform", "gradientTransform", "patternTransform", "transform-origin", "dx", "dy", "rotate",
  "textLength", "startOffset", "refX", "refY", "markerWidth", "markerHeight", "orient", "offset", "stdDeviation", "k1",
  "k2", "k3", "k4", "radius",
];
const PRESENTATION = [
  "opacity", "fill", "fill-opacity", "fill-rule", "stroke", "stroke-width", "stroke-opacity", "stroke-dasharray",
  "stroke-dashoffset", "stroke-linecap", "stroke-linejoin", "stroke-miterlimit", "visibility", "display", "color",
  "overflow", "pointer-events", "vector-effect", "shape-rendering", "text-rendering", "image-rendering",
  "color-interpolation-filters", "clip-path", "clip-rule", "mask", "filter", "marker-start", "marker-mid", "marker-end",
  "stop-color", "stop-opacity", "flood-color", "flood-opacity", "font-family", "font-size", "font-weight", "font-style",
  "font-variant", "font-stretch", "text-anchor", "text-decoration", "dominant-baseline", "alignment-baseline",
  "baseline-shift", "letter-spacing", "word-spacing",
];
const ANIMATED = [...GEOMETRY, ...PRESENTATION];

/** The attributes of the static allow-list that an animation never changes, and the reason. */
const NOT_ANIMATED: Record<string, string[]> = {
  "identity, style and reference": [
    "id", "class", "style", "href", "xlink:href", "xlink:title", "target", "role", "tabindex", "focusable", "xmlns",
    "xmlns:xlink", "version", "xml:space", "xml:lang", "lang",
  ],
  "animation control": [
    "attributeName", "attributeType", "begin", "dur", "end", "min", "max", "restart", "repeatCount", "repeatDur",
    "calcMode", "keyTimes", "keySplines", "keyPoints", "from", "to", "by", "additive", "accumulate", "path", "values",
  ],
  "unit, name and mode": [
    "clipPathUnits", "maskUnits", "maskContentUnits", "markerUnits", "gradientUnits", "spreadMethod", "patternUnits",
    "patternContentUnits", "filterUnits", "primitiveUnits", "in", "in2", "result", "mode", "operator", "type",
    "lengthAdjust",
  ],
};
const NOT_ANIMATED_ALL = Object.values(NOT_ANIMATED).flat();

const pair = (name: string): [string, string] => SAMPLES[name] ?? ["1", "5"];

describe("the animation of a drawing attribute", () => {
  test("a circle radius animation keeps its animate element", () => {
    const svg = doc('<circle r="5"><animate attributeName="r" from="1" to="5" dur="1s"/></circle>');
    const out = sanitizeSvg(svg);
    expect(out.svg).toBe(svg);
    expect(out.warnings).toEqual([]);
  });

  for (const name of ANIMATED) {
    test(`keeps the animation of ${name} with its bytes`, () => {
      const [from, to] = pair(name);
      const svg = doc(`<g>${animate(name, `from="${from}" to="${to}"`)}</g>`);
      const out = sanitizeSvg(svg);
      expect(out.svg).toBe(svg);
      expect(out.warnings).toEqual([]);
      expect(invariantFaults(out.svg)).toEqual([]);
    });
  }

  test("keeps a values list, a by value and the three animation elements", () => {
    const svg = doc(
      '<g><animate attributeName="cx" values="0;5;0" keyTimes="0;0.5;1" dur="2s" repeatCount="indefinite"/>' +
        '<animate attributeName="r" by="2" additive="sum" dur="1s"/>' +
        '<animateTransform attributeName="transform" type="rotate" from="0" to="90" dur="1s"/>' +
        '<animateMotion dur="2s" path="M0 0L1 1"/></g>',
    );
    const out = sanitizeSvg(svg);
    expect(out.svg).toBe(svg);
    expect(out.warnings).toEqual([]);
  });

  for (const [reason, names] of Object.entries(NOT_ANIMATED)) {
    for (const name of names) {
      test(`removes the animation of ${name} (${reason})`, () => {
        const out = sanitizeSvg(doc(`<g>${animate(name, 'from="1" to="5"')}</g>`));
        expect(out.svg).toBe(doc("<g></g>"));
        expect(out.warnings).toEqual(["an element animate that referenced a resource was removed"]);
      });
    }
  }

  const unknown: [string, string][] = [
    ["an unknown name", "foo"],
    ["an upper-case name", "R"],
    ["a name with a leading space", " r"],
    ["a name with a trailing space", "r "],
    ["an empty name", ""],
    ["two names", "r x"],
    ["an event handler", "onbegin"],
    ["an event handler in upper case", "ONEND"],
    ["a data attribute", "data-x"],
    ["an aria attribute", "aria-label"],
    ["a name with a namespace", "xlink:show"],
    ["xlink:href in upper case", "XLINK:HREF"],
    ["a name that a character reference spells", "&#104;ref"],
  ];
  for (const [label, name] of unknown) {
    test(`removes the animation of ${label}`, () => {
      const out = sanitizeSvg(doc(`<g>${animate(name, 'to="x"')}</g>`));
      expect(out.svg).toBe(doc("<g></g>"));
      expect(out.warnings.length).toBe(1);
    });
  }

  test("the mpath element stays removed", () => {
    const out = sanitizeSvg(doc('<g><path id="p" d="M0 0L1 1"/><animateMotion dur="2s"><mpath href="#p"/></animateMotion></g>'));
    expect(out.svg).toBe(doc('<g><path id="p" d="M0 0L1 1"/><animateMotion dur="2s"></animateMotion></g>'));
    expect(out.warnings).toEqual(["an element mpath was removed"]);
  });

  test("the set element stays removed, whatever it targets", () => {
    const out = sanitizeSvg(doc('<g><set attributeName="r" to="5"/></g>'));
    expect(out.svg).toBe(doc("<g></g>"));
    expect(out.warnings).toEqual(["an element set was removed"]);
  });
});

describe("the URL rule of an animation value", () => {
  const URLS: [string, string][] = [
    ["a remote url", "url(http://127.0.0.1:1/p#a)"],
    ["a protocol-relative url", "url( '//127.0.0.1/p#a' )"],
    ["a file url", "url(&quot;file:///etc/passwd#a&quot;)"],
    ["a CSS escape of url", "u\\72l(http://127.0.0.1:1/p#a)"],
    ["a character reference of the backslash", "u&#92;72l(http://127.0.0.1:1/p#a)"],
    ["a character reference of the bracket", "url&#40;http://127.0.0.1:1/p#a)"],
    ["an import", "@import 'http://127.0.0.1:1/a.css'"],
    ["image-set", "image-set(url(http://127.0.0.1:1/p) 1x)"],
  ];
  // Every animated attribute takes the rule, not only the ones that usually hold a url: a value is a value.
  for (const name of ANIMATED) {
    for (const key of ["from", "to", "by", "values"]) {
      test(`removes the ${key} attribute with a url from the animation of ${name}`, () => {
        for (const [label, value] of URLS) {
          const raw = `<g><animate attributeName="${name}" ${key}="${value}" dur="1s"/></g>`;
          const out = sanitizeSvg(doc(raw));
          expect(out.svg, label).not.toContain("127.0.0.1");
          expect(out.svg, label).not.toContain("passwd");
          expect(out.svg, label).not.toContain("@import");
          expect(out.svg, label).not.toContain("image-set");
          expect(out.warnings.length, label).toBeGreaterThan(0);
          expect(invariantFaults(out.svg), label).toEqual([]);
        }
      });
    }
  }

  for (const name of ["fill", "stroke", "filter", "clip-path", "mask", "marker-start", "marker-mid", "marker-end"]) {
    test(`keeps a fragment url in from, to and values of the animation of ${name}`, () => {
      const svg = doc(`<g><animate attributeName="${name}" from="url(#a)" to="url(#b)" values="url(#a);url(#b)" dur="1s"/></g>`);
      const out = sanitizeSvg(svg);
      expect(out.svg).toBe(svg);
      expect(out.warnings).toEqual([]);
    });
  }

  test("a remote url in one value removes that value and leaves the others", () => {
    const out = sanitizeSvg(doc('<g><animate attributeName="fill" from="red" to="url(http://127.0.0.1:1/p#a)" dur="1s"/></g>'));
    expect(out.svg).toBe(doc('<g><animate attributeName="fill" from="red" dur="1s"/></g>'));
    expect(out.warnings).toEqual(["an attribute to of animate was removed"]);
  });

  test("an animation that points to a resource by href goes with its element", () => {
    const out = sanitizeSvg(doc('<g><animate href="http://127.0.0.1:1/x#a" attributeName="r" to="5" dur="1s"/></g>'));
    expect(out.svg).toBe(doc("<g></g>"));
  });

  test("an animation that points to a fragment by href stays", () => {
    const svg = doc('<circle id="c" r="1"/><animate href="#c" attributeName="r" to="5" dur="1s"/>');
    expect(sanitizeSvg(svg).svg).toBe(svg);
  });
});

describe("the two attribute tables", () => {
  test("every animated attribute is on the static allow-list", () => {
    for (const name of ANIMATED_ATTRIBUTES) expect(SVG_ATTRIBUTES.has(name), name).toBe(true);
  });

  test("the animated table of the code is the animated table of the design", () => {
    expect([...ANIMATED_ATTRIBUTES].sort()).toEqual([...ANIMATED].sort());
  });

  test("every attribute of the static allow-list is classified: animated or not animated", () => {
    const classified = new Set([...ANIMATED, ...NOT_ANIMATED_ALL]);
    expect([...SVG_ATTRIBUTES].filter((name) => !classified.has(name))).toEqual([]);
    expect([...classified].filter((name) => !SVG_ATTRIBUTES.has(name))).toEqual([]);
    expect(ANIMATED.length + NOT_ANIMATED_ALL.length).toBe(classified.size);
    expect(classified.size).toBe(SVG_ATTRIBUTES.size);
  });

  test("no animated attribute can hold a reference, a style, an identity or an event", () => {
    for (const name of ANIMATED_ATTRIBUTES) {
      expect(/^(?:href|xlink:.*|style|class|id|on.*|src|target|role|xmlns.*|tabindex|focusable|xml:.*|lang|data-.*|aria-.*)$/i.test(name), name).toBe(false);
    }
  });
});
