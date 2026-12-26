// The DMN mapper: the nodes, the requirements and the decision tables that it reads, its rejections and its warnings.
import { describe, expect, test } from "bun:test";
import { DMN_NAMESPACES, MAX_DMN_CELL, MAX_DMN_COLUMNS, MAX_DMN_RULES, readDmn } from "../../src/dmn/model.ts";

const NS = DMN_NAMESPACES["1.3"];

/** A file with the default namespace of DMN 1.3 and the given children of `definitions`. */
const file = (body: string, extra = ""): string => `<definitions xmlns="${NS}"${extra}>${body}</definitions>`;
/** A file with one decision that holds a table with the given attributes and content. */
const table = (inner: string, attributes = ""): string => file(`<decision id="d" name="D"><decisionTable${attributes}>${inner}</decisionTable></decision>`);
const INPUT = `<input label="A"><inputExpression><text>a</text></inputExpression></input>`;
const OUTPUT = `<output name="r"/>`;
const RULE = `<rule><inputEntry><text>1</text></inputEntry><outputEntry><text>2</text></outputEntry></rule>`;

interface Caught {
  code?: string;
  message?: string;
  line?: number;
  column?: number;
}

function caught(source: string): Caught {
  try {
    readDmn(source);
  } catch (error) {
    const e = error as Caught;
    return { code: e.code, message: e.message, line: e.line, column: e.column };
  }
  return {};
}

describe("readDmn: the root", () => {
  test("the three namespaces have the URIs of the standard", () => {
    expect(DMN_NAMESPACES).toEqual({
      "1.1": "http://www.omg.org/spec/DMN/20151101/dmn.xsd",
      "1.2": "http://www.omg.org/spec/DMN/20180521/MODEL/",
      "1.3": "https://www.omg.org/spec/DMN/20191111/MODEL/",
    });
  });

  for (const [version, uri] of Object.entries(DMN_NAMESPACES)) {
    test(`a file of DMN ${version} reads, with a prefix and with none`, () => {
      const plain = readDmn(`<definitions xmlns="${uri}" name="M"><decision id="d" name="D"/></definitions>`);
      expect([plain.version, plain.name, plain.nodes.length]).toEqual([version, "M", 1]);
      const prefixed = readDmn(`<x:definitions xmlns:x="${uri}"><x:decision id="d" name="D"/></x:definitions>`);
      expect([prefixed.version, prefixed.name, prefixed.nodes]).toEqual([version, "", [{ key: 0, kind: "decision", id: "d", name: "D" }]]);
    });
  }

  test("a root with another name or another namespace rejects with the list of the namespaces", () => {
    const message = `line 1: the root element must be definitions in a DMN namespace: ${Object.values(DMN_NAMESPACES).join(", ")}`;
    expect(caught(`<decision xmlns="${NS}"/>`)).toEqual({ code: "E_INPUT", message, line: 1, column: 1 });
    expect(caught(`\n <definitions xmlns="https://www.omg.org/spec/DMN/20211108/MODEL/"/>`)).toEqual({ code: "E_INPUT", message: message.replace("line 1", "line 2"), line: 2, column: 2 });
    expect(caught(`<definitions/>`).code).toBe("E_INPUT");
  });

  test("a file with no node rejects", () => {
    expect(caught(file(`<itemDefinition name="t"/>`))).toEqual({
      code: "E_INPUT",
      message: "line 1: the file holds no decision, no input data, no business knowledge model and no knowledge source",
      line: 1,
      column: 1,
    });
  });
});

