/**
 * The SCXML mapper. It reads the tree of the XML reader and gives the model of one state chart: the states with their
 * nesting, the initial states and the transitions. The mapper compares the namespace URI and the local name of an
 * element, never its prefix. It reads no executable content, so no text of a script reaches the model.
 */
import { omittedElements } from "../xml/omissions.ts";
import { WarningKinds } from "../diagnostics.ts";
import { inputError, RenderError } from "../errors.ts";
import { readXml, shownName, xmlAttribute, xmlLines, xmlPosition, type XmlElement } from "../xml/strict.ts";

/** The namespace of State Chart XML. */
export const SCXML_NAMESPACE = "http://www.w3.org/2005/07/scxml";
/** The most states of one chart. Each state, parallel, final and history element counts. */
export const MAX_SCXML_STATES = 500;
/** The most arrows of one chart. Each target of a transition, each transition with no target and each initial state counts one arrow. */
export const MAX_SCXML_ARROWS = 1000;
/** The most characters of the id of a state. */
export const MAX_SCXML_ID = 256;
/** The most characters of an event, and of a condition. */
export const MAX_SCXML_LABEL = 256;

/** The kinds of a state. */
export type ScxmlStateKind = "state" | "parallel" | "final" | "history";

/** One state of the chart. */
export interface ScxmlState {
  /** The number of the state in document order, from 0. The DOT writer builds its identifiers from it. */
  key: number;
  /** The key of the last state inside this state, or the key of the state. Thus a state is inside when its key is in the range. */
  last: number;
  kind: ScxmlStateKind;
  /** The id of the file, or the empty text. */
  id: string;
  /** True for a history state of the type deep. */
  deep: boolean;
  /** True when the state holds an onentry element. */
  entry: boolean;
  /** True when the state holds an onexit element. */
  exit: boolean;
  /** The keys of the initial states of a compound state. Each other state has none. */
  initial: number[];
  children: ScxmlState[];
  /** The one-based source line. */
  line: number;
}

/** One transition. A transition with no target stays in its state. */
export interface ScxmlTransition {
  /** The key of the state that holds the transition. */
  source: number;
  /** The key of each target, in the order of the file. */
  targets: number[];
  /** The event text of the file, or the empty text. */
  event: string;
  /** The condition text of the file, or the empty text. The engine never evaluates it. */
  cond: string;
  /** The type, when the file gives it. */
  type?: "internal" | "external";
  /** The one-based source line. */
  line: number;
}

/** The model of one state chart. */
export interface ScxmlModel {
  /** The name of the chart, or the empty text. */
  name: string;
  /** The keys of the initial states of the chart. */
  initial: number[];
  /** The states of the root. */
  states: ScxmlState[];
  /** The transitions in document order. */
  transitions: ScxmlTransition[];
  warnings: string[];
}

/** The child states that each element can hold. */
const CHILD_STATES: Readonly<Record<"scxml" | ScxmlStateKind, readonly string[]>> = {
  scxml: ["state", "parallel", "final"],
  state: ["state", "parallel", "final", "history"],
  parallel: ["state", "parallel", "history"],
  final: [],
  history: [],
};

/** The elements that hold a transition. */
const WITH_TRANSITIONS: ReadonlySet<string> = new Set(["state", "parallel", "history"]);

/** The elements with no shape. The mapper ignores them and their content with no warning. */
const NO_SHAPE: ReadonlySet<string> = new Set(["onentry", "onexit", "datamodel", "invoke", "script", "donedata"]);

/** A reference that the mapper resolves after it read each state. */
interface Pending {
  /** The element of the error position. */
  element: XmlElement;
  ids: string[];
}

const BLANK = /[ \t\n\r]/;
const BLANKS = /[ \t\n\r]+/;

