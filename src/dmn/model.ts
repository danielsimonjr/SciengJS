/**
 * The DMN mapper. It reads the tree of the XML reader and gives the model of the file: the nodes and the requirements
 * of the decision requirements diagram, and the decision table of each decision. The mapper compares the namespace URI
 * and the local name of an element, never its prefix. The mapper copies the text of a FEEL expression and never
 * evaluates it. Each limit of a table applies here, before a layout.
 */
import { omittedElements } from "../xml/omissions.ts";
import { addWarning, WarningKinds } from "../diagnostics.ts";
import { stageError, type ErrorLimit } from "../errors.ts";
import { readXml, shownName, xmlAttribute, xmlLines, xmlPosition, type XmlElement } from "../xml/strict.ts";

/** The namespace of the model elements of each DMN version that the mapper reads. */
export const DMN_NAMESPACES = {
  "1.1": "http://www.omg.org/spec/DMN/20151101/dmn.xsd",
  "1.2": "http://www.omg.org/spec/DMN/20180521/MODEL/",
  "1.3": "https://www.omg.org/spec/DMN/20191111/MODEL/",
} as const;

/** A DMN version that the mapper reads. */
export type DmnVersion = keyof typeof DMN_NAMESPACES;

/** The largest number of rules of one decision table. */
export const MAX_DMN_RULES = 500;
/** The largest number of columns of one decision table: the inputs, the outputs and the annotations. */
export const MAX_DMN_COLUMNS = 32;
/** The longest text of one cell or of one header of a decision table, in characters. */
export const MAX_DMN_CELL = 1000;

/** The kinds of a node of the requirements diagram. */
export type DmnNodeKind = "decision" | "input" | "knowledge" | "source";

/** The kinds of a requirement. */
export type DmnRequirementKind = "information" | "knowledge" | "authority";

/** One input column of a decision table. */
export interface DmnInput {
  /** The label of the file, or the empty text. */
  label: string;
  /** The text of the input expression, or the empty text. The engine never evaluates it. */
  expression: string;
  /** The type reference of the input expression, when the file gives one. */
  typeRef?: string;
}

/** One output column of a decision table. */
export interface DmnOutput {
  /** The label of the file, or the empty text. */
  label: string;
  /** The name of the file, or the empty text. */
  name: string;
  /** The type reference of the output, when the file gives one. */
  typeRef?: string;
}

/** One rule of a decision table. Each text is the text of the file with no white space at its ends. */
export interface DmnRule {
  inputs: string[];
  outputs: string[];
  annotations: string[];
}

/** The decision table of one decision. */
export interface DmnTable {
  /** The letter of the hit policy, with the sign of the aggregation of a COLLECT table. */
  policy: string;
  /** The name of the hit policy, for example `UNIQUE` or `RULE ORDER`. */
  hitPolicy: string;
  /** The aggregation of a COLLECT table: `SUM`, `COUNT`, `MIN` or `MAX`. */
  aggregation?: string;
  inputs: DmnInput[];
  outputs: DmnOutput[];
  /** The name of each annotation column. A column with no name has the empty text. */
  annotations: string[];
  rules: DmnRule[];
}

/** One node of the requirements diagram. */
export interface DmnNode {
  /** The number of the node in the order of the file, from 0. The DOT writer builds its identifiers from it. */
  key: number;
  kind: DmnNodeKind;
  /** The id of the file. */
  id?: string;
  /** The name of the file, or its id, or the empty text. */
  name: string;
  /** The decision table of a decision. */
  table?: DmnTable;
}

/** One requirement: an edge from the node that is necessary to the node that holds the requirement, by their keys. */
export interface DmnRequirement {
  kind: DmnRequirementKind;
  from: number;
  to: number;
}

/** The model of a DMN file. */
export interface DmnModel {
  version: DmnVersion;
  /** The name of the definitions, or the empty text. */
  name: string;
  nodes: DmnNode[];
  requirements: DmnRequirement[];
  warnings: string[];
}

const NODE_KINDS: ReadonlyMap<string, DmnNodeKind> = new Map([
  ["decision", "decision"],
  ["inputData", "input"],
  ["businessKnowledgeModel", "knowledge"],
  ["knowledgeSource", "source"],
]);