describe("readDmn: the nodes", () => {
  test("each of the four elements is a node, in the order of the file", () => {
    const model = readDmn(file(`<inputData id="i" name="In"/><knowledgeSource id="s" name="Src"/><businessKnowledgeModel id="b" name="Bkm"/><decision id="d" name="Dec"/>`));
    expect(model.nodes).toEqual([
      { key: 0, kind: "input", id: "i", name: "In" },
      { key: 1, kind: "source", id: "s", name: "Src" },
      { key: 2, kind: "knowledge", id: "b", name: "Bkm" },
      { key: 3, kind: "decision", id: "d", name: "Dec" },
    ]);
    expect(model.warnings).toEqual([]);
  });

  test("a node with no name shows its id, and a node with neither has an empty name", () => {
    expect(readDmn(file(`<inputData id="i"/><inputData/><inputData name=""/>`)).nodes).toEqual([
      { key: 0, kind: "input", id: "i", name: "i" },
      { key: 1, kind: "input", name: "" },
      { key: 2, kind: "input", name: "" },
    ]);
  });

  test("an id on two nodes rejects at the second node", () => {
    expect(caught(file(`<inputData id="a"/>\n<decision id="a"/>`))).toEqual({ code: "E_INPUT", message: `line 2: the id "a" is on two elements of the file`, line: 2, column: 1 });
  });

  test("an element of another namespace with the name of a node is not a node", () => {
    const model = readDmn(`<definitions xmlns="${NS}" xmlns:v="urn:v"><v:decision id="x"/><decision id="d"/></definitions>`);
    expect(model.nodes.map((node) => node.id)).toEqual(["d"]);
    expect(model.warnings).toEqual([]);
  });
});

describe("readDmn: the requirements", () => {
  const NODES = `<inputData id="i"/><knowledgeSource id="s"/><businessKnowledgeModel id="b"/><decision id="e"/>`;

  test("each kind of requirement is an edge from the necessary node to the holder", () => {
    const model = readDmn(
      file(
        `${NODES}<decision id="d">` +
          `<informationRequirement><requiredInput href="#i"/></informationRequirement>` +
          `<informationRequirement><requiredDecision href="#e"/></informationRequirement>` +
          `<knowledgeRequirement><requiredKnowledge href="#b"/></knowledgeRequirement>` +
          `<authorityRequirement><requiredAuthority href="#s"/></authorityRequirement>` +
          `<authorityRequirement><requiredDecision href="#e"/></authorityRequirement>` +
          `<authorityRequirement><requiredInput href="#i"/></authorityRequirement>` +
          `</decision>`,
      ),
    );
    expect(model.requirements).toEqual([
      { kind: "information", from: 0, to: 4 },
      { kind: "information", from: 3, to: 4 },
      { kind: "knowledge", from: 2, to: 4 },
      { kind: "authority", from: 1, to: 4 },
      { kind: "authority", from: 3, to: 4 },
      { kind: "authority", from: 0, to: 4 },
    ]);
    expect(model.warnings).toEqual([]);
  });

  test("an element of another namespace is not a requirement and names no node", () => {
    const model = readDmn(
      `<definitions xmlns="${NS}" xmlns:v="urn:v"><inputData id="i"/><decision id="d"><v:informationRequirement/>` +
        `<informationRequirement><v:requiredInput href="#nothing"/><requiredInput href="#i"/></informationRequirement><v:custom/></decision></definitions>`,
    );
    expect(model.requirements).toEqual([{ kind: "information", from: 0, to: 1 }]);
    expect(model.warnings).toEqual([]);
  });

  test("a business knowledge model and a knowledge source hold requirements, and a node can come after its use", () => {
    const model = readDmn(
      file(
        `<businessKnowledgeModel id="b"><knowledgeRequirement><requiredKnowledge href="#c"/></knowledgeRequirement></businessKnowledgeModel>` +
          `<knowledgeSource id="s"><authorityRequirement><requiredAuthority href="#t"/></authorityRequirement></knowledgeSource>` +
          `<businessKnowledgeModel id="c"/><knowledgeSource id="t"/>`,
      ),
    );
    expect(model.requirements).toEqual([
      { kind: "knowledge", from: 2, to: 0 },
      { kind: "authority", from: 3, to: 1 },
    ]);
  });

  test("an input data element holds no requirement", () => {
    expect(readDmn(file(`<inputData id="i"><informationRequirement/></inputData>`)).requirements).toEqual([]);
  });

  test("a requirement with no child of its kind rejects", () => {
    expect(caught(file(`${NODES}\n<decision id="d">\n <informationRequirement/></decision>`))).toEqual({
      code: "E_INPUT",
      message: "line 3: the informationRequirement has no requiredDecision, no requiredInput",
      line: 3,
      column: 2,
    });
    expect(caught(file(`${NODES}<decision id="d"><informationRequirement><requiredKnowledge href="#b"/></informationRequirement></decision>`)).message).toBe(
      "line 1: the informationRequirement has no requiredDecision, no requiredInput",
    );
    expect(caught(file(`${NODES}<decision id="d"><knowledgeRequirement><requiredInput href="#i"/></knowledgeRequirement></decision>`)).message).toBe(
      "line 1: the knowledgeRequirement has no requiredKnowledge",
    );
    expect(caught(file(`${NODES}<decision id="d"><authorityRequirement><requiredKnowledge href="#b"/></authorityRequirement></decision>`)).message).toBe(
      "line 1: the authorityRequirement has no requiredAuthority, no requiredDecision, no requiredInput",
    );
  });

  test("a child with no href rejects at the child", () => {
    expect(caught(file(`${NODES}<decision id="d"><informationRequirement>\n  <requiredInput/></informationRequirement></decision>`))).toEqual({
      code: "E_INPUT",
      message: "line 2: the requiredInput has no href",
      line: 2,
      column: 3,
    });
  });

  test("an href that names no element rejects with its line", () => {
    expect(caught(file(`${NODES}<decision id="d"><informationRequirement>\n<requiredInput href="#nothing"/></informationRequirement></decision>`))).toEqual({
      code: "E_INPUT",
      message: `line 2: the href "#nothing" of the requiredInput names no element of the file`,
      line: 2,
      column: 1,
    });
    // The value after the number sign is the id: the whole value is not an id.
    expect(caught(file(`<inputData id="#i"/><decision id="d"><informationRequirement><requiredInput href="#i"/></informationRequirement></decision>`)).code).toBe("E_INPUT");
    expect(caught(file(`<inputData id="i"/><decision id="d"><informationRequirement><requiredInput href="#"/></informationRequirement></decision>`)).code).toBe("E_INPUT");
  });

  test("an href that names a node of the wrong kind rejects", () => {
    const of = (requirement: string, child: string, id: string): string | undefined =>
      caught(file(`${NODES}<decision id="d"><${requirement}><${child} href="#${id}"/></${requirement}></decision>`)).message;
    expect(of("informationRequirement", "requiredInput", "e")).toBe(`line 1: the href "#e" of the requiredInput names a decision, not an input data element`);
    expect(of("informationRequirement", "requiredDecision", "i")).toBe(`line 1: the href "#i" of the requiredDecision names an input data element, not a decision`);
    expect(of("knowledgeRequirement", "requiredKnowledge", "s")).toBe(`line 1: the href "#s" of the requiredKnowledge names a knowledge source, not a business knowledge model`);
    expect(of("authorityRequirement", "requiredAuthority", "b")).toBe(`line 1: the href "#b" of the requiredAuthority names a business knowledge model, not a knowledge source`);
    expect(of("authorityRequirement", "requiredInput", "e")).toBe(`line 1: the href "#e" of the requiredInput names a decision, not an input data element`);
  });

  test("an href to another file gives one warning and no edge", () => {
    const model = readDmn(
      file(
        `<decision id="d">\n<informationRequirement><requiredDecision href="other.dmn#x"/></informationRequirement>\n` +
          `<informationRequirement><requiredInput href="urn:other#y"/></informationRequirement></decision>`,
      ),
    );
    expect(model.requirements).toEqual([]);
    expect(model.warnings).toEqual(["line 2: the engine draws no requirement for an href to another file (2 in the file)"]);
  });
});

