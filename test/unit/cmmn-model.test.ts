// The CMMN mapper: each element of the subset, each reference check, each rejection and each limit.
import { describe, expect, test } from "bun:test";
import { CMMN_NAMESPACE, MAX_CMMN_ARROWS, MAX_CMMN_ID, MAX_CMMN_ITEMS, MAX_CMMN_LABEL, readCmmn as read, type CmmnItem, type CmmnModel } from "../../src/cmmn/model.ts";
import { MAX_NESTING } from "../../src/nesting.ts";

/** A value that gives itself for each property and each call. An assertion on it fails, and no read of it throws. */
const thrown = (): never => new Proxy(function () {}, { get: () => thrown(), apply: () => thrown() }) as never;
/** The model of a source. A mapper that throws gives a value that fails the assertion of the test. */
const readCmmn = (source: string): CmmnModel => {
  try {
    return read(source);
  } catch {
    return thrown();
  }
};

/** A file with one case. The body is the content of the case plan model, from line 4. */
const plan = (body: string, attributes = "", before = ""): string =>
  `<definitions xmlns="${CMMN_NAMESPACE}">\n<case id="c" name="Claim">\n${before}<casePlanModel id="cpm"${attributes}>\n${body}\n</casePlanModel>\n</case>\n</definitions>`;

/** The items of a model in the order of the drawing. */
const flat = (item: CmmnItem): CmmnItem[] => [item, ...item.children.flatMap(flat)];
const byId = (model: CmmnModel, id: string): CmmnItem => flat(model.plan).find((item) => item.id === id)!;

interface Fault {
  code?: string;
  line?: number;
  column?: number;
  message?: string;
}

const faultOf = (source: string): Fault => {
  try {
    read(source);
  } catch (error) {
    const fault = error as Fault;
    return { code: fault.code, line: fault.line, column: fault.column, message: fault.message };
  }
  return {};
};

const TASKS = `<planItem id="p1" definitionRef="t1"/>\n<planItem id="p2" name="Pay" definitionRef="t2"/>\n<humanTask id="t1" name="Review"/>\n<task id="t2" name="Payment"/>`;

describe("the CMMN mapper: the root and the case", () => {
  test("the namespace is the one of CMMN 1.1, and the limits have the values of the design", () => {
    expect(CMMN_NAMESPACE).toBe("http://www.omg.org/spec/CMMN/20151109/MODEL");
    expect([MAX_CMMN_ITEMS, MAX_CMMN_ARROWS, MAX_CMMN_ID, MAX_CMMN_LABEL]).toEqual([500, 1000, 256, 256]);
  });

  test("a root that is not definitions in the namespace rejects", () => {
    const message = `line 1: the root element must be definitions in the namespace ${CMMN_NAMESPACE}`;
    expect(faultOf(`<definitions><case/></definitions>`)).toEqual({ code: "E_INPUT", line: 1, column: 1, message });
    expect(faultOf(`<case xmlns="${CMMN_NAMESPACE}"/>`)).toEqual({ code: "E_INPUT", line: 1, column: 1, message });
    expect(faultOf(`<definitions xmlns="http://www.omg.org/spec/CMMN/20131201/MODEL"/>`).message).toBe(message);
  });

  test("the mapper compares the namespace and never the prefix", () => {
    const source = `<x:definitions xmlns:x="${CMMN_NAMESPACE}"><x:case><x:casePlanModel name="P"><x:planItem definitionRef="t"/><x:task id="t" name="A"/></x:casePlanModel></x:case></x:definitions>`;
    const model = readCmmn(source);
    expect(model.plan.name).toBe("P");
    expect(model.plan.children.map((item) => [item.kind, item.name])).toEqual([["task", "A"]]);
  });

  test("a file with no case, and a case with no case plan model or with two, reject", () => {
    expect(faultOf(`<definitions xmlns="${CMMN_NAMESPACE}">\n <process/></definitions>`)).toEqual({ code: "E_INPUT", line: 1, column: 1, message: "line 1: the file holds no case" });
    expect(faultOf(`<definitions xmlns="${CMMN_NAMESPACE}">\n <case><caseFileModel/></case></definitions>`)).toEqual({ code: "E_INPUT", line: 2, column: 2, message: "line 2: the case holds no casePlanModel" });
    const two = `<definitions xmlns="${CMMN_NAMESPACE}"><case><casePlanModel/>\n  <casePlanModel/></case></definitions>`;
    expect(faultOf(two)).toEqual({ code: "E_INPUT", line: 2, column: 3, message: "line 2: the case holds two casePlanModel elements" });
  });

  test("a case plan model in another namespace is not the case plan model", () => {
    expect(faultOf(`<definitions xmlns="${CMMN_NAMESPACE}" xmlns:o="urn:o"><case><o:casePlanModel/></case></definitions>`).message).toBe("line 1: the case holds no casePlanModel");
    expect(faultOf(`<definitions xmlns="${CMMN_NAMESPACE}" xmlns:o="urn:o"><o:case/></definitions>`).message).toBe("line 1: the file holds no case");
  });

  test("a case with no plan item and no case file item rejects at the case plan model", () => {
    expect(faultOf(plan(`<task id="t"/>`))).toEqual({ code: "E_INPUT", line: 3, column: 1, message: "line 3: the case holds no plan item and no case file item" });
  });

  test("a case with one case file item and no plan item draws", () => {
    const model = readCmmn(plan("", "", `<caseFileModel><caseFileItem id="f" name="File"/></caseFileModel>\n`));
    expect(model.plan.children.map((item) => [item.kind, item.id, item.name, item.line])).toEqual([["caseFileItem", "f", "File", 3]]);
  });

  test("the mapper draws the first case, and a warning gives the count of the cases", () => {
    const source = `<definitions xmlns="${CMMN_NAMESPACE}"><case><casePlanModel name="One"><planItem definitionRef="t"/><task id="t"/></casePlanModel></case>\n<case><casePlanModel name="Two"/></case></definitions>`;
    const model = readCmmn(source);
    expect(model.plan.name).toBe("One");
    expect(model.warnings).toEqual(["line 2: the file holds 2 cases; the engine draws the first case"]);
    expect(readCmmn(plan(TASKS)).warnings).toEqual([]);
  });

  test("the name of the case plan model is its name, then the name of the case", () => {
    expect(readCmmn(plan(TASKS, ` name="Plan"`)).plan.name).toBe("Plan");
    expect(readCmmn(plan(TASKS)).plan.name).toBe("Claim");
    expect(readCmmn(plan(TASKS).replace(` name="Claim"`, "")).plan.name).toBe("");
    expect(readCmmn(plan(TASKS)).plan).toMatchObject({ key: 0, kind: "casePlanModel", id: "cpm", definition: "", line: 3 });
  });
});

