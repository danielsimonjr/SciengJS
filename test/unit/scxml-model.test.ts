// The SCXML mapper: each element of the subset, each reference check, each rejection and each limit.
import { describe, expect, test } from "bun:test";
import {
  MAX_SCXML_ARROWS,
  MAX_SCXML_ID,
  MAX_SCXML_LABEL,
  MAX_SCXML_STATES,
  readScxml,
  SCXML_NAMESPACE,
  type ScxmlModel,
  type ScxmlState,
} from "../../src/scxml/model.ts";

const chart = (body: string, attributes = ""): string => `<scxml xmlns="${SCXML_NAMESPACE}"${attributes}>\n${body}\n</scxml>`;

/** The states of a model in document order. */
const flat = (states: ScxmlState[]): ScxmlState[] => states.flatMap((state) => [state, ...flat(state.children)]);
const byId = (model: ScxmlModel, id: string): ScxmlState => flat(model.states).find((state) => state.id === id)!;

interface Fault {
  code?: string;
  line?: number;
  column?: number;
  message?: string;
}

const faultOf = (source: string): Fault => {
  try {
    readScxml(source);
  } catch (error) {
    const fault = error as Fault;
    return { code: fault.code, line: fault.line, column: fault.column, message: fault.message };
  }
  return {};
};

describe("the SCXML mapper: the root", () => {
  test("the namespace is the one of the W3C", () => {
    expect(SCXML_NAMESPACE).toBe("http://www.w3.org/2005/07/scxml");
  });

  test("the root gives its name, and a chart with no name has an empty name", () => {
    expect(readScxml(chart(`<state id="a"/>`, ` name="Door"`)).name).toBe("Door");
    expect(readScxml(chart(`<state id="a"/>`)).name).toBe("");
  });

  test("a prefix on the elements changes nothing", () => {
    const model = readScxml(`<x:scxml xmlns:x="${SCXML_NAMESPACE}"><x:state id="a"><x:transition target="b"/></x:state><x:final id="b"/></x:scxml>`);
    expect(flat(model.states).map((state) => [state.id, state.kind])).toEqual([["a", "state"], ["b", "final"]]);
    expect(model.transitions).toEqual([{ source: 0, targets: [1], event: "", cond: "", line: 1 }]);
  });

  test("a root that is not scxml rejects at the root", () => {
    expect(faultOf(`<!-- c -->\n <machine xmlns="${SCXML_NAMESPACE}"><state id="a"/></machine>`)).toEqual({
      code: "E_INPUT",
      line: 2,
      column: 2,
      message: `line 2: the root element must be scxml in the namespace ${SCXML_NAMESPACE}`,
    });
  });

  test("a root in another namespace rejects, and a root with no namespace rejects", () => {
    expect(faultOf(`<scxml xmlns="${SCXML_NAMESPACE}/"><state id="a"/></scxml>`).code).toBe("E_INPUT");
    expect(faultOf(`<scxml><state id="a"/></scxml>`).message).toBe(`line 1: the root element must be scxml in the namespace ${SCXML_NAMESPACE}`);
  });

  test("a chart with no state rejects at the root", () => {
    expect(faultOf(chart(`<datamodel/>`))).toEqual({ code: "E_INPUT", line: 1, column: 1, message: "line 1: the chart holds no state" });
  });

  test("a state in another namespace is not a state", () => {
    expect(faultOf(chart(`<state xmlns="urn:other" id="a"/>`)).message).toBe("line 1: the chart holds no state");
  });

  test("an error of the XML reader passes through", () => {
    expect(faultOf(`<!DOCTYPE scxml>${chart(`<state id="a"/>`)}`)).toMatchObject({ code: "E_INPUT", line: 1, column: 1 });
  });
});