/** Reads one SCXML source into the model of its chart. A fault of the file rejects with E_INPUT, and a chart over a limit rejects with E_LIMIT. */
export function readScxml(source: string): ScxmlModel {
  const document = readXml(source);
  const warnings = [...document.warnings];
  const fail = (element: XmlElement, message: string): never => {
    const position = xmlPosition(source, element.offset);
    throw inputError(position.line, message, position.column);
  };
  const overLimit = (element: XmlElement, message: string): never => {
    const position = xmlPosition(source, element.offset);
    throw new RenderError("E_LIMIT", `line ${position.line}: ${message}`, { ...position, limit: "unregistered" });
  };
  const isScxml = (element: XmlElement, local: string): boolean => element.namespace === SCXML_NAMESPACE && element.local === local;

  const root = document.root;
  if (!isScxml(root, "scxml")) fail(root, `the root element must be scxml in the namespace ${SCXML_NAMESPACE}`);

  const byId = new Map<string, ScxmlState>();
  const ordered: { state: ScxmlState; element: XmlElement }[] = [];
  const transitions: { transition: ScxmlTransition; pending: Pending }[] = [];
  const initials: { owner: ScxmlState | undefined; pending: Pending }[] = [];
  const unknown = new WarningKinds<{ element: XmlElement; count: number }>();
  let arrows = 0;

  /** Counts the arrows of one element. */
  const addArrows = (element: XmlElement, count: number): void => {
    arrows += count;
    if (arrows > MAX_SCXML_ARROWS) overLimit(element, `the chart holds more than ${MAX_SCXML_ARROWS} arrows`);
  };

  /** The ids of a blank-separated list. A list with no id rejects. */
  const idList = (element: XmlElement, value: string, what: string): string[] => {
    const ids = value.split(BLANKS).filter((id) => id !== "");
    if (ids.length === 0) fail(element, `the ${what} holds no id`);
    return ids;
  };

  /** The text of an attribute that goes into a label. */
  const labelText = (element: XmlElement, attribute: string): string => {
    const text = xmlAttribute(element, attribute) ?? "";
    if (text.length > MAX_SCXML_LABEL) overLimit(element, `the ${attribute} of the transition has ${text.length} characters; the limit is ${MAX_SCXML_LABEL}`);
    return text;
  };

  const readTransition = (element: XmlElement, source: ScxmlState): void => {
    const type = xmlAttribute(element, "type");
    if (type !== undefined && type !== "internal" && type !== "external") fail(element, `the type "${shownName(type)}" of the transition is not internal or external`);
    const target = xmlAttribute(element, "target");
    const ids = target === undefined ? [] : idList(element, target, "target of the transition");
    const transition: ScxmlTransition = { source: source.key, targets: [], event: labelText(element, "event"), cond: labelText(element, "cond"), line: 0 };
    if (type !== undefined) transition.type = type as "internal" | "external";
    addArrows(element, Math.max(1, ids.length));
    transitions.push({ transition, pending: { element, ids } });
  };

  /** The reference of an initial child: the targets of its one transition. */
  const readInitialChild = (element: XmlElement): Pending => {
    const inner = element.children.filter((child) => isScxml(child, "transition"));
    const target = inner.length === 1 ? xmlAttribute(inner[0]!, "target") : undefined;
    if (target === undefined) return fail(element, "the initial child must hold one transition with a target");
    return { element: inner[0]!, ids: idList(inner[0]!, target, "initial of the state") };
  };

  /** Reads the states and the transitions of the root or of a state. The XML reader bounds the depth of this walk. */
  const readChildren = (container: XmlElement, kind: "scxml" | ScxmlStateKind, owner: ScxmlState | undefined): ScxmlState[] => {
    const states: ScxmlState[] = [];
    const attribute = kind === "scxml" || kind === "state" ? xmlAttribute(container, "initial") : undefined;
    let pending: Pending | undefined = attribute === undefined ? undefined : { element: container, ids: idList(container, attribute, `initial of the ${kind}`) };
    let initialChild = false;
    // The chart has one initial arrow when its root names none. The count is here, so the arrows count in the order of the file.
    if (pending !== undefined) addArrows(container, pending.ids.length);
    else if (kind === "scxml") addArrows(container, 1);
    for (const child of container.children) {
      const known = child.namespace === SCXML_NAMESPACE;
      const local = child.local;
      if (known && CHILD_STATES[kind].includes(local)) {
        states.push(readState(child, local as ScxmlStateKind));
      } else if (known && local === "transition" && WITH_TRANSITIONS.has(kind)) {
        readTransition(child, owner!);
      } else if (known && local === "initial" && kind === "state") {
        if (initialChild) fail(child, "the state has two initial children");
        if (attribute !== undefined) fail(child, "the state has an initial attribute and an initial child");
        initialChild = true;
        pending = readInitialChild(child);
        addArrows(pending.element, pending.ids.length);
      } else if (known && NO_SHAPE.has(local)) {
        if (local === "onentry" && owner !== undefined) owner.entry = true;
        if (local === "onexit" && owner !== undefined) owner.exit = true;
      } else {
        const name = `{${child.namespace}}${local}`;
        const entry = unknown.kept.get(name);
        if (entry === undefined) unknown.add(name, { element: child, count: 1 });
        else entry.count += 1;
      }
    }
    if (kind !== "scxml" && kind !== "state") return states;
    if (pending !== undefined) {
      if (kind === "state" && states.length === 0) fail(container, "the state has an initial and no child state");
      initials.push({ owner, pending });
      return states;
    }
    const first = states.find((state) => state.kind !== "history");
    if (first === undefined) return states;
    if (owner === undefined) rootInitial.push(first.key);
    else {
      addArrows(container, 1);
      owner.initial.push(first.key);
    }
    return states;
  };

  const readState = (element: XmlElement, kind: ScxmlStateKind): ScxmlState => {
    if (ordered.length >= MAX_SCXML_STATES) overLimit(element, `the chart holds more than ${MAX_SCXML_STATES} states`);
    const given = xmlAttribute(element, "id");
    const id = given ?? "";
    const state: ScxmlState = { key: ordered.length, last: ordered.length, kind, id, deep: false, entry: false, exit: false, initial: [], children: [], line: 0 };
    if (given !== undefined) {
      if (id === "") fail(element, `the id of the ${kind} is empty`);
      if (BLANK.test(id)) fail(element, `the id of the ${kind} holds a blank`);
      if (id.length > MAX_SCXML_ID) overLimit(element, `the id of the ${kind} has ${id.length} characters; the limit is ${MAX_SCXML_ID}`);
      if (byId.has(id)) fail(element, `the id "${shownName(id)}" is on two states of the chart`);
      byId.set(id, state);
    }
    if (kind === "history") {
      const type = xmlAttribute(element, "type") ?? "shallow";
      if (type !== "shallow" && type !== "deep") fail(element, `the type "${shownName(type)}" of the history is not shallow or deep`);
      state.deep = type === "deep";
    }
    ordered.push({ state, element });
    state.children = readChildren(element, kind, state);
    state.last = ordered.length - 1;
    return state;
  };

  const rootInitial: number[] = [];
  const states = readChildren(root, "scxml", undefined);
  if (states.length === 0) fail(root, "the chart holds no state");

  /** The state that a reference names. The word `holder` names the element of the reference in the message. */
  const resolve = (pending: Pending, id: string, what: "target" | "initial", holder: string): ScxmlState =>
    byId.get(id) ?? fail(pending.element, `the ${what} "${shownName(id)}" of the ${holder} names no state of the chart`);

  for (const { owner, pending } of initials) {
    for (const id of pending.ids) {
      const state = resolve(pending, id, "initial", owner === undefined ? "scxml" : "state");
      if (owner === undefined) {
        rootInitial.push(state.key);
        continue;
      }
      // An initial state of a state is inside that state. The keys inside a state are the range after its own key.
      if (state.key <= owner.key || state.key > owner.last) fail(pending.element, `the initial "${shownName(id)}" of the state names a state that is not inside the state`);
      owner.initial.push(state.key);
    }
  }
  for (const { transition, pending } of transitions) {
    for (const id of pending.ids) transition.targets.push(resolve(pending, id, "target", "transition").key);
  }

  // Each list is in the order of the file, so one pass of the source gives the lines of the list.
  xmlLines(source, ordered.map(({ element }) => element.offset)).forEach((line, index) => {
    ordered[index]!.state.line = line;
  });
  xmlLines(source, transitions.map(({ pending }) => pending.element.offset)).forEach((line, index) => {
    transitions[index]!.transition.line = line;
  });
  const kinds = [...unknown.kept.values()];
  const lines = xmlLines(source, kinds.map((kind) => kind.element.offset));
  kinds.forEach(({ element, count }, index) => {
    warnings.push(`line ${lines[index]}: the engine does not draw the element ${shownName(element.local)} (${count} in the chart)`);
  });
  const summary = unknown.summary();
  if (summary !== undefined) warnings.push(summary);
  warnings.push(...omittedElements(root, (child) => {
    if (child.local === "script") return "script without execution";
    if (child.local === "datamodel") return "datamodel";
    if (child.local === "onentry" && (child.children.length > 0 || child.text.trim() !== "")) return "onentry content";
    return undefined;
  }));
  return { name: xmlAttribute(root, "name") ?? "", initial: rootInitial, states, transitions: transitions.map(({ transition }) => transition), warnings };
}