describe("the CMMN mapper: plan items and definitions", () => {
  test("a plan item takes the kind of its definition, and its own name before the name of the definition", () => {
    const model = readCmmn(plan(TASKS));
    expect(model.plan.children).toEqual([
      { key: 1, last: 1, kind: "humanTask", id: "p1", definition: "t1", name: "Review", required: false, repetition: false, manualActivation: false, autoComplete: false, children: [], line: 4 },
      { key: 2, last: 2, kind: "task", id: "p2", definition: "t2", name: "Pay", required: false, repetition: false, manualActivation: false, autoComplete: false, children: [], line: 5 },
    ]);
    expect(model.plan.last).toBe(2);
  });

  test("each kind of definition gives its kind", () => {
    const kinds = ["task", "humanTask", "processTask", "caseTask", "decisionTask", "milestone", "eventListener", "timerEventListener", "userEventListener", "stage"];
    const body = kinds.map((kind, index) => `<planItem definitionRef="d${index}"/><${kind} id="d${index}"/>`).join("");
    expect(readCmmn(plan(body)).plan.children.map((item): string => item.kind)).toEqual(kinds);
  });

  test("a plan item and a definition with no name have the empty name, and an item with no id has the empty id", () => {
    const item = readCmmn(plan(`<planItem definitionRef="t"/><task id="t"/>`)).plan.children[0]!;
    expect([item.id, item.name, item.definition]).toEqual(["", "", "t"]);
  });

  test("a plan item with no definitionRef, and one that names no definition, reject at the plan item", () => {
    expect(faultOf(plan(`  <planItem id="p"/>`))).toEqual({ code: "E_INPUT", line: 4, column: 3, message: "line 4: the plan item has no definitionRef" });
    const message = `line 5: the definitionRef "t9" of the plan item names no definition of the case`;
    expect(faultOf(plan(`<task id="t"/>\n <planItem id="p" definitionRef="t9"/>`))).toEqual({ code: "E_INPUT", line: 5, column: 2, message });
  });

  test("a definitionRef that names a plan item, a sentry, a case file item or the case plan model rejects", () => {
    const file = `<caseFileModel><caseFileItem id="f"/></caseFileModel>`;
    for (const ref of ["p", "s", "f", "cpm"]) {
      const fault = faultOf(plan(`<planItem id="p" definitionRef="t"/><task id="t"/><sentry id="s"/><planItem definitionRef="${ref}"/>`, "", file));
      expect(fault.message).toBe(`line 4: the definitionRef "${ref}" of the plan item names no definition of the case`);
    }
  });

  test("a definition is found at each depth of the file, and before or after its plan item", () => {
    const body = `<planItem id="p1" definitionRef="deep"/>\n<stage id="s1"><stage id="s2"><milestone id="deep" name="Done"/></stage></stage>`;
    expect(readCmmn(plan(body)).plan.children.map((item) => [item.kind, item.name])).toEqual([["milestone", "Done"]]);
  });

  test("a stage with a plan item holds the plan items of the stage, in the order of the file", () => {
    const body = `<planItem id="ps" definitionRef="s"/>\n<planItem id="pa" definitionRef="t"/>\n<stage id="s" name="Work">\n<planItem id="pb" definitionRef="t"/>\n<planItem id="pm" definitionRef="m"/>\n<milestone id="m"/>\n</stage>\n<task id="t"/>`;
    const model = readCmmn(plan(body));
    expect(flat(model.plan).map((item) => [item.key, item.last, item.id, item.line])).toEqual([
      [0, 4, "cpm", 3],
      [1, 3, "ps", 4],
      [2, 2, "pb", 7],
      [3, 3, "pm", 8],
      [4, 4, "pa", 5],
    ]);
    expect(byId(model, "ps")).toMatchObject({ kind: "stage", name: "Work", definition: "s" });
    expect(model.warnings).toEqual([]);
  });

  test("the position of a stage element in the file does not change the drawing", () => {
    const body = `<planItem id="outer" definitionRef="a"/>\n<stage id="b"><planItem id="leaf" definitionRef="t"/><task id="t"/></stage>\n<stage id="a"><planItem id="inner" definitionRef="b"/></stage>`;
    const model = readCmmn(plan(body));
    expect(flat(model.plan).map((item) => item.id)).toEqual(["cpm", "outer", "inner", "leaf"]);
    expect(byId(model, "outer").last).toBe(3);
  });

  test("a second plan item of one stage rejects at the second plan item", () => {
    const body = `<planItem id="p1" definitionRef="s"/>\n  <planItem id="p2" definitionRef="s"/>\n<stage id="s"/>`;
    expect(faultOf(plan(body))).toEqual({ code: "E_INPUT", line: 5, column: 3, message: `line 5: the stage "s" has two plan items; the engine draws one plan item of a stage` });
    expect(readCmmn(plan(`<planItem definitionRef="t"/><planItem definitionRef="t"/><task id="t"/>`)).plan.children).toHaveLength(2);
  });

  test("a stage that holds a plan item of itself rejects at that plan item", () => {
    const body = `<planItem id="p0" definitionRef="t"/><task id="t"/>\n<stage id="s">\n <planItem id="p1" definitionRef="s"/>\n</stage>`;
    expect(faultOf(plan(body))).toEqual({ code: "E_INPUT", line: 6, column: 2, message: `line 6: the stage "s" holds a plan item of itself` });
  });

  test("a cycle through two stages rejects at the plan item of the first stage of the cycle in the file", () => {
    const body = `<planItem id="p0" definitionRef="x"/>\n<stage id="x"><planItem id="px" definitionRef="t"/><task id="t"/></stage>\n<stage id="o"><planItem id="po" definitionRef="t"/>\n<stage id="a">\n<planItem id="pb" definitionRef="b"/></stage></stage>\n<stage id="b">\n  <planItem id="pa" definitionRef="a"/>\n<planItem definitionRef="q"/></stage>\n<stage id="q"><planItem definitionRef="t"/></stage>`;
    expect(faultOf(plan(body))).toEqual({ code: "E_INPUT", line: 10, column: 3, message: `line 10: the stage "a" holds a plan item of itself` });
  });

  test("a stage that no plan item names is not in the drawing, with its plan items, and one warning counts such stages", () => {
    const body = `<planItem id="p1" definitionRef="t"/><task id="t"/>\n<stage id="s1"><planItem id="hidden" definitionRef="t"/><planItem id="below" definitionRef="s3"/></stage>\n<stage id="s2"/>\n<stage id="s3"><planItem id="deep" definitionRef="t"/></stage>`;
    const model = readCmmn(plan(body));
    expect(flat(model.plan).map((item) => item.id)).toEqual(["cpm", "p1"]);
    expect(model.warnings).toEqual(["line 5: the engine does not draw a stage that no plan item names (2 in the case)"]);
  });

  test("a chain of stages at the nesting limit draws, and one stage more rejects with E_LIMIT", () => {
    const chain = (depth: number): string =>
      `<planItem definitionRef="s0"/>\n` + Array.from({ length: depth }, (_, index) => `<stage id="s${index}"><planItem definitionRef="${index + 1 < depth ? `s${index + 1}` : "t"}"/></stage>`).join("\n") + `<task id="t"/>`;
    const model = readCmmn(plan(chain(MAX_NESTING)));
    expect(flat(model.plan)).toHaveLength(MAX_NESTING + 2);
    const fault = faultOf(plan(chain(MAX_NESTING + 1)));
    expect([fault.code, fault.line, fault.column, fault.message]).toEqual(["E_LIMIT", MAX_NESTING + 4, 1 + `<stage id="s${MAX_NESTING - 1}">`.length, `the chain of stages nests deeper than ${MAX_NESTING} levels`]);
  });
});