describe("the SCXML mapper: the states", () => {
  test("each kind of state is read in document order, with its key, its range and its line", () => {
    const model = readScxml(chart(`<state id="a">\n<state id="b"/>\n<parallel id="p">\n<state id="r"/>\n<history id="h"/>\n</parallel>\n<final id="f"/>\n</state>\n<final id="z"/>`));
    expect(flat(model.states).map((state) => [state.id, state.kind, state.key, state.last, state.line])).toEqual([
      ["a", "state", 0, 5, 2],
      ["b", "state", 1, 1, 3],
      ["p", "parallel", 2, 4, 4],
      ["r", "state", 3, 3, 5],
      ["h", "history", 4, 4, 6],
      ["f", "final", 5, 5, 8],
      ["z", "final", 6, 6, 10],
    ]);
    expect(model.states.map((state) => state.id)).toEqual(["a", "z"]);
    expect(byId(model, "a").children.map((state) => state.id)).toEqual(["b", "p", "f"]);
    expect(byId(model, "p").children.map((state) => state.id)).toEqual(["r", "h"]);
  });

  test("a state with no id is permitted and has an empty id", () => {
    const model = readScxml(chart(`<state/><state/>`));
    expect(model.states.map((state) => [state.id, state.key])).toEqual([["", 0], ["", 1]]);
  });

  test("a history state is shallow by default, and deep with the type deep", () => {
    const model = readScxml(chart(`<state id="a"><history id="h1"/><history id="h2" type="shallow"/><history id="h3" type="deep"/><state id="b"/></state>`));
    expect([byId(model, "h1").deep, byId(model, "h2").deep, byId(model, "h3").deep, byId(model, "b").deep]).toEqual([false, false, true, false]);
  });

  test("a type of a history that is not shallow or deep rejects", () => {
    expect(faultOf(chart(`<state id="a"><history id="h" type="Deep"/></state>`))).toEqual({
      code: "E_INPUT",
      line: 2,
      column: 15,
      message: `line 2: the type "Deep" of the history is not shallow or deep`,
    });
  });

  test("onentry and onexit set the markers of their state only", () => {
    const model = readScxml(chart(`<state id="a"><onentry><log expr="1"/></onentry><state id="b"><onexit/></state></state><final id="f"><onentry/><onexit/></final><parallel id="p"><onentry/></parallel>`));
    expect(flat(model.states).map((state) => [state.id, state.entry, state.exit])).toEqual([
      ["a", true, false],
      ["b", false, true],
      ["f", true, true],
      ["p", true, false],
    ]);
  });

  test("the content of the elements with no shape is not read", () => {
    const body = `<state id="a"><onentry><state id="ghost"/><transition target="nowhere"/></onentry><onexit><final id="g2"/></onexit><invoke><state id="g3"/></invoke><datamodel><state id="g4"/></datamodel></state><script><state id="g5"/></script><final id="f"><donedata><state id="g6"/></donedata></final>`;
    const model = readScxml(chart(body));
    expect(flat(model.states).map((state) => state.id)).toEqual(["a", "f"]);
    expect(model.transitions).toEqual([]);
    expect(model.warnings).toEqual(["the reader ignores onentry content (1 in the file)", "the reader ignores datamodel (1 in the file)", "the reader ignores script without execution (1 in the file)"]);
  });

  test("an element that the mapper does not draw gives one warning for its kind, with the count and the first line", () => {
    const source = chart(`<state id="a">\n<note/>\n<note/>\n<x:pos xmlns:x="urn:x"/>\n</state>\n<note/>\n<history id="h"/>\n<final id="f"><state id="in"/><transition target="a"/></final>\n<parallel id="p"><final id="pf"/><initial/></parallel>`);
    expect(faultOf(source)).toEqual({});
    const model = readScxml(source);
    expect(model.warnings).toEqual([
      "line 3: the engine does not draw the element note (3 in the chart)",
      "line 5: the engine does not draw the element pos (1 in the chart)",
      "line 8: the engine does not draw the element history (1 in the chart)",
      "line 9: the engine does not draw the element state (1 in the chart)",
      "line 9: the engine does not draw the element transition (1 in the chart)",
      "line 10: the engine does not draw the element final (1 in the chart)",
      "line 10: the engine does not draw the element initial (1 in the chart)",
    ]);
    expect(flat(model.states).map((state) => state.id)).toEqual(["a", "f", "p"]);
  });

  test("an element of another namespace with the name of a state is not a state", () => {
    const model = readScxml(chart(`<state id="a"><state xmlns="urn:other" id="b"/></state>`));
    expect(flat(model.states).map((state) => state.id)).toEqual(["a"]);
    expect(model.warnings).toEqual(["line 2: the engine does not draw the element state (1 in the chart)"]);
  });

  test("a history state holds no state, and a transition of the root is not read", () => {
    const source = chart(`<state id="a"><history id="h"><state id="in"/></history></state><transition target="a"/>`);
    expect(faultOf(source)).toEqual({});
    const model = readScxml(source);
    expect(flat(model.states).map((state) => state.id)).toEqual(["a", "h"]);
    expect(model.transitions).toEqual([]);
    expect(model.warnings).toHaveLength(2);
  });

  test("the warnings of the XML reader come first", () => {
    const model = readScxml(`<?xml version="1.0" encoding="latin1"?>${chart(`<state id="a"/><note/>`)}`);
    expect(model.warnings).toHaveLength(2);
    expect(model.warnings[1]).toBe("line 2: the engine does not draw the element note (1 in the chart)");
  });

  test("an id that two states share rejects at the second state", () => {
    expect(faultOf(chart(`<state id="a"/>\n<state id="b"><final id="a"/></state>`))).toEqual({
      code: "E_INPUT",
      line: 3,
      column: 15,
      message: `line 3: the id "a" is on two states of the chart`,
    });
  });

  test("an empty id and an id with a blank reject", () => {
    expect(faultOf(chart(`<state id=""/>`))).toEqual({ code: "E_INPUT", line: 2, column: 1, message: "line 2: the id of the state is empty" });
    for (const id of ["a b", " a", "a&#9;b", "a&#10;b", "a&#13;b"]) {
      expect(faultOf(chart(`<final id="${id}"/>`)).message).toBe("line 2: the id of the final holds a blank");
    }
  });

  test("an id of the maximum length is permitted, and a longer id rejects with E_LIMIT", () => {
    expect(MAX_SCXML_ID).toBe(256);
    const id = "i".repeat(MAX_SCXML_ID);
    expect(faultOf(chart(`<state id="${id}"/>`))).toEqual({});
    expect(readScxml(chart(`<state id="${id}"/>`)).states[0]!.id).toBe(id);
    expect(faultOf(chart(`<state id="a"/><state id="${id}i"/>`))).toEqual({
      code: "E_LIMIT",
      line: 2,
      column: 16,
      message: `line 2: the id of the state has 257 characters; the limit is ${MAX_SCXML_ID}`,
    });
  });

  test("the state limit permits 500 states and rejects the next state with E_LIMIT", () => {
    expect(MAX_SCXML_STATES).toBe(500);
    const states = (count: number): string => Array.from({ length: count }, (_, index) => `<state id="s${index}"/>`).join("\n");
    expect(flat(readScxml(chart(states(MAX_SCXML_STATES))).states)).toHaveLength(MAX_SCXML_STATES);
    expect(faultOf(chart(states(MAX_SCXML_STATES + 1)))).toEqual({
      code: "E_LIMIT",
      line: 502,
      column: 1,
      message: `line 502: the chart holds more than ${MAX_SCXML_STATES} states`,
    });
  });

  test("the state limit counts each kind of state at each depth", () => {
    const filler = Array.from({ length: MAX_SCXML_STATES - 4 }, () => "<state/>").join("");
    const body = `<state id="a"><parallel id="p"><history id="h"/></parallel><final id="f"/></state>${filler}`;
    expect(flat(readScxml(chart(body)).states)).toHaveLength(MAX_SCXML_STATES);
    expect(faultOf(chart(`${body}<final/>`)).code).toBe("E_LIMIT");
    expect(faultOf(chart(`<state>${body}</state>`)).message).toBe(`line 2: the chart holds more than ${MAX_SCXML_STATES} states`);
  });
});

