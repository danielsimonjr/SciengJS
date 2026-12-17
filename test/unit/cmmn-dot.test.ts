// The DOT writer of the CMMN stage: the shape of each kind, the labels, the markers, the arrows and the escape of each text.
import { describe, expect, test } from "bun:test";
import { arrowLabel, cmmnToDot, markerRow } from "../../src/cmmn/dot.ts";
import { CMMN_NAMESPACE, readCmmn, type CmmnItem } from "../../src/cmmn/model.ts";
import { renderCmmnSvg } from "../../src/cmmn/render.ts";

const plan = (body: string, attributes = ` name="Plan"`, before = ""): string =>
  `<definitions xmlns="${CMMN_NAMESPACE}"><case>${before}<casePlanModel${attributes}>${body}</casePlanModel></case></definitions>`;
/** The DOT text of a case. A mapper that throws gives the text of its error, so the assertion of the test fails. */
const dotOf = (body: string, attributes?: string, before?: string): string => {
  try {
    return cmmnToDot(readCmmn(plan(body, attributes, before)));
  } catch (error) {
    return `the mapper threw: ${String(error)}`;
  }
};
/** The DOT lines of a case, without the indent. */
const linesOf = (body: string, attributes?: string, before?: string): string[] => dotOf(body, attributes, before).split("\n").map((line) => line.trim());
const item = (values: Partial<CmmnItem>): CmmnItem => ({ key: 0, last: 0, kind: "task", id: "", definition: "", name: "", required: false, repetition: false, manualActivation: false, autoComplete: false, children: [], line: 1, ...values });

describe("the DOT writer of a case: the text", () => {
  test("a case with a stage, two tasks and one sentry gives this DOT text", () => {
    const body =
      `<planItem id="ps" definitionRef="s"><entryCriterion sentryRef="y"/></planItem><planItem id="pa" definitionRef="a"/>` +
      `<stage id="s" name="Work" autoComplete="true"><planItem id="pb" definitionRef="b"><itemControl><requiredRule/></itemControl></planItem></stage>` +
      `<humanTask id="a" name="Review"/><task id="b" name="Pay"/>` +
      `<sentry id="y"><planItemOnPart sourceRef="pa"><standardEvent>complete</standardEvent></planItemOnPart><ifPart><condition>ok</condition></ifPart></sentry>`;
    expect(dotOf(body)).toBe(
      [
        "digraph cmmn {",
        "  rankdir=TB;",
        "  compound=true;",
        "  labeljust=l;",
        "  node [shape=box, style=rounded, fontsize=11];",
        "  edge [fontsize=10, arrowsize=0.8, style=dashed];",
        "  subgraph cluster_0 {",
        "    fontsize=12;",
        '    label="Plan\\l";',
        "    subgraph cluster_1 {",
        "      fontsize=12;",
        '      label="Work\\l[]\\l";',
        '      a1 [shape=point, style=invis, width=0, label=""];',
        '      n2 [label="Pay\\n!"];',
        "    }",
        '    n3 [label="<<human>>\\nReview"];',
        "  }",
        '  n3 -> a1 [label="complete [ok]", lhead=cluster_1, arrowhead=odiamond];',
        "}",
        "",
      ].join("\n"),
    );
  });

  test("the case plan model with no name and no marker has an empty label, and auto complete gives the marker", () => {
    expect(linesOf(`<planItem definitionRef="t"/><task id="t"/>`, "")).toContain('label="";');
    expect(linesOf(`<planItem definitionRef="t"/><task id="t"/>`, ` autoComplete="true"`)).toContain('label="[]\\l";');
    expect(linesOf(`<planItem definitionRef="t"/><task id="t"/>`, ` name="P" autoComplete="1"`)).toContain('label="P\\l[]\\l";');
  });

  test("the label of each cluster is at the left, from one attribute of the graph", () => {
    const lines = linesOf(`<planItem definitionRef="s"/><stage id="s"><planItem definitionRef="s2"/></stage><stage id="s2"><planItem definitionRef="t"/></stage><task id="t"/>`);
    expect(lines.filter((line) => line === "labeljust=l;")).toHaveLength(1);
    expect(lines.filter((line) => line === "fontsize=12;")).toHaveLength(3);
    expect(lines.slice(2, 9)).toEqual(["compound=true;", "labeljust=l;", "node [shape=box, style=rounded, fontsize=11];", "edge [fontsize=10, arrowsize=0.8, style=dashed];", "subgraph cluster_0 {", "fontsize=12;", 'label="Plan\\l";']);
  });
});