describe("the CMMN mapper: case file items", () => {
  test("each case file item is an item of the case plan model, also an item in a children element, before the plan items", () => {
    const file = `<caseFileModel>\n<caseFileItem id="f1" name="Claim file">\n<children>\n<caseFileItem id="f2" name="Photo"/>\n</children>\n</caseFileItem>\n<caseFileItem name="Report"/>\n</caseFileModel>\n`;
    const model = readCmmn(plan(TASKS, "", file));
    expect(model.plan.children.map((item) => [item.key, item.last, item.kind, item.id, item.name, item.line])).toEqual([
      [1, 1, "caseFileItem", "f1", "Claim file", 4],
      [2, 2, "caseFileItem", "f2", "Photo", 6],
      [3, 3, "caseFileItem", "", "Report", 9],
      [4, 4, "humanTask", "p1", "Review", 12],
      [5, 5, "task", "p2", "Pay", 13],
    ]);
    expect(model.plan.last).toBe(5);
  });

  test("a case file item outside a case file model, or in another namespace, is not read", () => {
    const model = readCmmn(plan(TASKS, "", `<caseFileItem id="f0"/><caseFileModel xmlns:o="urn:o"><o:caseFileItem id="f1"/><o:children><caseFileItem id="f2"/></o:children></caseFileModel>\n`));
    expect(model.plan.children.map((item) => item.id)).toEqual(["p1", "p2"]);
  });
});