describe("the SCXML mapper: the transitions", () => {
  test("a transition has its source, its targets, its event, its condition and its line", () => {
    const model = readScxml(chart(`<state id="a">\n<transition event="go" cond="x > 1" target="b"/>\n</state>\n<state id="b">\n<transition event="back" target="a"/>\n<transition cond="done" target="b"/></state>`));
    expect(model.transitions).toEqual([
      { source: 0, targets: [1], event: "go", cond: "x > 1", line: 3 },
      { source: 1, targets: [0], event: "back", cond: "", line: 6 },
      { source: 1, targets: [1], event: "", cond: "done", line: 7 },
    ]);
  });

  test("a target list gives each target in its order, and a target can come later in the file", () => {
    const model = readScxml(chart(`<state id="a"><transition target="c  b&#9;d&#10;c"/></state><state id="b"/><parallel id="c"/><final id="d"/>`));
    expect(model.transitions[0]!.targets).toEqual([2, 1, 3, 2]);
  });

  test("a transition with no target has an empty target list", () => {
    const model = readScxml(chart(`<state id="a"><transition event="tick"/></state>`));
    expect(model.transitions).toEqual([{ source: 0, targets: [], event: "tick", cond: "", line: 2 }]);
  });

  test("a transition of a compound state, of a parallel and of a history is read, in document order", () => {
    const model = readScxml(chart(`<parallel id="p"><state id="a"><state id="b"><transition event="1" target="a"/></state><transition event="2" target="h"/><history id="h"><transition target="b"/></history></state><transition event="3" target="p"/></parallel>`));
    expect(model.transitions.map((transition) => [transition.source, transition.targets, transition.event])).toEqual([
      [2, [1], "1"],
      [1, [3], "2"],
      [3, [2], ""],
      [0, [0], "3"],
    ]);
  });

  test("the type of a transition is kept when the file gives it", () => {
    const source = chart(`<state id="a"><transition target="a" type="internal"/><transition target="a" type="external"/><transition target="a"/></state>`);
    expect(faultOf(source)).toEqual({});
    const model = readScxml(source);
    expect(model.transitions.map((transition) => transition.type)).toEqual(["internal", "external", undefined]);
  });

  test("a type that is not internal or external rejects at the transition", () => {
    expect(faultOf(chart(`<state id="a">\n  <transition target="a" type="local"/></state>`))).toEqual({
      code: "E_INPUT",
      line: 3,
      column: 3,
      message: `line 3: the type "local" of the transition is not internal or external`,
    });
  });

  test("a target that names no state rejects with the line of the transition", () => {
    expect(faultOf(chart(`<state id="a">\n <transition event="go"\n   target="a nowhere"/>\n</state>`))).toEqual({
      code: "E_INPUT",
      line: 3,
      column: 2,
      message: `line 3: the target "nowhere" of the transition names no state of the chart`,
    });
  });

  test("an id of an element that is not a state is no target", () => {
    expect(faultOf(chart(`<state id="a"><transition target="d"/><datamodel><data id="d"/></datamodel><onentry id="d"/></state>`)).message).toBe(
      `line 2: the target "d" of the transition names no state of the chart`,
    );
  });

  test("a target compares the whole id, with its case", () => {
    expect(faultOf(chart(`<state id="ab"><transition target="a"/></state>`)).code).toBe("E_INPUT");
    expect(faultOf(chart(`<state id="a"><transition target="A"/></state>`)).code).toBe("E_INPUT");
    expect(faultOf(chart(`<state id="toString"><transition target="constructor"/></state>`)).message).toBe(
      `line 2: the target "constructor" of the transition names no state of the chart`,
    );
  });

  test("a target with no id in it rejects", () => {
    for (const target of ["", " ", "&#9;&#10;"]) {
      expect(faultOf(chart(`<state id="a"><transition target="${target}"/></state>`))).toEqual({
        code: "E_INPUT",
        line: 2,
        column: 15,
        message: "line 2: the target of the transition holds no id",
      });
    }
  });

  test("a long name in a message is cut", () => {
    const name = "n".repeat(60);
    expect(faultOf(chart(`<state id="a"><transition target="${name}"/></state>`)).message).toBe(
      `line 2: the target "${"n".repeat(40)}..." of the transition names no state of the chart`,
    );
  });

  test("an event and a condition of the maximum length are permitted, and a longer one rejects with E_LIMIT", () => {
    expect(MAX_SCXML_LABEL).toBe(256);
    const text = "e".repeat(MAX_SCXML_LABEL);
    expect(faultOf(chart(`<state id="a"><transition event="${text}" cond="${text}"/></state>`))).toEqual({});
    const model = readScxml(chart(`<state id="a"><transition event="${text}" cond="${text}"/></state>`));
    expect([model.transitions[0]!.event.length, model.transitions[0]!.cond.length]).toEqual([256, 256]);
    expect(faultOf(chart(`<state id="a">\n<transition event="${text}e"/></state>`))).toEqual({
      code: "E_LIMIT",
      line: 3,
      column: 1,
      message: `line 3: the event of the transition has 257 characters; the limit is ${MAX_SCXML_LABEL}`,
    });
    expect(faultOf(chart(`<state id="a"><transition cond="${text}e"/></state>`)).message).toBe(`line 2: the cond of the transition has 257 characters; the limit is ${MAX_SCXML_LABEL}`);
  });

  test("the text of a condition and of a script is data: the model is the same for each text", () => {
    const withText = (cond: string, script: string): string =>
      chart(`<state id="a"><onentry><script>${script}</script><assign location="x" expr="${cond}"/></onentry><transition event="go" cond="${cond}" target="b"/></state><state id="b"/>`);
    const plain = readScxml(withText("x", "y"));
    const hostile = readScxml(withText("process.exit(1)", "while (true) {} throw new Error('ran')"));
    expect(hostile.transitions[0]!.cond).toBe("process.exit(1)");
    expect({ ...hostile, transitions: [] }).toEqual({ ...plain, transitions: [] });
    expect(JSON.stringify(hostile)).not.toContain("while");
  });
});

