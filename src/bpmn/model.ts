/**
 * The BPMN mapper. It reads the tree of the XML reader and gives the model of the first process: the tasks, the
 * events, the gateways, the sub-processes and the sequence flows. The mapper compares the namespace URI and the local
 * name of an element, never its prefix.
 */
import { inputError } from "../errors.ts";
import { readXml, shownName, xmlAttribute, xmlLines, xmlPosition, type XmlElement } from "../xml/strict.ts";

/** The namespace of the BPMN 2.0 model elements. */
export const BPMN_NAMESPACE = "http://www.omg.org/spec/BPMN/20100524/MODEL";
/** The namespace of the BPMN 2.0 diagram interchange. */
const DIAGRAM_NAMESPACE = "http://www.omg.org/spec/BPMN/20100524/DI";

/** The kinds of a drawn element. */
export type BpmnNodeKind = "task" | "call" | "start" | "end" | "intermediate" | "gateway" | "subprocess";

/** One drawn element of the process. */
export interface BpmnNode {
  /** The number of the element in the order of the file, from 0. The DOT writer builds its identifiers from it. */
  key: number;
  kind: BpmnNodeKind;
  /** The name of the file, or the empty text. */
  name: string;
  /** The marker of a gateway. */
  marker?: string;
  /** The elements of a sub-process. */
  nodes?: BpmnNode[];
}

/** One sequence flow, between two elements by their keys. */
export interface BpmnFlow {
  source: number;
  target: number;
  name: string;
}

/** The link of a boundary event to the element that holds it, by their keys. */
export interface BpmnAttachment {
  event: number;
  host: number;
}

/** The model of the first process of a BPMN file. */
export interface BpmnModel {
  /** The name of the process, or the empty text. */
  name: string;
  nodes: BpmnNode[];
  flows: BpmnFlow[];
  attachments: BpmnAttachment[];
  warnings: string[];
}

const TASKS: ReadonlySet<string> = new Set(["task", "userTask", "serviceTask", "scriptTask", "manualTask", "businessRuleTask", "sendTask", "receiveTask"]);

const EVENTS: ReadonlyMap<string, BpmnNodeKind> = new Map([
  ["startEvent", "start"],
  ["endEvent", "end"],
  ["intermediateCatchEvent", "intermediate"],
  ["intermediateThrowEvent", "intermediate"],
  ["boundaryEvent", "intermediate"],
]);

/** The marker of each gateway. A marker is ASCII, because the font of the raster stage holds no symbol glyph. */
const GATEWAYS: ReadonlyMap<string, string> = new Map([
  ["exclusiveGateway", "X"],
  ["parallelGateway", "+"],
  ["inclusiveGateway", "O"],
  ["eventBasedGateway", "E"],
  ["complexGateway", "*"],
]);

const SUBPROCESSES: ReadonlySet<string> = new Set(["subProcess", "transaction", "adHocSubProcess"]);

/** The elements of a process that have no shape. The mapper ignores them with no warning. */
const NO_SHAPE: ReadonlySet<string> = new Set([
  "documentation",
  "extensionElements",
  "ioSpecification",
  "property",
  "incoming",
  "outgoing",
  "dataInputAssociation",
  "dataOutputAssociation",
  "multiInstanceLoopCharacteristics",
  "standardLoopCharacteristics",
]);

const isBpmn = (element: XmlElement, local: string): boolean => element.namespace === BPMN_NAMESPACE && element.local === local;