/** The requirement elements, and for each the children that name the necessary node with the kind that the node must have. */
const REQUIREMENTS: ReadonlyMap<string, { kind: DmnRequirementKind; children: ReadonlyMap<string, DmnNodeKind> }> = new Map([
  [
    "informationRequirement",
    {
      kind: "information",
      children: new Map<string, DmnNodeKind>([
        ["requiredDecision", "decision"],
        ["requiredInput", "input"],
      ]),
    },
  ],
  ["knowledgeRequirement", { kind: "knowledge", children: new Map<string, DmnNodeKind>([["requiredKnowledge", "knowledge"]]) }],
  [
    "authorityRequirement",
    {
      kind: "authority",
      children: new Map<string, DmnNodeKind>([
        ["requiredAuthority", "source"],
        ["requiredDecision", "decision"],
        ["requiredInput", "input"],
      ]),
    },
  ],
]);

/** The name of each node kind in a message. */
const KIND_NAMES: Readonly<Record<DmnNodeKind, string>> = {
  decision: "a decision",
  input: "an input data element",
  knowledge: "a business knowledge model",
  source: "a knowledge source",
};

/** The letter of each hit policy. */
const HIT_POLICIES: ReadonlyMap<string, string> = new Map([
  ["UNIQUE", "U"],
  ["ANY", "A"],
  ["PRIORITY", "P"],
  ["FIRST", "F"],
  ["RULE ORDER", "R"],
  ["OUTPUT ORDER", "O"],
  ["COLLECT", "C"],
]);

/** The sign of each aggregation of a COLLECT table. */
const AGGREGATIONS: ReadonlyMap<string, string> = new Map([
  ["SUM", "+"],
  ["COUNT", "#"],
  ["MIN", "<"],
  ["MAX", ">"],
]);

/** The children of `definitions` that have no shape. The mapper ignores them with no warning. */
const NO_SHAPE: ReadonlySet<string> = new Set([
  "description",
  "extensionElements",
  "import",
  "itemDefinition",
  "elementCollection",
  "performanceIndicator",
  "organizationUnit",
]);

/** The children of a decision that are not its logic. */
const NOT_LOGIC: ReadonlySet<string> = new Set([
  "description",
  "extensionElements",
  "question",
  "allowedAnswers",
  "variable",
  "informationRequirement",
  "knowledgeRequirement",
  "authorityRequirement",
  "supportedObjective",
  "impactedPerformanceIndicator",
  "decisionMaker",
  "decisionOwner",
  "usingProcess",
  "usingTask",
]);