describe("the SCXML mapper: the initial states", () => {
  test("the initial of the chart is the initial attribute, or the first state of the root", () => {
    expect(readScxml(chart(`<state id="a"/><state id="b"/>`, ` initial="b"`)).initial).toEqual([1]);
    expect(readScxml(chart(`<datamodel/><state id="a"/><state id="b"/>`)).initial).toEqual([0]);
    expect(readScxml(chart(`<state id="a"><state id="deep"/></state><parallel id="p"><state id="r"/></parallel>`, ` initial="deep r"`)).initial).toEqual([1, 3]);
  });

  test("an initial of the chart that names no state rejects at the root", () => {
    expect(faultOf(chart(`<state id="a"/>`, ` initial="b"`))).toEqual({
      code: "E_INPUT",
      line: 1,
      column: 1,
      message: `line 1: the initial "b" of the scxml names no state of the chart`,
    });
    expect(faultOf(chart(`<state id="a"/>`, ` initial=" "`)).message).toBe("line 1: the initial of the scxml holds no id");
  });

  test("the initial of a compound state comes from the attribute", () => {
    const model = readScxml(chart(`<state id="a" initial="c d"><state id="b"/><state id="c"><state id="d"/></state></state>`));
    expect(byId(model, "a").initial).toEqual([2, 3]);
  });

  test("the initial of a compound state comes from the initial child", () => {
    const model = readScxml(chart(`<state id="a"><state id="b"/><initial><transition target="c b"/></initial><state id="c"/></state>`));
    expect(byId(model, "a").initial).toEqual([2, 1]);
    expect(model.transitions).toEqual([]);
  });

  test("with neither, the initial is the first child that is a state, a parallel or a final", () => {
    const model = readScxml(chart(`<state id="a"><history id="h"/><onentry/><state id="b"/><state id="c"/></state><state id="p"><parallel id="q"/><state id="r"/></state><state id="f"><final id="g"/></state>`));
    expect([byId(model, "a").initial, byId(model, "p").initial, byId(model, "f").initial]).toEqual([[2], [5], [8]]);
  });

  test("a state with no child state, a state with history children only, a parallel, a final and a history have no initial", () => {
    const model = readScxml(chart(`<state id="a"/><state id="b"><history id="h"/></state><parallel id="p"><state id="r"/></parallel><final id="f"/>`));
    expect(flat(model.states).map((state) => state.initial)).toEqual([[], [], [], [], [], []]);
  });

  test("the initial attribute of a parallel is not read", () => {
    const model = readScxml(chart(`<parallel id="p" initial="nowhere"><state id="r"/></parallel>`));
    expect(byId(model, "p").initial).toEqual([]);
    expect(faultOf(chart(`<parallel id="p" initial=""><state id="r"/></parallel>`)).code).toBeUndefined();
  });

  test("an initial of a state that names no state rejects at the element that names it", () => {
    expect(faultOf(chart(`<state id="a" initial="x"><state id="b"/></state>`))).toEqual({
      code: "E_INPUT",
      line: 2,
      column: 1,
      message: `line 2: the initial "x" of the state names no state of the chart`,
    });
    expect(faultOf(chart(`<state id="a"><state id="b"/>\n<initial>\n <transition target="x"/></initial></state>`))).toEqual({
      code: "E_INPUT",
      line: 4,
      column: 2,
      message: `line 4: the initial "x" of the state names no state of the chart`,
    });
    expect(faultOf(chart(`<state id="a" initial=""><state id="b"/></state>`)).message).toBe("line 2: the initial of the state holds no id");
  });

  test("an initial that names a state outside its state rejects", () => {
    const outside = `line 2: the initial "c" of the state names a state that is not inside the state`;
    expect(faultOf(chart(`<state id="a" initial="c"><state id="b"/></state><state id="c"/>`))).toEqual({ code: "E_INPUT", line: 2, column: 1, message: outside });
    expect(faultOf(chart(`<state id="c"/><state id="a" initial="c"><state id="b"/></state>`)).message).toBe(outside);
    expect(faultOf(chart(`<state id="c" initial="c"><state id="b"/></state>`)).message).toBe(outside);
    expect(faultOf(chart(`<state id="o"><state id="c" initial="o"><state id="b"/></state></state>`)).message).toBe(
      `line 2: the initial "o" of the state names a state that is not inside the state`,
    );
    expect(byId(readScxml(chart(`<state id="a" initial="b z"><state id="b"><state id="z"/></state></state>`)), "a").initial).toEqual([1, 2]);
  });

  test("an initial on a state with no child state rejects", () => {
    const message = `line 2: the state has an initial and no child state`;
    expect(faultOf(chart(`<state id="a" initial="a"/>`))).toEqual({ code: "E_INPUT", line: 2, column: 1, message });
    expect(faultOf(chart(`<state id="a"><initial><transition target="a"/></initial></state>`)).message).toBe(message);
    expect(faultOf(chart(`<state id="a" initial="h"><history id="h"/></state>`)).code).toBeUndefined();
  });

  test("an initial attribute and an initial child together reject at the child", () => {
    expect(faultOf(chart(`<state id="a" initial="b"><state id="b"/>\n<initial><transition target="b"/></initial></state>`))).toEqual({
      code: "E_INPUT",
      line: 3,
      column: 1,
      message: "line 3: the state has an initial attribute and an initial child",
    });
  });

  test("a second initial child rejects", () => {
    expect(faultOf(chart(`<state id="a"><state id="b"/><initial><transition target="b"/></initial>\n<initial><transition target="b"/></initial></state>`))).toEqual({
      code: "E_INPUT",
      line: 3,
      column: 1,
      message: "line 3: the state has two initial children",
    });
  });

  test("an initial child must hold one transition with a target", () => {
    const message = "line 2: the initial child must hold one transition with a target";
    expect(faultOf(chart(`<state id="a"><state id="b"/><initial/></state>`))).toEqual({ code: "E_INPUT", line: 2, column: 30, message });
    expect(faultOf(chart(`<state id="a"><state id="b"/><initial><transition/></initial></state>`)).message).toBe(message);
    expect(faultOf(chart(`<state id="a"><state id="b"/><initial><transition target="b"/><transition target="b"/></initial></state>`)).message).toBe(message);
    expect(faultOf(chart(`<state id="a"><state id="b"/><initial><transition xmlns="urn:other" target="b"/></initial></state>`)).message).toBe(message);
    expect(faultOf(chart(`<state id="a"><state id="b"/><initial><transition target=" "/></initial></state>`))).toEqual({
      code: "E_INPUT",
      line: 2,
      column: 39,
      message: "line 2: the initial of the state holds no id",
    });
    expect(byId(readScxml(chart(`<state id="a"><state id="b"/><initial><note/><transition target="b"/></initial></state>`)), "a").initial).toEqual([1]);
  });
});