describe("the CMMN mapper: ids and names", () => {
  test("an empty id, an id with a blank and a shared id reject at their element", () => {
    expect(faultOf(plan(`<planItem id="" definitionRef="t"/><task id="t"/>`))).toEqual({ code: "E_INPUT", line: 4, column: 1, message: "line 4: the id of the planItem is empty" });
    expect(faultOf(plan(`<planItem definitionRef="t"/>\n <task id="a b"/>`))).toEqual({ code: "E_INPUT", line: 5, column: 2, message: "line 5: the id of the task holds a blank" });
    for (const blank of ["&#9;", "&#10;", "&#13;"]) expect(faultOf(plan(`<sentry id="a${blank}b"/>`)).message).toBe("line 4: the id of the sentry holds a blank");
    expect(faultOf(plan(`<planItem id="x" definitionRef="x"/>\n<task id="x"/>`))).toEqual({ code: "E_INPUT", line: 5, column: 1, message: `line 5: the id "x" is on two elements of the case` });
  });

  test("each kind of element with an id shares one set of ids", () => {
    const parts: Record<string, string> = {
      casePlanModel: `<planItem id="cpm" definitionRef="t"/><task id="t"/>`,
      sentry: `<planItem definitionRef="t"/><task id="t"/><sentry id="p"/><sentry id="p"/>`,
      criterion: `<planItem definitionRef="t"><entryCriterion id="s" sentryRef="s"/></planItem><task id="t"/><sentry id="s"/>`,
      exit: `<planItem definitionRef="t"><exitCriterion id="t" sentryRef="s"/></planItem><task id="t"/><sentry id="s"/>`,
      rootExit: `<exitCriterion id="s" sentryRef="s"/><planItem definitionRef="t"/><task id="t"/><sentry id="s"/>`,
      onPart: `<planItem id="p" definitionRef="t"/><task id="t"/><sentry id="s"><planItemOnPart id="t" sourceRef="p"/></sentry>`,
      fileOnPart: `<planItem id="p" definitionRef="t"/><task id="t"/><sentry id="s"><caseFileItemOnPart id="s" sourceRef="f"/></sentry>`,
      file: `<planItem id="f" definitionRef="t"/><task id="t"/>`,
    };
    for (const [name, body] of Object.entries(parts)) {
      expect([name, faultOf(plan(body, "", `<caseFileModel><caseFileItem id="f"/></caseFileModel>`)).message?.replace(/"[a-z]+" is/, "is")]).toEqual([name, "line 4: the id is on two elements of the case"]);
    }
  });

  test("an id at the limit reads, and one character more rejects with E_LIMIT", () => {
    const id = "i".repeat(MAX_CMMN_ID);
    expect(readCmmn(plan(`<planItem id="${id}" definitionRef="t"/><task id="t"/>`)).plan.children[0]!.id).toBe(id);
    expect(faultOf(plan(`<planItem definitionRef="t"/><task id="t"/>\n <milestone id="${id}x"/>`))).toEqual({ code: "E_LIMIT", line: 5, column: 2, message: `line 5: the id of the milestone has 257 characters; the limit is 256` });
  });

  test("a name at the limit reads, and one character more rejects with E_LIMIT, on each element with a name", () => {
    const name = "n".repeat(MAX_CMMN_LABEL);
    expect(readCmmn(plan(`<planItem name="${name}" definitionRef="t"/><task id="t"/>`)).plan.children[0]!.name).toBe(name);
    const long = `${name}x`;
    const message = (line: number, what: string): string => `line ${line}: the name of the ${what} has 257 characters; the limit is 256`;
    expect(faultOf(plan(`<planItem name="${long}" definitionRef="t"/><task id="t"/>`))).toEqual({ code: "E_LIMIT", line: 4, column: 1, message: message(4, "planItem") });
    expect(faultOf(plan(`<planItem definitionRef="t"/><task id="t" name="${long}"/>`)).message).toBe(message(4, "task"));
    expect(faultOf(plan(TASKS, ` name="${long}"`)).message).toBe(message(3, "casePlanModel"));
    expect(faultOf(plan(TASKS).replace("Claim", long)).message).toBe(message(2, "case"));
    expect(faultOf(plan(TASKS, "", `<caseFileModel><caseFileItem name="${long}"/></caseFileModel>`)).message).toBe(message(3, "caseFileItem"));
  });
});

