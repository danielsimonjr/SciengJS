/**
 * The CMMN mapper. It reads the tree of the XML reader and gives the model of the case plan model of the first case:
 * the items with their nesting, and the arrows of the sentries. The mapper compares the namespace URI and the local
 * name of an element, never its prefix. It reads the text of an event and of the condition of a sentry as label text
 * only, and it reads no other expression, so the engine never evaluates a text of the file.
 */
import { readLayout, type Layout } from "./di.ts";
import { WarningKinds } from "../diagnostics.ts";
import { inputError, RenderError } from "../errors.ts";
import { MAX_NESTING, nestingError } from "../nesting.ts";
import { readXml, shownName, xmlAttribute, xmlLines, xmlPosition, type XmlElement } from "../xml/strict.ts";

/** The namespace of CMMN 1.1. */
export const CMMN_NAMESPACE = "http://www.omg.org/spec/CMMN/20151109/MODEL";
/** The most items of one case. Each plan item and each case file item counts. */
export const MAX_CMMN_ITEMS = 500;
/** The most arrows of one case. Each arrow of the drawing counts. */
export const MAX_CMMN_ARROWS = 1000;
/** The most characters of an id. */
export const MAX_CMMN_ID = 256;
/** The most characters of a name, of an event and of a condition. */
export const MAX_CMMN_LABEL = 256;

/** The element names of the definitions that a plan item can name. */
const DEFINITION_KINDS = ["stage", "task", "humanTask", "processTask", "caseTask", "decisionTask", "milestone", "eventListener", "timerEventListener", "userEventListener"] as const;

/** The kind of a definition: its element name. */
export type CmmnDefinitionKind = (typeof DEFINITION_KINDS)[number];
/** The kinds of an item of the drawing. */
export type CmmnKind = "casePlanModel" | "caseFileItem" | CmmnDefinitionKind;

/** One item of the drawing: the case plan model, a plan item or a case file item. */
export interface CmmnItem {
  /** The number of the item in the order of the drawing, from 0. The DOT writer builds its identifiers from it. */
  key: number;
  /** The key of the last item inside this item, or the key of the item. Thus an item is inside when its key is in the range. */
  last: number;
  kind: CmmnKind;
  /** The id of the file, or the empty text. */
  id: string;
  /** The id of the definition of a plan item, or the empty text. */
  definition: string;
  /** The name of the file, or the empty text. */
  name: string;
  /** True when the item control holds a required rule. */
  required: boolean;
  /** True when the item control holds a repetition rule. */
  repetition: boolean;
  /** True when the item control holds a manual activation rule. */
  manualActivation: boolean;
  /** True for a stage or a case plan model that completes with no user. */
  autoComplete: boolean;
  /** The items inside the case plan model or inside a stage. */
  children: CmmnItem[];
  /** The one-based source line. */
  line: number;
}

/** One arrow: one on part of the sentry of a criterion, or one criterion of a sentry with no on part. */
export interface CmmnArrow {
  /** The key of the item at the tail. A criterion of a sentry with no on part has none. */
  source?: number;
  /** The key of the item with the criterion. */
  target: number;
  /** True for an exit criterion. */
  exit: boolean;
  /** The standard event of the on part, or the empty text. */
  event: string;
  /** The condition text of the sentry, or the empty text. The engine never evaluates it. */
  condition: string;
  /** The id of the sentry. */
  sentry: string;
  /** The one-based source line of the criterion. */
  line: number;
}

/** The model of one case plan model. */
export interface CmmnModel {
  /** The positions of a complete diagram. */
  layout?: Layout;
  /** The case plan model. Its children are the case file items, then its plan items. */
  plan: CmmnItem;
  arrows: CmmnArrow[];
  warnings: string[];
}

/** The children of a stage that the mapper ignores with no warning. */
const NO_SHAPE: ReadonlySet<string> = new Set(["documentation", "extensionElements", "defaultControl"]);