describe("the SCXML mapper: the arrow limit", () => {
  const loops = (count: number): string => Array.from({ length: count }, () => `<transition event="e"/>`).join("\n");

  test("the limit permits 1000 arrows and rejects the next arrow with E_LIMIT at its element", () => {
    expect(MAX_SCXML_ARROWS).toBe(1000);
    // The initial of the chart is one arrow.
    expect(readScxml(chart(`<state id="a">\n${loops(MAX_SCXML_ARROWS - 1)}</state>`)).transitions).toHaveLength(MAX_SCXML_ARROWS - 1);
    expect(faultOf(chart(`<state id="a">\n${loops(MAX_SCXML_ARROWS)}</state>`))).toEqual({
      code: "E_LIMIT",
      line: 1002,
      column: 1,
      message: `line 1002: the chart holds more than ${MAX_SCXML_ARROWS} arrows`,
    });
  });

  test("each target of a transition counts one arrow", () => {
    const targets = (count: number): string => Array.from({ length: count }, () => "a").join(" ");
    expect(readScxml(chart(`<state id="a"><transition target="${targets(MAX_SCXML_ARROWS - 1)}"/></state>`)).transitions[0]!.targets).toHaveLength(MAX_SCXML_ARROWS - 1);
    expect(faultOf(chart(`<state id="a"><transition target="${targets(MAX_SCXML_ARROWS)}"/></state>`)).code).toBe("E_LIMIT");
  });

  test("each initial state counts one arrow: of the root, of an attribute, of a child and of the default", () => {
    const rest = loops(MAX_SCXML_ARROWS - 7);
    const body = (extra: string): string =>
      `<state id="a" initial="b c"><state id="b"/><state id="c">${rest}</state></state><state id="d"><initial><transition target="e e"/></initial><state id="e"><state id="f"/></state>${extra}</state>`;
    expect(faultOf(chart(body(""), ` initial="a d"`)).code).toBeUndefined();
    expect(faultOf(chart(body(`<transition/>`), ` initial="a d"`))).toMatchObject({ code: "E_LIMIT", message: `line 994: the chart holds more than ${MAX_SCXML_ARROWS} arrows` });
    expect(faultOf(chart(body(`<transition/>`), ` initial="a"`)).code).toBeUndefined();
    expect(faultOf(chart(body(`<transition/>`))).code).toBeUndefined();
    expect(faultOf(chart(body(`<transition/><transition/>`))).code).toBe("E_LIMIT");
  });
});