describe("the CMMN mapper: sentries and arrows", () => {
  const SENTRY = `<planItem id="p1" definitionRef="t"/>\n<planItem id="p2" definitionRef="t">\n <entryCriterion id="e1" sentryRef="s1"/>\n</planItem>\n<task id="t"/>\n<sentry id="s1">\n<planItemOnPart sourceRef="p1"><standardEvent>complete</standardEvent></planItemOnPart>\n</sentry>`;

  test("each on part of the sentry of a criterion is one arrow from its source to the element with the criterion", () => {
    const model = readCmmn(plan(SENTRY));
    expect(model.arrows).toEqual([{ source: 1, target: 2, exit: false, event: "complete", condition: "", sentry: "s1", line: 6 }]);
  });

  test("an exit criterion, a case file item on part, an if part and a sentry with two on parts", () => {
    const file = `<caseFileModel><caseFileItem id="f"/></caseFileModel>\n`;
    const body = `<planItem id="p1" definitionRef="t"/>\n<planItem id="p2" definitionRef="t">\n<exitCriterion sentryRef="s1"/>\n</planItem>\n<task id="t"/>\n<sentry id="s1">\n<caseFileItemOnPart sourceRef="f"><standardEvent>\n  update </standardEvent></caseFileItemOnPart>\n<planItemOnPart sourceRef="p1"/>\n<ifPart><condition><![CDATA[amount   >\n 100]]></condition></ifPart>\n</sentry>`;
    const model = readCmmn(plan(body, "", file));
    expect(model.arrows).toEqual([
      { source: 1, target: 3, exit: true, event: "update", condition: "amount > 100", sentry: "s1", line: 7 },
      { source: 2, target: 3, exit: true, event: "", condition: "amount > 100", sentry: "s1", line: 7 },
    ]);
  });

  test("a criterion of a sentry with no on part is one arrow with no source", () => {
    const body = `<planItem id="p" definitionRef="t"><entryCriterion sentryRef="s"/></planItem><task id="t"/><sentry><ifPart/></sentry><sentry id="s"><ifPart><condition>ready</condition></ifPart></sentry>`;
    expect(readCmmn(plan(body)).arrows).toEqual([{ target: 1, exit: false, event: "", condition: "ready", sentry: "s", line: 4 }]);
  });

  test("the case plan model holds exit criteria, and its arrows come first", () => {
    const body = `<planItem id="p1" definitionRef="t"><entryCriterion sentryRef="s"/></planItem><task id="t"/>\n<exitCriterion sentryRef="s"/>\n<entryCriterion sentryRef="nothing"/>\n<sentry id="s"><planItemOnPart sourceRef="p1"><standardEvent>exit</standardEvent></planItemOnPart></sentry>`;
    const model = readCmmn(plan(body));
    expect(model.arrows.map((arrow) => [arrow.source, arrow.target, arrow.exit, arrow.line])).toEqual([[1, 0, true, 5], [1, 1, false, 4]]);
    expect(model.warnings).toEqual(["line 6: the engine does not draw the element entryCriterion (1 in the case)"]);
  });

  test("an exit criterion in a stage element is not a criterion of the stage", () => {
    const body = `<planItem id="p" definitionRef="s"/><stage id="s"><planItem definitionRef="t"/><exitCriterion sentryRef="nothing"/></stage><task id="t"/>`;
    const model = readCmmn(plan(body));
    expect(model.arrows).toEqual([]);
    expect(model.warnings).toEqual(["line 4: the engine does not draw the element exitCriterion (1 in the case)"]);
  });

  test("an arrow starts at a stage and ends at a stage through the plan items of the stages", () => {
    const body = `<planItem id="a" definitionRef="sa"/><planItem id="b" definitionRef="sb"><entryCriterion sentryRef="s"/></planItem>\n<stage id="sa"><planItem id="in" definitionRef="t"/></stage><stage id="sb"><planItem definitionRef="t"/></stage><task id="t"/><sentry id="s"><planItemOnPart sourceRef="a"/><planItemOnPart sourceRef="in"/></sentry>`;
    expect(readCmmn(plan(body)).arrows.map((arrow) => [arrow.source, arrow.target])).toEqual([[1, 3], [2, 3]]);
  });

  test("a criterion with no sentryRef, and one that names no sentry, reject at the criterion", () => {
    const item = (criterion: string): string => plan(`<planItem id="p" definitionRef="t">\n  ${criterion}\n</planItem><task id="t"/><sentry id="s"/>`);
    expect(faultOf(item(`<entryCriterion/>`))).toEqual({ code: "E_INPUT", line: 5, column: 3, message: "line 5: the entryCriterion has no sentryRef" });
    expect(faultOf(item(`<exitCriterion sentryRef="t"/>`))).toEqual({ code: "E_INPUT", line: 5, column: 3, message: `line 5: the sentryRef "t" of the exitCriterion names no sentry of the case` });
    expect(faultOf(plan(`${TASKS}\n<exitCriterion sentryRef="p1"/>`)).message).toBe(`line 8: the sentryRef "p1" of the exitCriterion names no sentry of the case`);
    expect(faultOf(plan(`${TASKS}\n<exitCriterion/>`)).message).toBe(`line 8: the exitCriterion has no sentryRef`);
  });

  test("an on part with no sourceRef, and one that names no element of its kind, reject at the on part, also in a sentry with no criterion", () => {
    const file = `<caseFileModel><caseFileItem id="f"/></caseFileModel>\n`;
    const sentry = (part: string): string => plan(`<planItem id="p" definitionRef="t"/><task id="t"/>\n<sentry id="s">\n ${part}\n</sentry>`, "", file);
    expect(faultOf(sentry(`<planItemOnPart/>`))).toEqual({ code: "E_INPUT", line: 7, column: 2, message: "line 7: the planItemOnPart has no sourceRef" });
    expect(faultOf(sentry(`<caseFileItemOnPart/>`)).message).toBe("line 7: the caseFileItemOnPart has no sourceRef");
    expect(faultOf(sentry(`<planItemOnPart sourceRef="f"/>`))).toEqual({ code: "E_INPUT", line: 7, column: 2, message: `line 7: the sourceRef "f" of the planItemOnPart names no plan item of the case` });
    expect(faultOf(sentry(`<planItemOnPart sourceRef="t"/>`)).message).toBe(`line 7: the sourceRef "t" of the planItemOnPart names no plan item of the case`);
    expect(faultOf(sentry(`<caseFileItemOnPart sourceRef="p"/>`))).toEqual({ code: "E_INPUT", line: 7, column: 2, message: `line 7: the sourceRef "p" of the caseFileItemOnPart names no case file item of the case` });
    expect(readCmmn(sentry(`<planItemOnPart sourceRef="p"/><caseFileItemOnPart sourceRef="f"/>`)).arrows).toEqual([]);
  });

  test("an exitCriterionRef must name an exit criterion of the case", () => {
    const body = (ref: string): string =>
      `<planItem id="p" definitionRef="t"><entryCriterion id="en" sentryRef="s"/><exitCriterion id="ex" sentryRef="s"/></planItem><task id="t"/>\n<exitCriterion id="rootEx" sentryRef="s"/>\n<sentry id="s">\n <planItemOnPart sourceRef="p" exitCriterionRef="${ref}"/></sentry>`;
    expect(readCmmn(plan(body("ex"))).arrows).toHaveLength(3);
    expect(readCmmn(plan(body("rootEx"))).arrows).toHaveLength(3);
    for (const ref of ["en", "s", "p", "none"]) {
      expect(faultOf(plan(body(ref)))).toEqual({ code: "E_INPUT", line: 7, column: 2, message: `line 7: the exitCriterionRef "${ref}" of the planItemOnPart names no exit criterion of the case` });
    }
  });

  test("a sentry with two if parts rejects at the second", () => {
    expect(faultOf(plan(`${TASKS}\n<sentry><ifPart/>\n  <ifPart/></sentry>`))).toEqual({ code: "E_INPUT", line: 9, column: 3, message: "line 9: the sentry has two ifPart elements" });
  });

  test("an on part whose source is not in the drawing gives no arrow, and one warning counts such on parts", () => {
    const body = `<planItem id="p" definitionRef="t">\n<entryCriterion sentryRef="s"/>\n<exitCriterion sentryRef="s"/></planItem><task id="t"/>\n<stage id="hidden"><planItem id="h" definitionRef="t"/></stage>\n<sentry id="s"><planItemOnPart sourceRef="h"/><planItemOnPart sourceRef="p"/></sentry>`;
    const model = readCmmn(plan(body));
    expect(model.arrows.map((arrow) => [arrow.source, arrow.target, arrow.exit])).toEqual([[1, 1, false], [1, 1, true]]);
    expect(model.warnings).toEqual([
      "line 5: the engine does not draw an on part whose source is not in the drawing (2 in the case)",
      "line 7: the engine does not draw a stage that no plan item names (1 in the case)",
    ]);
  });

  test("a criterion of a plan item that is not in the drawing gives no arrow and no warning", () => {
    const body = `<planItem id="p" definitionRef="t"/><task id="t"/><stage id="hidden"><planItem id="h" definitionRef="t"><entryCriterion sentryRef="s"/></planItem></stage><sentry id="s"><planItemOnPart sourceRef="p"/></sentry>`;
    const model = readCmmn(plan(body));
    expect(model.arrows).toEqual([]);
    expect(model.warnings).toEqual(["line 4: the engine does not draw a stage that no plan item names (1 in the case)"]);
  });

  test("an event and a condition at the limit read, and one character more rejects with E_LIMIT", () => {
    const text = "e".repeat(MAX_CMMN_LABEL);
    const body = (event: string, condition: string): string =>
      `<planItem id="p" definitionRef="t"><entryCriterion sentryRef="s"/></planItem><task id="t"/>\n<sentry id="s">\n <planItemOnPart sourceRef="p">\n  <standardEvent> ${event} </standardEvent></planItemOnPart>\n<ifPart>\n   <condition>${condition}</condition></ifPart></sentry>`;
    expect(readCmmn(plan(body(text, text))).arrows[0]).toMatchObject({ event: text, condition: text });
    expect(faultOf(plan(body(`${text}x`, "")))).toEqual({ code: "E_LIMIT", line: 7, column: 3, message: "line 7: the event of the sentry has 257 characters; the limit is 256" });
    expect(faultOf(plan(body("", `${text}x`)))).toEqual({ code: "E_LIMIT", line: 9, column: 4, message: "line 9: the condition of the sentry has 257 characters; the limit is 256" });
  });

  test("the mapper reads the first standardEvent and the first condition, and only in the namespace of CMMN", () => {
    const body = `<planItem id="p" definitionRef="t"><entryCriterion sentryRef="s"/></planItem><task id="t"/><sentry id="s" xmlns:o="urn:o"><planItemOnPart sourceRef="p"><o:standardEvent>other</o:standardEvent><standardEvent>one</standardEvent><standardEvent>two</standardEvent></planItemOnPart><o:ifPart><condition>no</condition></o:ifPart><ifPart><o:condition>other</o:condition><condition>first</condition><condition>second</condition></ifPart></sentry>`;
    expect(readCmmn(plan(body)).arrows[0]).toMatchObject({ event: "one", condition: "first" });
  });
});