describe("readDmn: the decision table", () => {
  test("the table has the inputs, the outputs, the annotations and the rules of the file", () => {
    const model = readDmn(
      table(
        `<input label=" Age "><inputExpression typeRef="number"><text> person.age </text></inputExpression></input>` +
          `<input><inputExpression><text>x</text></inputExpression></input><input label="L"/>` +
          `<output label="Out" name="o"/><output/>` +
          `<annotation name="Why"/>` +
          `<rule><inputEntry><text>&lt; 18</text></inputEntry><inputEntry><text/></inputEntry><inputEntry/>` +
          `<outputEntry><text>"minor"</text></outputEntry><outputEntry><text>\n 1\n 2 \n</text></outputEntry><annotationEntry><text>law</text></annotationEntry></rule>`,
      ),
    );
    expect(model.nodes[0]!.table).toEqual({
      policy: "U",
      hitPolicy: "UNIQUE",
      inputs: [
        { label: "Age", expression: "person.age", typeRef: "number" },
        { label: "", expression: "x" },
        { label: "L", expression: "" },
      ],
      outputs: [
        { label: "Out", name: "o" },
        { label: "", name: "" },
      ],
      annotations: ["Why"],
      rules: [{ inputs: ["< 18", "", ""], outputs: [`"minor"`, "1\n 2"], annotations: ["law"] }],
    });
    expect(model.warnings).toEqual([]);
  });

  test("a FEEL expression stays text: the mapper never evaluates it", () => {
    const expression = `if 1 + 1 = 2 then date("2026-01-01") else sum([1,2,3]) * 0`;
    const model = readDmn(table(`<input><inputExpression><text>2 * 21</text></inputExpression></input>${OUTPUT}<rule><inputEntry><text>1 + 1</text></inputEntry><outputEntry><text>${expression}</text></outputEntry></rule>`));
    const read = model.nodes[0]!.table!;
    expect(read.inputs[0]!.expression).toBe("2 * 21");
    expect(read.rules[0]).toEqual({ inputs: ["1 + 1"], outputs: [expression], annotations: [] });
  });

  test("the table has the name of its hit policy, and the aggregation of a COLLECT table only", () => {
    const of = (attributes: string): unknown[] => {
      const read = readDmn(table(`${INPUT}${OUTPUT}${RULE}`, attributes)).nodes[0]!.table!;
      return [read.hitPolicy, read.aggregation, Object.hasOwn(read, "aggregation")];
    };
    expect(of("")).toEqual(["UNIQUE", undefined, false]);
    expect(of(` hitPolicy="RULE ORDER"`)).toEqual(["RULE ORDER", undefined, false]);
    expect(of(` hitPolicy="COLLECT"`)).toEqual(["COLLECT", undefined, false]);
    expect(of(` hitPolicy="COLLECT" aggregation="COUNT"`)).toEqual(["COLLECT", "COUNT", true]);
    expect(of(` hitPolicy="FIRST" aggregation="MAX"`)).toEqual(["FIRST", undefined, false]);
  });

  test("a column has its type reference, without white space at its ends, and no field when the file gives none", () => {
    const read = readDmn(
      table(`<input><inputExpression typeRef=" number "><text>a</text></inputExpression></input><input typeRef="ignored"/><input><inputExpression typeRef=""/></input><output name="r" typeRef="string"/><output name="s"/>`),
    ).nodes[0]!.table!;
    expect(read.inputs).toEqual([{ label: "", expression: "a", typeRef: "number" }, { label: "", expression: "" }, { label: "", expression: "" }]);
    expect(read.inputs.map((input) => Object.hasOwn(input, "typeRef"))).toEqual([true, false, false]);
    expect(read.outputs).toEqual([{ label: "", name: "r", typeRef: "string" }, { label: "", name: "s" }]);
    expect(Object.hasOwn(read.outputs[1]!, "typeRef")).toBe(false);
  });

  test("a type reference over the limit of a cell rejects with E_LIMIT", () => {
    const long = "t".repeat(MAX_DMN_CELL + 1);
    expect(readDmn(table(`<output name="r" typeRef="${"t".repeat(MAX_DMN_CELL)}"/>`)).nodes[0]!.table!.outputs[0]!.typeRef!.length).toBe(MAX_DMN_CELL);
    expect(caught(table(`<output name="r"\n typeRef="${long}"/>`)).message).toBe(`line 1: the typeRef of the output has ${MAX_DMN_CELL + 1} characters; the limit is ${MAX_DMN_CELL}`);
    expect(caught(table(`<input>\n<inputExpression typeRef="${long}"/></input>${OUTPUT}`))).toMatchObject({
      code: "E_LIMIT",
      message: `line 2: the typeRef of the inputExpression has ${MAX_DMN_CELL + 1} characters; the limit is ${MAX_DMN_CELL}`,
      line: 2,
    });
  });

  test("each hit policy has its letter, and the default is U", () => {
    const letter = (attributes: string): string => readDmn(table(`${INPUT}${OUTPUT}${RULE}`, attributes)).nodes[0]!.table!.policy;
    expect(letter("")).toBe("U");
    expect(["UNIQUE", "ANY", "PRIORITY", "FIRST", "RULE ORDER", "OUTPUT ORDER", "COLLECT"].map((name) => letter(` hitPolicy="${name}"`))).toEqual(["U", "A", "P", "F", "R", "O", "C"]);
    expect(["SUM", "COUNT", "MIN", "MAX"].map((name) => letter(` hitPolicy="COLLECT" aggregation="${name}"`))).toEqual(["C+", "C#", "C<", "C>"]);
  });

  test("an unknown hit policy and an unknown aggregation reject", () => {
    expect(caught(table(`${INPUT}${OUTPUT}`, ` hitPolicy="unique"`))).toEqual({
      code: "E_INPUT",
      message: `line 1: the hitPolicy "unique" is not one of UNIQUE, ANY, PRIORITY, FIRST, RULE ORDER, OUTPUT ORDER, COLLECT`,
      line: 1,
      column: 93,
    });
    expect(caught(table(`${INPUT}${OUTPUT}`, ` hitPolicy="COLLECT" aggregation="MEAN"`)).message).toBe(`line 1: the aggregation "MEAN" is not one of SUM, COUNT, MIN, MAX`);
    expect(caught(table(`${INPUT}${OUTPUT}`, ` aggregation="MEAN"`)).code).toBe("E_INPUT");
  });

  test("an aggregation on another hit policy gives a warning and no sign", () => {
    const model = readDmn(table(`${INPUT}${OUTPUT}`, ` hitPolicy="FIRST" aggregation="SUM"`));
    expect(model.nodes[0]!.table!.policy).toBe("F");
    expect(model.warnings).toEqual(["line 1: the engine ignores the aggregation of a table with the hit policy FIRST"]);
    expect(readDmn(table(`${INPUT}${OUTPUT}`, ` aggregation="SUM"`)).warnings).toEqual(["line 1: the engine ignores the aggregation of a table with the hit policy UNIQUE"]);
  });

  test("an orientation that is not Rule-as-Row gives a warning", () => {
    expect(readDmn(table(`${INPUT}${OUTPUT}`, ` preferredOrientation="Rule-as-Row"`)).warnings).toEqual([]);
    expect(readDmn(table(`${INPUT}${OUTPUT}`, ` preferredOrientation="CrossTable"`)).warnings).toEqual(["line 1: the engine draws each rule as a row, not as CrossTable"]);
  });

  test("a table with no output rejects, and a table with no input and no rule reads", () => {
    expect(caught(table(INPUT))).toEqual({ code: "E_INPUT", message: "line 1: the decision table has no output", line: 1, column: 93 });
    expect(readDmn(table(OUTPUT)).nodes[0]!.table).toEqual({ policy: "U", hitPolicy: "UNIQUE", inputs: [], outputs: [{ label: "", name: "r" }], annotations: [], rules: [] });
  });

  test("a rule with a wrong number of entries rejects at the rule", () => {
    expect(caught(table(`${INPUT}${OUTPUT}${RULE}\n<rule><outputEntry><text>2</text></outputEntry></rule>`))).toEqual({
      code: "E_INPUT",
      message: "line 2: the rule has 0 input entries; the table has 1 inputs",
      line: 2,
      column: 1,
    });
    expect(caught(table(`${INPUT}${OUTPUT}<rule><inputEntry/><inputEntry/><outputEntry/></rule>`)).message).toBe("line 1: the rule has 2 input entries; the table has 1 inputs");
    expect(caught(table(`${INPUT}${OUTPUT}<rule><inputEntry/></rule>`)).message).toBe("line 1: the rule has 0 output entries; the table has 1 outputs");
    expect(caught(table(`${INPUT}${OUTPUT}<rule><inputEntry/><outputEntry/><outputEntry/></rule>`)).message).toBe("line 1: the rule has 2 output entries; the table has 1 outputs");
  });

  test("a rule with more annotation entries than the table declares adds a column with no name", () => {
    const read = readDmn(table(`${INPUT}${OUTPUT}<annotation name="A"/>${RULE.replace("</rule>", "<annotationEntry><text>x</text></annotationEntry><annotationEntry><text>y</text></annotationEntry></rule>")}${RULE}`)).nodes[0]!.table!;
    expect(read.annotations).toEqual(["A", ""]);
    expect(read.rules.map((rule) => rule.annotations)).toEqual([["x", "y"], []]);
  });

  test("the limit of the rules applies at the first rule over it", () => {
    expect(MAX_DMN_RULES).toBe(500);
    expect(readDmn(table(`${INPUT}${OUTPUT}${`${RULE}\n`.repeat(MAX_DMN_RULES)}`)).nodes[0]!.table!.rules.length).toBe(500);
    expect(caught(table(`${INPUT}${OUTPUT}${`${RULE}\n`.repeat(MAX_DMN_RULES + 1)}`))).toEqual({
      code: "E_LIMIT",
      message: "line 501: the decision table has 501 rules; the limit is 500",
      line: 501,
      column: 1,
    });
  });

  test("the limit of the columns counts the inputs, the outputs and the annotations", () => {
    expect(MAX_DMN_COLUMNS).toBe(32);
    const entries = `<rule>${"<inputEntry/>".repeat(30)}<outputEntry/></rule>`;
    expect(readDmn(table(`${INPUT.repeat(30)}${OUTPUT}<annotation/>${entries}`)).nodes[0]!.table!.inputs.length).toBe(30);
    expect(caught(table(`${INPUT.repeat(30)}${OUTPUT}<annotation/><annotation/>`))).toEqual({
      code: "E_LIMIT",
      message: "line 1: the decision table has 33 columns; the limit is 32",
      line: 1,
      column: 93,
    });
    expect(caught(table(`${INPUT.repeat(16)}${OUTPUT.repeat(17)}`)).code).toBe("E_LIMIT");
    // An annotation entry that adds a column counts too, at its rule.
    const wide = caught(table(`${INPUT.repeat(30)}${OUTPUT}<annotation/>\n${entries.replace("</rule>", "<annotationEntry/><annotationEntry/></rule>")}`));
    expect([wide.code, wide.message, wide.line]).toEqual(["E_LIMIT", "line 2: the decision table has 33 columns; the limit is 32", 2]);
  });

  test("the limit of a cell text applies to each entry and to each header", () => {
    expect(MAX_DMN_CELL).toBe(1000);
    const long = "x".repeat(MAX_DMN_CELL + 1);
    const fits = "x".repeat(MAX_DMN_CELL);
    const rule = (entry: string): string => `${INPUT}${OUTPUT}<rule>${entry}</rule>`;
    expect(readDmn(table(rule(`<inputEntry><text>  ${fits}  </text></inputEntry><outputEntry/>`))).nodes[0]!.table!.rules[0]!.inputs[0]!.length).toBe(1000);
    expect(caught(table(rule(`<inputEntry>\n<text>${long}</text></inputEntry><outputEntry/>`)))).toEqual({
      code: "E_LIMIT",
      message: "line 2: the text of an input entry has 1001 characters; the limit is 1000",
      line: 2,
      column: 1,
    });
    expect(caught(table(rule(`<inputEntry/><outputEntry><text>${long}</text></outputEntry>`))).message).toBe("line 1: the text of an output entry has 1001 characters; the limit is 1000");
    expect(caught(table(rule(`<inputEntry/><outputEntry/><annotationEntry><text>${long}</text></annotationEntry>`))).message).toBe(
      "line 1: the text of an annotation entry has 1001 characters; the limit is 1000",
    );
    expect(caught(table(`<input><inputExpression><text>${long}</text></inputExpression></input>${OUTPUT}`)).message).toBe(
      "line 1: the text of an input expression has 1001 characters; the limit is 1000",
    );
    expect(caught(table(`<input label="${long}"/>${OUTPUT}`)).message).toBe("line 1: the label of the input has 1001 characters; the limit is 1000");
    expect(readDmn(table(`<input label=" ${fits} "/>${OUTPUT}`)).nodes[0]!.table!.inputs[0]!.label.length).toBe(1000);
    expect(caught(table(`<output label="${long}"/>`)).message).toBe("line 1: the label of the output has 1001 characters; the limit is 1000");
    expect(caught(table(`<output name="${long}"/>`)).message).toBe("line 1: the name of the output has 1001 characters; the limit is 1000");
    expect(caught(table(`${OUTPUT}<annotation name="${long}"/>`)).code).toBe("E_LIMIT");
  });

  test("the mapper reads each table of the file, and the first table of a decision", () => {
    const second = `<decision id="e"><decisionTable>${OUTPUT}</decisionTable><decisionTable hitPolicy="BAD"/></decision>`;
    const model = readDmn(file(`<decision id="d"><decisionTable hitPolicy="ANY">${OUTPUT}</decisionTable></decision>${second}`));
    expect(model.nodes.map((node) => node.table?.policy)).toEqual(["A", "U"]);
    expect(caught(file(`<decision id="d"/><decision id="e"><decisionTable/></decision>`)).message).toBe("line 1: the decision table has no output");
  });

  test("an element of another namespace in a table is not a column and not a rule", () => {
    const model = readDmn(`<definitions xmlns="${NS}" xmlns:v="urn:v"><decision id="d"><decisionTable><v:input/>${OUTPUT}<v:rule/><v:annotation/></decisionTable></decision></definitions>`);
    expect(model.nodes[0]!.table).toEqual({ policy: "U", hitPolicy: "UNIQUE", inputs: [], outputs: [{ label: "", name: "r" }], annotations: [], rules: [] });
  });
});