describe("the DOT writer of a case: the shape of each kind", () => {
  const node = (kind: string, name = "N"): string => linesOf(`<planItem definitionRef="d" name="${name}"/><${kind} id="d"/>`)[9]!;

  test("a task is the default box, and each other kind of task has its row above the name", () => {
    expect(node("task")).toBe('n1 [label="N"];');
    expect(node("humanTask")).toBe('n1 [label="<<human>>\\nN"];');
    expect(node("processTask")).toBe('n1 [label="<<process>>\\nN"];');
    expect(node("caseTask")).toBe('n1 [label="<<case>>\\nN"];');
    expect(node("decisionTask")).toBe('n1 [label="<<decision>>\\nN"];');
    expect(node("humanTask", "")).toBe('n1 [label="<<human>>"];');
    expect(node("task", "")).toBe('n1 [label=""];');
  });

  test("a stage with no plan item is an octagon, a milestone is an oval and a case file item is a note", () => {
    expect(node("stage")).toBe('n1 [shape=octagon, style=solid, label="N"];');
    expect(node("milestone")).toBe('n1 [shape=oval, style=solid, label="N"];');
    expect(linesOf("", undefined, `<caseFileModel><caseFileItem name="File"/></caseFileModel>`)[9]).toBe('n1 [shape=note, style=solid, label="File"];');
  });

  test("a listener is a double circle with its letter, and its name is next to it", () => {
    expect(node("eventListener")).toBe('n1 [shape=doublecircle, style=solid, fixedsize=true, width=0.4, label="", xlabel="N"];');
    expect(node("timerEventListener")).toBe('n1 [shape=doublecircle, style=solid, fixedsize=true, width=0.4, label="T", xlabel="N"];');
    expect(node("userEventListener")).toBe('n1 [shape=doublecircle, style=solid, fixedsize=true, width=0.4, label="U", xlabel="N"];');
    expect(node("userEventListener", "")).toBe('n1 [shape=doublecircle, style=solid, fixedsize=true, width=0.4, label="U"];');
  });

  test("a stage with a plan item is a cluster and no node", () => {
    const lines = linesOf(`<planItem definitionRef="s" name="S"/><stage id="s"><planItem definitionRef="t"/></stage><task id="t"/>`);
    expect(lines.slice(9, 14)).toEqual(["subgraph cluster_1 {", "fontsize=12;", 'label="S\\l";', 'n2 [label=""];', "}"]);
    expect(lines.some((line) => line.startsWith("n1 "))).toBe(false);
  });
});

describe("the DOT writer of a case: the markers and the labels", () => {
  test("the marker row holds each marker in a fixed order", () => {
    expect(markerRow(item({}))).toBe("");
    expect(markerRow(item({ required: true }))).toBe("!");
    expect(markerRow(item({ repetition: true }))).toBe("#");
    expect(markerRow(item({ manualActivation: true }))).toBe("|>");
    expect(markerRow(item({ autoComplete: true }))).toBe("[]");
    expect(markerRow(item({ required: true, repetition: true, manualActivation: true, autoComplete: true }))).toBe("! # |> []");
  });

  test("the marker row is below the name, also for a listener and for a node with no name", () => {
    const control = `<itemControl><requiredRule/><repetitionRule/><manualActivationRule/></itemControl>`;
    const node = (kind: string, name: string): string => linesOf(`<planItem definitionRef="d" name="${name}">${control}</planItem><${kind} id="d"/>`)[9]!;
    expect(node("humanTask", "N")).toBe('n1 [label="<<human>>\\nN\\n! # |>"];');
    expect(node("task", "")).toBe('n1 [label="! # |>"];');
    expect(node("eventListener", "N")).toContain('label="", xlabel="N\\n! # |>"];');
    expect(node("milestone", "N")).toContain('label="N\\n! # |>"];');
  });

  test("the label of an arrow is the event, then the condition in square brackets", () => {
    expect(arrowLabel("complete", "x > 1")).toBe("complete [x > 1]");
    expect(arrowLabel("complete", "")).toBe("complete");
    expect(arrowLabel("", "x")).toBe("[x]");
    expect(arrowLabel("", "")).toBe("");
  });

  test("each text of the file goes through the DOT escape", () => {
    const text = `a&quot;b\\c&amp;d&lt;e&#10;f&#13;&#10;g&#13;h&#9;i`;
    const want = `a\\"b\\\\c&amp;d<e\\nf\\ng\\nh i`;
    const body = `<planItem id="p" definitionRef="t" name="${text}"><entryCriterion sentryRef="s"/></planItem><task id="t"/><sentry id="s"><planItemOnPart sourceRef="p"><standardEvent>a&quot;b\\c&amp;d</standardEvent></planItemOnPart><ifPart><condition>&quot;]; x [label=&quot;</condition></ifPart></sentry>`;
    const lines = linesOf(body, ` name="${text}"`);
    expect(lines[8]).toBe(`label="${want.replaceAll("\\n", "\\l")}\\l";`);
    expect(lines[9]).toBe(`n1 [label="${want}"];`);
    expect(lines[11]).toBe(`n1 -> n1 [label="a\\"b\\\\c&amp;d [\\"]; x [label=\\"]", arrowhead=odiamond];`);
    const listener = linesOf(`<planItem definitionRef="t" name="${text}"/><eventListener id="t"/>`)[9]!;
    expect(listener).toContain(`xlabel="${want}"];`);
  });

  test("the DOT identifiers are numbers of the engine, never an id of the file", () => {
    const dot = dotOf(`<planItem id="evil&quot;]; x [" definitionRef="t"/><task id="t"/>`);
    expect(dot).not.toContain("evil");
  });
});