/** Reads one DMN source into its model. The function reads each decision table of the file. */
export function readDmn(source: string): DmnModel {
  const document = readXml(source);
  const warnings = [...document.warnings];
  const failWith = (code: "E_INPUT" | ErrorLimit, element: XmlElement, message: string): never => {
    const position = xmlPosition(source, element.offset);
    throw stageError(code, `line ${position.line}: ${message}`, position);
  };
  const fail = (element: XmlElement, message: string): never => failWith("E_INPUT", element, message);
  const overLimit = (element: XmlElement, message: string): never => failWith("unregistered", element, message);

  const root = document.root;
  const version = (Object.keys(DMN_NAMESPACES) as DmnVersion[]).find((key) => DMN_NAMESPACES[key] === root.namespace);
  if (version === undefined || root.local !== "definitions") {
    return fail(root, `the root element must be definitions in a DMN namespace: ${Object.values(DMN_NAMESPACES).join(", ")}`);
  }
  const namespace = root.namespace;
  const children = (element: XmlElement, local: string): XmlElement[] => element.children.filter((child) => child.namespace === namespace && child.local === local);
  /** The text of the `text` child of an element, with no white space at its ends. The limit applies before a layout. */
  const textOf = (element: XmlElement | undefined, what: string): string => {
    const holder = element === undefined ? undefined : children(element, "text")[0];
    if (holder === undefined) return "";
    const text = holder.text.trim();
    if (text.length > MAX_DMN_CELL) overLimit(holder, `the text of ${what} has ${text.length} characters; the limit is ${MAX_DMN_CELL}`);
    return text;
  };
  /** The value of an attribute that a header shows, or the empty text. */
  const header = (element: XmlElement, attribute: string): string => {
    const value = (xmlAttribute(element, attribute) ?? "").trim();
    if (value.length > MAX_DMN_CELL) overLimit(element, `the ${attribute} of the ${element.local} has ${value.length} characters; the limit is ${MAX_DMN_CELL}`);
    return value;
  };

  const readTable = (table: XmlElement): DmnTable => {
    const policyName = xmlAttribute(table, "hitPolicy") ?? "UNIQUE";
    const letter = HIT_POLICIES.get(policyName);
    if (letter === undefined) return fail(table, `the hitPolicy "${shownName(policyName)}" is not one of ${[...HIT_POLICIES.keys()].join(", ")}`);
    let policy = letter;
    let collected: string | undefined;
    const aggregation = xmlAttribute(table, "aggregation");
    if (aggregation !== undefined) {
      const sign = AGGREGATIONS.get(aggregation);
      if (sign === undefined) fail(table, `the aggregation "${shownName(aggregation)}" is not one of ${[...AGGREGATIONS.keys()].join(", ")}`);
      else if (policyName === "COLLECT") {
        policy += sign;
        collected = aggregation;
      }
      else addWarning(warnings, () => `line ${xmlPosition(source, table.offset).line}: the engine ignores the aggregation of a table with the hit policy ${policyName}`);
    }
    const orientation = xmlAttribute(table, "preferredOrientation");
    if (orientation !== undefined && orientation !== "Rule-as-Row") {
      addWarning(warnings, () => `line ${xmlPosition(source, table.offset).line}: the engine draws each rule as a row, not as ${shownName(orientation)}`);
    }
    const inputElements = children(table, "input");
    const outputElements = children(table, "output");
    const annotationElements = children(table, "annotation");
    const ruleElements = children(table, "rule");
    if (outputElements.length === 0) fail(table, "the decision table has no output");
    if (ruleElements.length > MAX_DMN_RULES) {
      overLimit(ruleElements[MAX_DMN_RULES]!, `the decision table has ${ruleElements.length} rules; the limit is ${MAX_DMN_RULES}`);
    }

    /** The type reference of a column as a field, or no field when the file gives none. */
    const typeOf = (element: XmlElement | undefined): { typeRef?: string } => {
      const typeRef = element === undefined ? "" : header(element, "typeRef");
      return typeRef === "" ? {} : { typeRef };
    };
    const inputs = inputElements.map((input): DmnInput => {
      const expression = children(input, "inputExpression")[0];
      return { label: header(input, "label"), expression: textOf(expression, "an input expression"), ...typeOf(expression) };
    });
    const outputs = outputElements.map((output): DmnOutput => ({ label: header(output, "label"), name: header(output, "name"), ...typeOf(output) }));
    const annotations = annotationElements.map((annotation) => header(annotation, "name"));
    const checkColumns = (element: XmlElement): void => {
      const count = inputs.length + outputs.length + annotations.length;
      if (count > MAX_DMN_COLUMNS) overLimit(element, `the decision table has ${count} columns; the limit is ${MAX_DMN_COLUMNS}`);
    };
    checkColumns(table);

    const rules = ruleElements.map((rule) => {
      const inputEntries = children(rule, "inputEntry");
      const outputEntries = children(rule, "outputEntry");
      const annotationEntries = children(rule, "annotationEntry");
      if (inputEntries.length !== inputs.length) fail(rule, `the rule has ${inputEntries.length} input entries; the table has ${inputs.length} inputs`);
      if (outputEntries.length !== outputs.length) fail(rule, `the rule has ${outputEntries.length} output entries; the table has ${outputs.length} outputs`);
      // A rule with more annotation entries than the table declares adds a column with no name.
      while (annotations.length < annotationEntries.length) annotations.push("");
      checkColumns(rule);
      return {
        inputs: inputEntries.map((entry) => textOf(entry, "an input entry")),
        outputs: outputEntries.map((entry) => textOf(entry, "an output entry")),
        annotations: annotationEntries.map((entry) => textOf(entry, "an annotation entry")),
      };
    });
    return { policy, hitPolicy: policyName, ...(collected === undefined ? {} : { aggregation: collected }), inputs, outputs, annotations, rules };
  };

  const nodes: DmnNode[] = [];
  const byId = new Map<string, DmnNode>();
  const holders: { element: XmlElement; key: number }[] = [];
  /** The kinds that the engine does not draw, each with its first element and its count. */
  const unknown = new WarningKinds<{ element: XmlElement; count: number; what: (count: number) => string }>();
  const note = (name: string, element: XmlElement, what: (count: number) => string): void => {
    const entry = unknown.kept.get(name);
    if (entry === undefined) unknown.add(name, { element, count: 1, what });
    else entry.count += 1;
  };
  let positions = false;

  for (const child of root.children) {
    if (child.namespace !== namespace) {
      if (child.local === "DMNDI") positions = true;
      continue;
    }
    const kind = NODE_KINDS.get(child.local);
    if (kind === undefined) {
      if (!NO_SHAPE.has(child.local)) note(`element ${child.local}`, child, (count) => `the engine does not draw the element ${shownName(child.local)} (${count} in the file)`);
      continue;
    }
    const id = xmlAttribute(child, "id");
    const node: DmnNode = { key: nodes.length, kind, name: xmlAttribute(child, "name") ?? id ?? "" };
    if (id !== undefined) {
      if (byId.has(id)) fail(child, `the id "${shownName(id)}" is on two elements of the file`);
      node.id = id;
      byId.set(id, node);
    }
    nodes.push(node);
    if (kind !== "input") holders.push({ element: child, key: node.key });
    if (kind !== "decision") continue;
    const table = children(child, "decisionTable")[0];
    if (table !== undefined) {
      node.table = readTable(table);
      continue;
    }
    const logic = child.children.find((part) => part.namespace === namespace && !NOT_LOGIC.has(part.local));
    if (logic !== undefined) note(`logic ${logic.local}`, logic, (count) => `the engine draws no table for the logic ${shownName(logic.local)} (${count} in the file)`);
  }
  if (nodes.length === 0) fail(root, "the file holds no decision, no input data, no business knowledge model and no knowledge source");

  const requirements: DmnRequirement[] = [];
  let external = 0;
  let firstExternal: XmlElement | undefined;
  for (const { element, key } of holders) {
    for (const child of element.children) {
      const requirement = child.namespace === namespace ? REQUIREMENTS.get(child.local) : undefined;
      if (requirement === undefined) continue;
      const named = child.children.find((part) => part.namespace === namespace && requirement.children.has(part.local));
      if (named === undefined) return fail(child, `the ${child.local} has no ${[...requirement.children.keys()].join(", no ")}`);
      const href = xmlAttribute(named, "href");
      if (href === undefined) return fail(named, `the ${named.local} has no href`);
      if (!href.startsWith("#")) {
        external += 1;
        firstExternal ??= named;
        continue;
      }
      const target = byId.get(href.slice(1));
      if (target === undefined) return fail(named, `the href "${shownName(href)}" of the ${named.local} names no element of the file`);
      const wanted = requirement.children.get(named.local)!;
      if (target.kind !== wanted) fail(named, `the href "${shownName(href)}" of the ${named.local} names ${KIND_NAMES[target.kind]}, not ${KIND_NAMES[wanted]}`);
      requirements.push({ kind: requirement.kind, from: target.key, to: key });
    }
  }

  if (positions) addWarning(warnings, "the engine does not use the diagram positions of the file; the engine sets the layout");
  if (firstExternal !== undefined) {
    addWarning(warnings, `line ${xmlPosition(source, firstExternal.offset).line}: the engine draws no requirement for an href to another file (${external} in the file)`);
  }
  // The kinds are in the order of the file, so one pass of the source gives the line of each kind.
  const kinds = [...unknown.kept.values()];
  const lines = xmlLines(source, kinds.map((kind) => kind.element.offset));
  kinds.forEach(({ count, what }, index) => {
    warnings.push(`line ${lines[index]}: ${what(count)}`);
  });
  const summary = unknown.summary();
  if (summary !== undefined) warnings.push(summary);
  warnings.push(...omittedElements(root, ({ local }) => local === "description" ? local : undefined));
  return { version, name: xmlAttribute(root, "name") ?? "", nodes, requirements, warnings };
}