describe("readDmn: the warnings", () => {
  test("the diagram positions give one warning", () => {
    const model = readDmn(`<definitions xmlns="${NS}" xmlns:di="https://www.omg.org/spec/DMN/20191111/DMNDI/"><decision id="d"/><di:DMNDI/><di:DMNDI/></definitions>`);
    expect(model.warnings).toEqual(["the engine does not use the diagram positions of the file; the engine sets the layout"]);
  });

  test("a logic that is not a table gives one warning for each kind, with the count and the first line", () => {
    const model = readDmn(
      file(
        `<decision id="a"><variable name="a"/><literalExpression><text>1</text></literalExpression></decision>\n` +
          `<decision id="b"><context/></decision>\n<decision id="c"><literalExpression/></decision>\n<decision id="d"><description>x</description></decision>`,
      ),
    );
    expect(model.warnings).toEqual([
      "line 1: the engine draws no table for the logic literalExpression (2 in the file)",
      "line 2: the engine draws no table for the logic context (1 in the file)",
      "the reader ignores description (1 in the file)",
    ]);
  });

  test("the reader counts descriptions separately from decision logic", () => {
    const parts = ["description", "extensionElements", "question", "allowedAnswers", "variable", "supportedObjective", "impactedPerformanceIndicator", "decisionMaker", "decisionOwner", "usingProcess", "usingTask"];
    for (const part of parts) expect([part, readDmn(file(`<decision id="d"><${part}/></decision>`)).warnings]).toEqual([part, part === "description" ? ["the reader ignores description (1 in the file)"] : []]);
  });

  test("only a decision has a logic: the content of another node gives no warning and no table", () => {
    const model = readDmn(file(`<businessKnowledgeModel id="b"><encapsulatedLogic/><decisionTable/></businessKnowledgeModel><knowledgeSource id="s"><type>t</type></knowledgeSource><inputData id="i"><variable/></inputData>`));
    expect(model.warnings).toEqual([]);
    expect(model.nodes.map((node) => node.table)).toEqual([undefined, undefined, undefined]);
  });

  test("the reader counts descriptions and other ignored kinds in definitions", () => {
    const quiet = `<description>t</description><extensionElements/><import namespace="n"/><itemDefinition name="t"/><elementCollection/><performanceIndicator/><organizationUnit/>`;
    expect(readDmn(file(`${quiet}<decision id="d"/>`)).warnings).toEqual(["the reader ignores description (1 in the file)"]);
    const model = readDmn(file(`<decision id="d"><literalExpression/></decision>\n<textAnnotation/>\n<decisionService/><textAnnotation/>`));
    expect(model.warnings).toEqual([
      "line 1: the engine draws no table for the logic literalExpression (1 in the file)",
      "line 2: the engine does not draw the element textAnnotation (2 in the file)",
      "line 3: the engine does not draw the element decisionService (1 in the file)",
    ]);
  });

  test("an element with the name of a logic and an element with the same name are two kinds", () => {
    const model = readDmn(file(`<context/>\n<decision id="d"><context/></decision>`));
    expect(model.warnings).toEqual(["line 1: the engine does not draw the element context (1 in the file)", "line 2: the engine draws no table for the logic context (1 in the file)"]);
  });

  test("a warning of the XML reader comes first", () => {
    const model = readDmn(`<?xml version="1.0" encoding="latin1"?><definitions xmlns="${NS}" xmlns:di="urn:di"><decision id="d"/><di:DMNDI/></definitions>`);
    expect(model.warnings).toEqual([
      "line 1: the XML declaration names the encoding latin1; the reader does not decode the source and reads it as text",
      "the engine does not use the diagram positions of the file; the engine sets the layout",
    ]);
  });
});