describe("the DOT writer of a case: the arrows", () => {
  const TWO = `<planItem id="a" definitionRef="t"/><planItem id="b" definitionRef="t">CRIT</planItem><task id="t"/>`;
  const arrowsOf = (body: string): string[] => linesOf(body).filter((line) => line.includes(" -> "));

  test("an entry criterion has an empty diamond, and an exit criterion has a filled diamond", () => {
    const sentry = `<sentry id="s"><planItemOnPart sourceRef="a"/></sentry>`;
    expect(arrowsOf(TWO.replace("CRIT", `<entryCriterion sentryRef="s"/>`) + sentry)).toEqual(["n1 -> n2 [arrowhead=odiamond];"]);
    expect(arrowsOf(TWO.replace("CRIT", `<exitCriterion sentryRef="s"/>`) + sentry)).toEqual(["n1 -> n2 [arrowhead=diamond];"]);
  });

  test("a sentry with two on parts gives two arrows, and each has its own event and the condition", () => {
    const file = `<caseFileModel><caseFileItem id="f"/></caseFileModel>`;
    const body = TWO.replace("CRIT", `<entryCriterion sentryRef="s"/>`) + `<sentry id="s"><planItemOnPart sourceRef="a"><standardEvent>complete</standardEvent></planItemOnPart><caseFileItemOnPart sourceRef="f"><standardEvent>create</standardEvent></caseFileItemOnPart><ifPart><condition>c</condition></ifPart></sentry>`;
    expect(linesOf(body, undefined, file).filter((line) => line.includes(" -> "))).toEqual(['n2 -> n3 [label="complete [c]", arrowhead=odiamond];', 'n1 -> n3 [label="create [c]", arrowhead=odiamond];']);
  });

  test("a criterion of a sentry with no on part has an arrow from a point in the cluster that holds the element", () => {
    const body = `<planItem definitionRef="s"/><stage id="s"><planItem definitionRef="t"><exitCriterion sentryRef="y"/><entryCriterion sentryRef="y"/></planItem></stage><task id="t"/><sentry id="y"><ifPart><condition>c</condition></ifPart></sentry>`;
    const lines = linesOf(body);
    expect(lines.slice(9, 17)).toEqual([
      "subgraph cluster_1 {",
      "fontsize=12;",
      'label="";',
      'p0 [shape=point, width=0.06, label=""];',
      'p1 [shape=point, width=0.06, label=""];',
      'n2 [label=""];',
      "}",
      "}",
    ]);
    expect(lines.slice(17, 19)).toEqual(['p0 -> n2 [label="[c]", arrowhead=diamond];', 'p1 -> n2 [label="[c]", arrowhead=odiamond];']);
  });

  test("the point of a criterion of a stage cluster is outside that cluster, and the arrow stops at its border", () => {
    const body = `<planItem definitionRef="s"><entryCriterion sentryRef="y"/></planItem><stage id="s"><planItem definitionRef="t"/></stage><task id="t"/><sentry id="y"/>`;
    const lines = linesOf(body);
    expect(lines.slice(9, 14)).toEqual(['p0 [shape=point, width=0.06, label=""];', "subgraph cluster_1 {", "fontsize=12;", 'label="";', 'a1 [shape=point, style=invis, width=0, label=""];']);
    expect(lines.filter((line) => line.includes(" -> "))).toEqual(["p0 -> a1 [lhead=cluster_1, arrowhead=odiamond];"]);
  });

  test("the arrow of an exit criterion of the case plan model ends at a visible point inside its cluster", () => {
    const body = `<planItem id="a" definitionRef="t"/><task id="t"/><exitCriterion sentryRef="y"/><exitCriterion sentryRef="z"/><sentry id="y"><planItemOnPart sourceRef="a"/></sentry><sentry id="z"/>`;
    const lines = linesOf(body);
    expect(lines.slice(9, 12)).toEqual(['p1 [shape=point, width=0.06, label=""];', 'a0 [shape=point, width=0.06, label=""];', 'n1 [label=""];']);
    expect(lines.filter((line) => line.includes(" -> "))).toEqual(["n1 -> a0 [arrowhead=diamond];", "p1 -> a0 [arrowhead=diamond];"]);
  });

  test("an arrow from a stage cluster to an element outside starts at the border of the cluster", () => {
    const body = `<planItem id="ps" definitionRef="s"/><planItem definitionRef="t"><entryCriterion sentryRef="y"/></planItem><stage id="s"><planItem id="in" definitionRef="t"/></stage><task id="t"/><sentry id="y"><planItemOnPart sourceRef="ps"/></sentry>`;
    const lines = linesOf(body);
    expect(lines).toContain('a1 [shape=point, style=invis, width=0, label=""];');
    expect(lines.filter((line) => line.includes(" -> "))).toEqual(["a1 -> n3 [ltail=cluster_1, arrowhead=odiamond];"]);
  });

  test("an arrow between a stage cluster and an element inside it uses a visible point and no clip", () => {
    const inside = `<planItem id="ps" definitionRef="s">OUTER</planItem><stage id="s"><planItem id="in" definitionRef="t">INNER</planItem></stage><task id="t"/>`;
    const toInner = linesOf(inside.replace("OUTER", "").replace("INNER", `<entryCriterion sentryRef="y"/>`) + `<sentry id="y"><planItemOnPart sourceRef="ps"/></sentry>`);
    expect(toInner).toContain('a1 [shape=point, width=0.06, label=""];');
    expect(toInner.filter((line) => line.includes(" -> "))).toEqual(["a1 -> n2 [arrowhead=odiamond];"]);
    const toOuter = linesOf(inside.replace("INNER", "").replace("OUTER", `<exitCriterion sentryRef="y"/>`) + `<sentry id="y"><planItemOnPart sourceRef="in"/></sentry>`);
    expect(toOuter).toContain('a1 [shape=point, width=0.06, label=""];');
    expect(toOuter.filter((line) => line.includes(" -> "))).toEqual(["n2 -> a1 [arrowhead=diamond];"]);
  });

  test("a cluster with one arrow that clips and one that does not has a visible point, in each order", () => {
    const body = (first: string, second: string): string =>
      `<planItem id="ps" definitionRef="s"><entryCriterion sentryRef="${first}"/><entryCriterion sentryRef="${second}"/></planItem><planItem id="out" definitionRef="t"/><stage id="s"><planItem id="in" definitionRef="t"/></stage><task id="t"/>` +
      `<sentry id="y"><planItemOnPart sourceRef="in"/></sentry><sentry id="z"><planItemOnPart sourceRef="out"/></sentry>`;
    for (const [first, second] of [["y", "z"], ["z", "y"]] as const) {
      const lines = linesOf(body(first, second));
      expect(lines).toContain('a1 [shape=point, width=0.06, label=""];');
      expect(lines.filter((line) => line.includes(" -> ")).sort()).toEqual(["n2 -> a1 [arrowhead=odiamond];", "n3 -> a1 [lhead=cluster_1, arrowhead=odiamond];"]);
    }
  });

  test("a cluster at the tail of one arrow that does not clip and one that clips has a visible point, in each order", () => {
    const lines = linesOf(`<planItem id="ps" definitionRef="s"/><planItem id="out" definitionRef="t"><entryCriterion sentryRef="y"/></planItem><stage id="s"><planItem id="in" definitionRef="t"><entryCriterion sentryRef="y"/></planItem></stage><task id="t"/><sentry id="y"><planItemOnPart sourceRef="ps"/></sentry>`);
    expect(lines.filter((line) => /^a\d+ \[/.test(line))).toEqual(['a1 [shape=point, width=0.06, label=""];']);
    expect(lines.filter((line) => line.includes(" -> "))).toEqual(["a1 -> n2 [arrowhead=odiamond];", "a1 -> n3 [ltail=cluster_1, arrowhead=odiamond];"]);
    const swapped = linesOf(`<planItem id="out" definitionRef="t"><entryCriterion sentryRef="y"/></planItem><planItem id="ps" definitionRef="s"/><stage id="s"><planItem id="in" definitionRef="t"><entryCriterion sentryRef="y"/></planItem></stage><task id="t"/><sentry id="y"><planItemOnPart sourceRef="ps"/></sentry>`);
    expect(swapped.filter((line) => /^a\d+ \[/.test(line))).toEqual(['a2 [shape=point, width=0.06, label=""];']);
    expect(swapped.filter((line) => line.includes(" -> "))).toEqual(["a2 -> n1 [ltail=cluster_2, arrowhead=odiamond];", "a2 -> n3 [arrowhead=odiamond];"]);
  });

  test("an arrow between two stage clusters clips at each border, and each cluster has one point", () => {
    const body = `<planItem id="p1" definitionRef="s1"/><planItem id="p2" definitionRef="s2"><entryCriterion sentryRef="y"/><exitCriterion sentryRef="y"/></planItem><stage id="s1"><planItem definitionRef="t"/></stage><stage id="s2"><planItem definitionRef="t"/></stage><task id="t"/><sentry id="y"><planItemOnPart sourceRef="p1"/></sentry>`;
    const lines = linesOf(body);
    expect(lines.filter((line) => /^a\d+ \[/.test(line))).toEqual(['a1 [shape=point, style=invis, width=0, label=""];', 'a3 [shape=point, style=invis, width=0, label=""];']);
    expect(lines.filter((line) => line.includes(" -> "))).toEqual(["a1 -> a3 [ltail=cluster_1, lhead=cluster_3, arrowhead=odiamond];", "a1 -> a3 [ltail=cluster_1, lhead=cluster_3, arrowhead=diamond];"]);
  });

  test("a cluster with no arrow has no point", () => {
    expect(dotOf(`<planItem definitionRef="s"/><stage id="s"><planItem definitionRef="t"/></stage><task id="t"/>`)).not.toContain("shape=point");
  });
});

describe("the CMMN render to SVG", () => {
  test("the SVG holds each name, each row and each label, and the warnings of the mapper", async () => {
    const body = `<planItem id="a" definitionRef="t" name="Review"/><planItem id="b" definitionRef="m" name="Done"><entryCriterion sentryRef="s"/></planItem><humanTask id="t"/><milestone id="m"/><planningTable/><sentry id="s"><planItemOnPart sourceRef="a"><standardEvent>complete</standardEvent></planItemOnPart><ifPart><condition>ok</condition></ifPart></sentry>`;
    const result = await renderCmmnSvg(plan(body));
    for (const text of [">Plan</text>", ">&lt;&lt;human&gt;&gt;</text>", ">Review</text>", ">Done</text>", ">complete [ok]</text>"]) expect(result.svg).toContain(text);
    expect(result.warnings).toEqual(["line 1: the engine does not draw the element planningTable (1 in the case)"]);
  });

  test("the text of a condition and of a rule changes no output except the label", async () => {
    const body = (condition: string, rule: string): string =>
      `<planItem id="a" definitionRef="t"><itemControl><repetitionRule><condition>${rule}</condition></repetitionRule></itemControl></planItem><planItem id="b" definitionRef="t"><entryCriterion sentryRef="s"/></planItem><task id="t"><defaultControl><requiredRule><condition>${rule}</condition></requiredRule></defaultControl></task><sentry id="s"><planItemOnPart sourceRef="a"><standardEvent>complete</standardEvent></planItemOnPart><ifPart><condition>${condition}</condition></ifPart></sentry>`;
    const plain = dotOf(body("x", "x"));
    expect(dotOf(body("x", "process.exit(1)"))).toBe(plain);
    const code = "process.exit(1)";
    expect(dotOf(body(code, "x"))).toBe(plain.replace('label="complete [x]"', `label="complete [${code}]"`));
    const svg = (await renderCmmnSvg(plan(body("1 + 1", "2 + 2")))).svg;
    expect(svg).toContain(">complete [1 + 1]</text>");
    expect(svg).not.toContain("2 + 2");
    expect(svg).not.toContain(">2<");
  });
});