describe("the CMMN mapper: markers", () => {
  const marks = (item: CmmnItem): boolean[] => [item.required, item.repetition, item.manualActivation, item.autoComplete];

  test("each rule of the item control of a plan item sets its marker", () => {
    const control = (rules: string): CmmnItem => readCmmn(plan(`<planItem definitionRef="t"><itemControl>${rules}</itemControl></planItem><task id="t"/>`)).plan.children[0]!;
    expect(marks(control(""))).toEqual([false, false, false, false]);
    expect(marks(control("<requiredRule/>"))).toEqual([true, false, false, false]);
    expect(marks(control("<repetitionRule><condition>run()</condition></repetitionRule>"))).toEqual([false, true, false, false]);
    expect(marks(control("<manualActivationRule/>"))).toEqual([false, false, true, false]);
    expect(marks(control("<requiredRule/><repetitionRule/><manualActivationRule/>"))).toEqual([true, true, true, false]);
  });

  test("the default control of the definition applies only when the plan item has no item control", () => {
    const body = (control: string): string => `<planItem definitionRef="t">${control}</planItem><task id="t"><defaultControl><requiredRule/></defaultControl></task>`;
    expect(marks(readCmmn(plan(body(""))).plan.children[0]!)).toEqual([true, false, false, false]);
    expect(marks(readCmmn(plan(body("<itemControl><repetitionRule/></itemControl>"))).plan.children[0]!)).toEqual([false, true, false, false]);
    expect(marks(readCmmn(plan(body("<itemControl/>"))).plan.children[0]!)).toEqual([false, false, false, false]);
  });

  test("a rule in another namespace or outside a control sets no marker", () => {
    const body = `<planItem definitionRef="t" xmlns:o="urn:o"><requiredRule/><o:itemControl><requiredRule/></o:itemControl><itemControl><o:requiredRule/><x><repetitionRule/></x></itemControl></planItem><task id="t"><requiredRule/></task>`;
    expect(marks(readCmmn(plan(body)).plan.children[0]!)).toEqual([false, false, false, false]);
  });

  test("the attribute autoComplete sets the marker of a stage and of the case plan model", () => {
    const stage = (value: string): string => plan(`<planItem definitionRef="s"/>\n <stage id="s" ${value}/>`);
    expect(marks(readCmmn(stage(`autoComplete="true"`)).plan.children[0]!)).toEqual([false, false, false, true]);
    expect(readCmmn(stage(`autoComplete="1"`)).plan.children[0]!.autoComplete).toBe(true);
    expect(readCmmn(stage(`autoComplete="false"`)).plan.children[0]!.autoComplete).toBe(false);
    expect(readCmmn(stage(`autoComplete="0"`)).plan.children[0]!.autoComplete).toBe(false);
    expect(readCmmn(stage("")).plan.children[0]!.autoComplete).toBe(false);
    expect(readCmmn(plan(TASKS, ` autoComplete="true"`)).plan.autoComplete).toBe(true);
    expect(readCmmn(plan(TASKS)).plan.autoComplete).toBe(false);
    expect(faultOf(stage(`autoComplete="yes"`))).toEqual({ code: "E_INPUT", line: 5, column: 2, message: `line 5: the autoComplete "yes" of the stage is not true, false, 1 or 0` });
    expect(faultOf(plan(TASKS, ` autoComplete=""`)).message).toBe(`line 3: the autoComplete "" of the casePlanModel is not true, false, 1 or 0`);
  });

  test("the attribute autoComplete of a stage that is not in the drawing has its check also", () => {
    expect(faultOf(plan(`${TASKS}\n<stage autoComplete="no"/>`)).message).toBe(`line 8: the autoComplete "no" of the stage is not true, false, 1 or 0`);
  });

  test("the attribute autoComplete of a task sets no marker", () => {
    expect(readCmmn(plan(`<planItem definitionRef="t"/><task id="t" autoComplete="true"/>`)).plan.children[0]!.autoComplete).toBe(false);
  });
});