/** One definition of the file. The case plan model is the stage at the root. */
interface Definition {
  element: XmlElement;
  kind: CmmnKind;
  id: string;
  name: string;
  /** The value of the attribute autoComplete of a stage. */
  autoComplete: boolean;
  /** The plan items of a stage, in the order of the file. */
  planItems: PlanItem[];
  /** The plan item that names this stage. */
  planItem?: PlanItem;
}

/** One criterion of a plan item or of the case plan model. */
interface Criterion {
  element: XmlElement;
  exit: boolean;
  sentry?: Sentry;
}

/** One plan item of the file. */
interface PlanItem {
  element: XmlElement;
  id: string;
  /** The stage that holds the plan item. */
  owner: Definition;
  definition?: Definition;
  criteria: Criterion[];
  /** The item of the drawing. A plan item of a stage that is not in the drawing has none. */
  item?: CmmnItem;
}

/** One on part of a sentry. */
interface OnPart {
  element: XmlElement;
  event: string;
  /** The item at the tail. A source that is not in the drawing has none. */
  source: () => CmmnItem | undefined;
}

/** One sentry of the file. */
interface Sentry {
  id: string;
  onParts: OnPart[];
  condition: string;
}

const BLANK = /[ \t\n\r]/;
const BLANKS = /[ \t\n\r]+/g;