/** Reads one BPMN 2.0 source into the model of its first process. */
export function readBpmn(source: string): BpmnModel {
  const document = readXml(source);
  const warnings = [...document.warnings];
  const fail = (element: XmlElement, message: string): never => {
    const position = xmlPosition(source, element.offset);
    throw inputError(position.line, message, position.column);
  };

  const root = document.root;
  if (!isBpmn(root, "definitions")) fail(root, `the root element must be definitions in the namespace ${BPMN_NAMESPACE}`);
  const processes = root.children.filter((child) => isBpmn(child, "process"));
  const process = processes[0];
  if (process === undefined) return fail(root, "the file holds no process");
  if (root.children.some((child) => isBpmn(child, "collaboration"))) {
    warnings.push("the file holds a collaboration; the engine draws no pool, no lane and no message flow, and it draws the first process");
  }
  if (processes.length > 1) warnings.push(`the file holds ${processes.length} processes; the engine draws the first process only`);
  if (root.children.some((child) => child.namespace === DIAGRAM_NAMESPACE && child.local === "BPMNDiagram")) {
    warnings.push("the engine does not use the diagram positions of the file; the graph stage sets the layout");
  }

  const keys = new Map<string, number>();
  const flowElements: XmlElement[] = [];
  const boundaries: { element: XmlElement; key: number }[] = [];
  const unknown = new Map<string, { element: XmlElement; count: number }>();
  let lanes = false;
  let nextKey = 0;

  /** Reads the elements of a process or a sub-process. The XML reader bounds the depth of this walk. */
  const readContainer = (container: XmlElement): BpmnNode[] => {
    const nodes: BpmnNode[] = [];
    for (const child of container.children) {
      const local = child.local;
      const known = child.namespace === BPMN_NAMESPACE;
      if (known && local === "sequenceFlow") {
        flowElements.push(child);
        continue;
      }
      const kind: BpmnNodeKind | undefined = !known
        ? undefined
        : TASKS.has(local)
          ? "task"
          : local === "callActivity"
            ? "call"
            : GATEWAYS.has(local)
              ? "gateway"
              : SUBPROCESSES.has(local)
                ? "subprocess"
                : EVENTS.get(local);
      if (kind === undefined) {
        if (known && local === "laneSet") lanes = true;
        else if (!known || !NO_SHAPE.has(local)) {
          const name = `{${child.namespace}}${local}`;
          const entry = unknown.get(name);
          if (entry === undefined) unknown.set(name, { element: child, count: 1 });
          else entry.count += 1;
        }
        continue;
      }
      const key = nextKey;
      nextKey += 1;
      const id = xmlAttribute(child, "id");
      if (id !== undefined) {
        if (keys.has(id)) fail(child, `the id "${shownName(id)}" is on two elements of the process`);
        keys.set(id, key);
      }
      const node: BpmnNode = { key, kind, name: xmlAttribute(child, "name") ?? "" };
      const marker = GATEWAYS.get(local);
      if (marker !== undefined) node.marker = marker;
      if (local === "boundaryEvent") boundaries.push({ element: child, key });
      nodes.push(node);
      if (kind === "subprocess") node.nodes = readContainer(child);
    }
    return nodes;
  };

  const nodes = readContainer(process);
  if (nodes.length === 0) fail(process, "the process holds no element that the engine draws");

  /** The key of the drawn element that an attribute of `element` names. */
  const reference = (element: XmlElement, attribute: string): number => {
    const id = xmlAttribute(element, attribute);
    if (id === undefined) return fail(element, `the ${element.local} has no ${attribute}`);
    const key = keys.get(id);
    if (key === undefined) return fail(element, `the ${attribute} "${shownName(id)}" of the ${element.local} names no drawn element of the process`);
    return key;
  };
  const flows = flowElements.map((element) => ({
    source: reference(element, "sourceRef"),
    target: reference(element, "targetRef"),
    name: xmlAttribute(element, "name") ?? "",
  }));
  const attachments = boundaries.map(({ element, key }) => ({ event: key, host: reference(element, "attachedToRef") }));

  if (lanes) warnings.push("the engine draws no lane");
  // The kinds are in the order of the file, so one pass of the source gives the line of each kind.
  const kinds = [...unknown.values()];
  const lines = xmlLines(source, kinds.map((kind) => kind.element.offset));
  kinds.forEach(({ element, count }, index) => {
    warnings.push(`line ${lines[index]}: the engine does not draw the element ${shownName(element.local)} (${count} in the process)`);
  });
  return { name: xmlAttribute(process, "name") ?? "", nodes, flows, attachments, warnings };
}