describe("the CMMN mapper: elements with no drawing", () => {
  test("documentation, extensionElements and defaultControl give no warning", () => {
    const body = `${TASKS}<documentation>text</documentation><extensionElements><x xmlns="urn:tool"/></extensionElements><defaultControl/>`;
    expect(readCmmn(plan(body)).warnings).toEqual([]);
  });

  test("each other kind of element gives one warning with the count and the first line, in the order of the file", () => {
    const body = `${TASKS}\n<planningTable/>\n<t:shape xmlns:t="urn:tool"/>\n<stage id="s"><planningTable/><planItem definitionRef="t1"/></stage><planItem definitionRef="s"/>\n<documentation xmlns="urn:tool"/>`;
    expect(readCmmn(plan(body)).warnings).toEqual([
      "line 8: the engine does not draw the element planningTable (2 in the case)",
      "line 9: the engine does not draw the element shape (1 in the case)",
      "line 11: the engine does not draw the element documentation (1 in the case)",
    ]);
  });

  test("the mapper reads no child of a task, so a plan item or a sentry inside a task is not read", () => {
    const body = `<planItem id="p" definitionRef="t"/><humanTask id="t"><planItem id="q"/><sentry id="p"/><planningTable/><stage id="t"/></humanTask>`;
    const model = readCmmn(plan(body));
    expect(flat(model.plan).map((item) => item.id)).toEqual(["cpm", "p"]);
    expect(model.warnings).toEqual([]);
  });

  test("the warnings of the XML reader come first", () => {
    const source = `<?xml version="1.0" encoding="latin1"?>\n${plan(`${TASKS}<planningTable/>`)}`;
    const warnings = readCmmn(source).warnings;
    expect(warnings).toHaveLength(2);
    expect(warnings[1]).toBe("line 8: the engine does not draw the element planningTable (1 in the case)");
  });
});