/** Reads one CMMN source into the model of its first case. A fault of the file rejects with E_INPUT, and a case over a limit rejects with E_LIMIT. */
export function readCmmn(source: string): CmmnModel {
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
  const isCmmn = (element: XmlElement, local: string): boolean => element.namespace === CMMN_NAMESPACE && element.local === local;
  const childrenOf = (element: XmlElement, local: string): XmlElement[] => element.children.filter((child) => isCmmn(child, local));

  const root = document.root;
  if (!isCmmn(root, "definitions")) fail(root, `the root element must be definitions in the namespace ${CMMN_NAMESPACE}`);
  const cases = childrenOf(root, "case");
  const first = cases[0] ?? fail(root, "the file holds no case");
  const plans = childrenOf(first, "casePlanModel");
  const planElement = plans[0] ?? fail(first, "the case holds no casePlanModel");
  if (plans.length > 1) fail(plans[1]!, "the case holds two casePlanModel elements");

  const ids = new Set<string>();
  const definitions = new Map<string, Definition>();
  const planItems = new Map<string, PlanItem>();
  const sentries = new Map<string, Sentry>();
  const files = new Map<string, CmmnItem>();
  const exits = new Set<string>();
  const stages: Definition[] = [];
  const allPlanItems: PlanItem[] = [];
  const references: (() => void)[] = [];
  const unknown = new WarningKinds<{ element: XmlElement; count: number }>();
  /** Each element whose line goes into the model, with the function that stores the line. */
  const lines: { offset: number; set: (line: number) => void }[] = [];
  let itemCount = 0;

  /** The id of an element, or the empty text. The id goes into the set of the ids of the case. */
  const readId = (element: XmlElement): string => {
    const id = xmlAttribute(element, "id");
    if (id === undefined) return "";
    if (id === "") fail(element, `the id of the ${element.local} is empty`);
    if (BLANK.test(id)) fail(element, `the id of the ${element.local} holds a blank`);
    if (id.length > MAX_CMMN_ID) overLimit(element, `the id of the ${element.local} has ${id.length} characters; the limit is ${MAX_CMMN_ID}`);
    if (ids.has(id)) fail(element, `the id "${shownName(id)}" is on two elements of the case`);
    ids.add(id);
    return id;
  };

  /** The name of an element, or undefined. */
  const readName = (element: XmlElement): string | undefined => {
    const name = xmlAttribute(element, "name");
    if (name !== undefined && name.length > MAX_CMMN_LABEL) overLimit(element, `the name of the ${element.local} has ${name.length} characters; the limit is ${MAX_CMMN_LABEL}`);
    return name;
  };

  /** The text of the first child with the name, with each sequence of blanks as one space. */
  const labelText = (parent: XmlElement | undefined, local: string, what: string): string => {
    const element = parent === undefined ? undefined : childrenOf(parent, local)[0];
    if (element === undefined) return "";
    const text = element.text.replace(BLANKS, " ").trim();
    if (text.length > MAX_CMMN_LABEL) overLimit(element, `the ${what} of the sentry has ${text.length} characters; the limit is ${MAX_CMMN_LABEL}`);
    return text;
  };

  /** Counts one item before the mapper makes its record. */
  const countItem = (element: XmlElement): void => {
    itemCount += 1;
    if (itemCount > MAX_CMMN_ITEMS) overLimit(element, `the case holds more than ${MAX_CMMN_ITEMS} items`);
  };

  const newItem = (element: XmlElement, kind: CmmnKind, id: string, definition: string, name: string): CmmnItem => {
    const item: CmmnItem = { key: 0, last: 0, kind, id, definition, name, required: false, repetition: false, manualActivation: false, autoComplete: false, children: [], line: 0 };
    lines.push({ offset: element.offset, set: (line) => (item.line = line) });
    return item;
  };

  /** The value of the attribute autoComplete of a stage. */
  const autoComplete = (element: XmlElement): boolean => {
    const value = xmlAttribute(element, "autoComplete") ?? "false";
    if (!["true", "false", "1", "0"].includes(value)) fail(element, `the autoComplete "${shownName(value)}" of the ${element.local} is not true, false, 1 or 0`);
    return value === "true" || value === "1";
  };

  const readCriterion = (element: XmlElement, exit: boolean): Criterion => {
    const id = readId(element);
    if (exit && id !== "") exits.add(id);
    const criterion: Criterion = { element, exit };
    const ref = xmlAttribute(element, "sentryRef") ?? fail(element, `the ${element.local} has no sentryRef`);
    references.push(() => {
      criterion.sentry = sentries.get(ref) ?? fail(element, `the sentryRef "${shownName(ref)}" of the ${element.local} names no sentry of the case`);
    });
    return criterion;
  };

  const readSentry = (element: XmlElement): void => {
    const sentry: Sentry = { id: readId(element), onParts: [], condition: "" };
    if (sentry.id !== "") sentries.set(sentry.id, sentry);
    for (const child of element.children) {
      const file = isCmmn(child, "caseFileItemOnPart");
      if (!file && !isCmmn(child, "planItemOnPart")) continue;
      readId(child);
      const ref = xmlAttribute(child, "sourceRef") ?? fail(child, `the ${child.local} has no sourceRef`);
      const part: OnPart = { element: child, event: labelText(child, "standardEvent", "event"), source: () => undefined };
      const exitRef = xmlAttribute(child, "exitCriterionRef");
      references.push(() => {
        if (file) {
          const item = files.get(ref) ?? fail(child, `the sourceRef "${shownName(ref)}" of the caseFileItemOnPart names no case file item of the case`);
          part.source = () => item;
        } else {
          const planItem = planItems.get(ref) ?? fail(child, `the sourceRef "${shownName(ref)}" of the planItemOnPart names no plan item of the case`);
          part.source = () => planItem.item;
        }
        if (exitRef !== undefined && !exits.has(exitRef)) fail(child, `the exitCriterionRef "${shownName(exitRef)}" of the planItemOnPart names no exit criterion of the case`);
      });
      sentry.onParts.push(part);
    }
    const ifParts = childrenOf(element, "ifPart");
    if (ifParts.length > 1) fail(ifParts[1]!, "the sentry has two ifPart elements");
    sentry.condition = labelText(ifParts[0], "condition", "condition");
  };

  const readPlanItem = (element: XmlElement, owner: Definition): void => {
    countItem(element);
    const planItem: PlanItem = { element, id: readId(element), owner, criteria: [] };
    readName(element);
    if (planItem.id !== "") planItems.set(planItem.id, planItem);
    const ref = xmlAttribute(element, "definitionRef") ?? fail(element, "the plan item has no definitionRef");
    for (const child of element.children) {
      if (isCmmn(child, "entryCriterion")) planItem.criteria.push(readCriterion(child, false));
      else if (isCmmn(child, "exitCriterion")) planItem.criteria.push(readCriterion(child, true));
    }
    references.push(() => {
      const definition = definitions.get(ref) ?? fail(element, `the definitionRef "${shownName(ref)}" of the plan item names no definition of the case`);
      planItem.definition = definition;
      if (definition.kind !== "stage") return;
      if (definition.planItem !== undefined) fail(element, `the stage "${shownName(ref)}" has two plan items; the engine draws one plan item of a stage`);
      definition.planItem = planItem;
    });
    owner.planItems.push(planItem);
    allPlanItems.push(planItem);
  };

  const readDefinition = (element: XmlElement, kind: CmmnKind): Definition => {
    const definition: Definition = { element, kind, id: readId(element), name: readName(element) ?? "", autoComplete: false, planItems: [] };
    if (kind !== "casePlanModel" && definition.id !== "") definitions.set(definition.id, definition);
    return definition;
  };

  /** The criteria of the case plan model. */
  const rootCriteria: Criterion[] = [];

  /** Reads the content of the case plan model or of a stage element. The XML reader bounds the depth of this walk. */
  const readStage = (stage: Definition): void => {
    stage.autoComplete = autoComplete(stage.element);
    for (const child of stage.element.children) {
      const known = child.namespace === CMMN_NAMESPACE;
      const local = child.local;
      if (known && local === "planItem") {
        readPlanItem(child, stage);
      } else if (known && local === "sentry") {
        readSentry(child);
      } else if (known && local === "stage") {
        const inner = readDefinition(child, "stage");
        stages.push(inner);
        readStage(inner);
      } else if (known && (DEFINITION_KINDS as readonly string[]).includes(local)) {
        readDefinition(child, local as CmmnDefinitionKind);
      } else if (known && local === "exitCriterion" && stage.kind === "casePlanModel") {
        rootCriteria.push(readCriterion(child, true));
      } else if (!known || !NO_SHAPE.has(local)) {
        const name = `{${child.namespace}}${local}`;
        const entry = unknown.kept.get(name);
        if (entry === undefined) unknown.add(name, { element: child, count: 1 });
        else entry.count += 1;
      }
    }
  };

  /** Reads the case file items of an element, also the items in the children element of an item. The XML reader bounds the depth. */
  const fileItems: CmmnItem[] = [];
  const readFileItems = (parent: XmlElement): void => {
    for (const element of childrenOf(parent, "caseFileItem")) {
      countItem(element);
      const item = newItem(element, "caseFileItem", readId(element), "", readName(element) ?? "");
      if (item.id !== "") files.set(item.id, item);
      fileItems.push(item);
      for (const inner of childrenOf(element, "children")) readFileItems(inner);
    }
  };

  const caseName = readName(first) ?? "";
  for (const fileModel of childrenOf(first, "caseFileModel")) readFileItems(fileModel);
  const rootStage = readDefinition(planElement, "casePlanModel");
  readStage(rootStage);
  if (fileItems.length === 0 && rootStage.planItems.length === 0) fail(planElement, "the case holds no plan item and no case file item");
  for (const resolve of references) resolve();

  // A stage that holds a plan item of itself has no way to the case plan model. The count of the steps bounds the walk.
  for (const stage of stages) {
    let above = stage.planItem?.owner;
    for (let steps = 0; above !== undefined && steps < stages.length; steps += 1) {
      if (above === stage) fail(stage.planItem!.element, `the stage "${shownName(stage.id)}" holds a plan item of itself`);
      above = above.planItem?.owner;
    }
  }

  /** The marker rules of a plan item: its item control, or the default control of its definition. */
  const setMarkers = (item: CmmnItem, planItem: PlanItem, definition: Definition): void => {
    const control = childrenOf(planItem.element, "itemControl")[0] ?? childrenOf(definition.element, "defaultControl")[0];
    if (control === undefined) return;
    item.required = childrenOf(control, "requiredRule").length > 0;
    item.repetition = childrenOf(control, "repetitionRule").length > 0;
    item.manualActivation = childrenOf(control, "manualActivationRule").length > 0;
  };

  // The walk of the drawing. No stage holds itself, and the depth has a bound, so the walk ends.
  let keys = 0;
  const drawn: { item: CmmnItem; criteria: Criterion[] }[] = [];
  const build = (planItem: PlanItem, depth: number): CmmnItem => {
    const definition = planItem.definition!;
    if (definition.kind === "stage" && depth > MAX_NESTING) {
      const position = xmlPosition(source, planItem.element.offset);
      throw nestingError("chain of stages", position.line, position.column);
    }
    const item = newItem(planItem.element, definition.kind, planItem.id, definition.id, xmlAttribute(planItem.element, "name") ?? definition.name);
    item.key = keys++;
    setMarkers(item, planItem, definition);
    planItem.item = item;
    drawn.push({ item, criteria: planItem.criteria });
    item.autoComplete = definition.autoComplete;
    item.children = definition.planItems.map((inner) => build(inner, depth + 1));
    item.last = keys - 1;
    return item;
  };
  const plan = newItem(planElement, "casePlanModel", rootStage.id, "", xmlAttribute(planElement, "name") ?? caseName);
  plan.key = keys++;
  plan.autoComplete = rootStage.autoComplete;
  drawn.push({ item: plan, criteria: rootCriteria });
  for (const item of fileItems) item.key = item.last = keys++;
  plan.children = [...fileItems, ...rootStage.planItems.map((planItem) => build(planItem, 1))];
  plan.last = keys - 1;

  const parts: string[] = [];
  const arrows: CmmnArrow[] = [];
  let hidden: { element: XmlElement; count: number } | undefined;
  for (const { item, criteria } of drawn) {
    for (const criterion of criteria) {
      const sentry = criterion.sentry!;
      const sources = sentry.onParts.length === 0 ? [{ event: "", source: (): CmmnItem | undefined => undefined, none: true }] : sentry.onParts.map((part) => ({ event: part.event, source: part.source, none: false }));
      for (const [index, part] of sources.entries()) {
        const from = part.source();
        if (from === undefined && !part.none) {
          hidden ??= { element: criterion.element, count: 0 };
          hidden.count += 1;
          continue;
        }
        if (arrows.length >= MAX_CMMN_ARROWS) overLimit(criterion.element, `the case holds more than ${MAX_CMMN_ARROWS} arrows`);
        const arrow: CmmnArrow = { target: item.key, exit: criterion.exit, event: part.event, condition: sentry.condition, sentry: sentry.id, line: 0 };
        if (from !== undefined) arrow.source = from.key;
        lines.push({ offset: criterion.element.offset, set: (line) => (arrow.line = line) });
        parts.push(part.none ? "" : xmlAttribute(sentry.onParts[index]!.element, "id") ?? "");
        arrows.push(arrow);
      }
    }
  }

  /** A warning with the line of its element. The line comes with the lines of the model, in one pass of the source. */
  const warn = (element: XmlElement, text: string): void => {
    const at = warnings.length;
    warnings.push(text);
    lines.push({ offset: element.offset, set: (line) => (warnings[at] = `line ${line}: ${text}`) });
  };
  if (cases.length > 1) warn(cases[1]!, `the file holds ${cases.length} cases; the engine draws the first case`);
  for (const { element, count } of unknown.kept.values()) warn(element, `the engine does not draw the element ${shownName(element.local)} (${count} in the case)`);
  const summary = unknown.summary();
  if (summary !== undefined) warnings.push(summary);
  if (hidden !== undefined) warn(hidden.element, `the engine does not draw an on part whose source is not in the drawing (${hidden.count} in the case)`);
  const unnamed = stages.filter((stage) => stage.planItem === undefined);
  if (unnamed.length > 0) warn(unnamed[0]!.element, `the engine does not draw a stage that no plan item names (${unnamed.length} in the case)`);

  // One pass of the source gives each line, because the offsets are in ascending order after the sort.
  lines.sort((a, b) => a.offset - b.offset);
  xmlLines(source, lines.map((entry) => entry.offset)).forEach((line, index) => lines[index]!.set(line));
  const model = { plan, arrows, warnings };
  readLayout(root, model, parts, fail, overLimit);
  return model;
}