describe("the CMMN mapper: an empty reference and an element of another namespace", () => {
  test("an empty reference names no element, also when an element of the kind has no id", () => {
    const file = `<caseFileModel><caseFileItem/></caseFileModel>`;
    const body = (extra: string): string => `<planItem definitionRef="t"><exitCriterion sentryRef="s"/></planItem><task id="t"/><task/><sentry id="s"/><sentry/>${extra}`;
    expect(readCmmn(plan(body(""), "", file)).arrows).toHaveLength(1);
    const messages = [`<planItem definitionRef=""/>`, `<exitCriterion sentryRef=""/>`, `<sentry><planItemOnPart sourceRef=""/></sentry>`, `<sentry><caseFileItemOnPart sourceRef=""/></sentry>`, `<sentry><planItemOnPart sourceRef="p" exitCriterionRef=""/></sentry><planItem id="p" definitionRef="t"/>`].map(
      (extra) => faultOf(plan(body(extra), "", file)).message,
    );
    expect(messages).toEqual([
      `line 4: the definitionRef "" of the plan item names no definition of the case`,
      `line 4: the sentryRef "" of the exitCriterion names no sentry of the case`,
      `line 4: the sourceRef "" of the planItemOnPart names no plan item of the case`,
      `line 4: the sourceRef "" of the caseFileItemOnPart names no case file item of the case`,
      `line 4: the exitCriterionRef "" of the planItemOnPart names no exit criterion of the case`,
    ]);
  });

  test("an element of another namespace in a stage is not read, and the same name in two namespaces gives two warnings", () => {
    const body = `${TASKS}\n<o:planItem id="p1" xmlns:o="urn:o"/><o:sentry id="p2" xmlns:o="urn:o"><ifPart/><ifPart/></o:sentry><o:stage id="t1" autoComplete="no" xmlns:o="urn:o"/><o:task id="t2" xmlns:o="urn:o"/><o:exitCriterion xmlns:o="urn:o"/>\n<planningTable/><o:planningTable xmlns:o="urn:o"/><o:planItem xmlns:o="urn:o"/>`;
    const model = readCmmn(plan(body));
    expect(flat(model.plan).map((item) => item.id)).toEqual(["cpm", "p1", "p2"]);
    expect(model.warnings).toEqual([
      "line 8: the engine does not draw the element planItem (2 in the case)",
      "line 8: the engine does not draw the element sentry (1 in the case)",
      "line 8: the engine does not draw the element stage (1 in the case)",
      "line 8: the engine does not draw the element task (1 in the case)",
      "line 8: the engine does not draw the element exitCriterion (1 in the case)",
      "line 9: the engine does not draw the element planningTable (1 in the case)",
      "line 9: the engine does not draw the element planningTable (1 in the case)",
    ]);
  });
});

describe("the CMMN mapper: a criterion and an on part of another namespace", () => {
  test("a criterion and an on part of another namespace are not read", () => {
    const body = `<planItem id="p" definitionRef="t" xmlns:o="urn:o"><o:entryCriterion/><o:exitCriterion/><entryCriterion sentryRef="s"/></planItem><task id="t"/><sentry id="s" xmlns:o="urn:o"><o:caseFileItemOnPart/><o:planItemOnPart/><planItemOnPart sourceRef="p"/></sentry>`;
    const model = readCmmn(plan(body));
    expect(model.arrows.map((arrow) => [arrow.source, arrow.target, arrow.exit])).toEqual([[1, 1, false]]);
    expect(model.warnings).toEqual([]);
  });
});

describe("the CMMN mapper: limits", () => {
  const items = (count: number): string => `<task id="t"/>\n${`<planItem definitionRef="t"/>`.repeat(count)}`;

  test("a case at the limit of items reads, and one item more rejects with E_LIMIT at that item", () => {
    expect(readCmmn(plan(items(MAX_CMMN_ITEMS))).plan.children).toHaveLength(MAX_CMMN_ITEMS);
    expect(faultOf(plan(items(MAX_CMMN_ITEMS + 1)))).toEqual({ code: "E_LIMIT", line: 5, column: 1 + 29 * MAX_CMMN_ITEMS, message: "line 5: the case holds more than 500 items" });
  });

  test("a case file item and a plan item of a stage that is not in the drawing count as items", () => {
    const file = `<caseFileModel><caseFileItem/></caseFileModel>`;
    expect(faultOf(plan(items(MAX_CMMN_ITEMS), "", file)).message).toBe("line 5: the case holds more than 500 items");
    const hidden = `${items(MAX_CMMN_ITEMS - 1)}\n<stage><planItem definitionRef="t"/>\n<planItem definitionRef="t"/></stage>`;
    expect(faultOf(plan(hidden)).message).toBe("line 7: the case holds more than 500 items");
    expect(faultOf(plan("", "", `<caseFileModel>\n${"<caseFileItem/>".repeat(MAX_CMMN_ITEMS + 1)}</caseFileModel>`))).toEqual({ code: "E_LIMIT", line: 4, column: 1 + 15 * MAX_CMMN_ITEMS, message: "line 4: the case holds more than 500 items" });
  });

  test("a case at the limit of arrows reads, and one arrow more rejects with E_LIMIT at the criterion", () => {
    // Forty criteria name one sentry with twenty-five on parts: 1000 arrows.
    const body = (extra: string): string =>
      `<planItem id="a" definitionRef="t"/><task id="t"/><sentry id="s">${`<planItemOnPart sourceRef="a"/>`.repeat(25)}</sentry><sentry id="none"/>\n<planItem definitionRef="t">${`<entryCriterion sentryRef="s"/>`.repeat(40)}\n  ${extra}</planItem>`;
    expect(readCmmn(plan(body(""))).arrows).toHaveLength(MAX_CMMN_ARROWS);
    expect(faultOf(plan(body(`<exitCriterion sentryRef="none"/>`)))).toEqual({ code: "E_LIMIT", line: 6, column: 3, message: "line 6: the case holds more than 1000 arrows" });
    expect(faultOf(plan(body(`<exitCriterion sentryRef="s"/>`)))).toEqual({ code: "E_LIMIT", line: 6, column: 3, message: "line 6: the case holds more than 1000 arrows" });
  });

  test("an on part whose source is not in the drawing does not count as an arrow", () => {
    const body = `<planItem id="a" definitionRef="t"/><task id="t"/><stage><planItem id="h" definitionRef="t"/></stage><sentry id="s">${`<planItemOnPart sourceRef="h"/>`.repeat(30)}</sentry><planItem definitionRef="t">${`<entryCriterion sentryRef="s"/>`.repeat(40)}</planItem>`;
    const model = readCmmn(plan(body));
    expect(model.arrows).toEqual([]);
    expect(model.warnings[0]).toBe("line 4: the engine does not draw an on part whose source is not in the drawing (1200 in the case)");
  });
});
