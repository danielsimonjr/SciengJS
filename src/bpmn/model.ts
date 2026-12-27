/**
 * The BPMN mapper. It reads the tree of the XML reader and gives the model of the drawing: the tasks, the events, the
 * gateways, the sub-processes and the sequence flows of the first process, or of the process of each participant of a
 * collaboration. A participant is a pool. The mapper also reads the lanes, the message flows and, through the reader
 * of `di.ts`, the positions of the file. The mapper compares the namespace URI and the local name of an element, never
 * its prefix.
 */
import { omittedElements } from "../xml/omissions.ts";
import { WarningKinds } from "../diagnostics.ts";
import { inputError, RenderError } from "../errors.ts";
import { BPMNDI_NAMESPACE, readDiagram, type BpmnDiagram, type DiagramTarget } from "./di.ts";
import { readXml, shownName, xmlAttribute, xmlLines, xmlPosition, type XmlElement } from "../xml/strict.ts";

/** The namespace of the BPMN 2.0 model elements. */
export const BPMN_NAMESPACE = "http://www.omg.org/spec/BPMN/20100524/MODEL";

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

/** One frame of the drawing: a pool or a lane. Its key is in the number range of the elements. */
export interface BpmnFrame {
  key: number;
  kind: "pool" | "lane";
  /** The name of the participant or the lane, or the empty text. */
  name: string;
  /** The keys of the elements at the top level of the process that are in this frame and in no frame in it. */
  nodes: number[];
  /** The lanes in this frame. */
  frames: BpmnFrame[];
}

/** The model of one BPMN file: the first process, or the process of each participant of the first collaboration. */
export interface BpmnModel {
  /** The name of the process or the collaboration, or the empty text. */
  name: string;
  /** The elements at the top level of each drawn process, in the order of the pools. */
  nodes: BpmnNode[];
  flows: BpmnFlow[];
  attachments: BpmnAttachment[];
  /** The pools of a file with a collaboration, or the lanes of the process. A file with no pool and no lane has no frames. */
  frames?: BpmnFrame[];
  /** The message flows of a file with pools. An end is the key of an element or of a pool. */
  messages?: BpmnFlow[];
  /** The positions of the file, when each drawn element has a position. */
  diagram?: BpmnDiagram;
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

/** The ids at the top level of one drawn process, and its lane sets. */
interface Scope {
  ids: Map<string, number>;
  laneSets: XmlElement[];
}

/** Reads one BPMN 2.0 source into the model of its drawing. */
export function readBpmn(source: string): BpmnModel {
  const document = readXml(source);
  const warnings = [...document.warnings];
  const fail = (element: XmlElement, message: string): never => {
    const position = xmlPosition(source, element.offset);
    throw inputError(position.line, message, position.column);
  };
  const limit = (element: XmlElement, message: string): never => {
    const position = xmlPosition(source, element.offset);
    throw new RenderError("E_LIMIT", `line ${position.line}: ${message}`, { ...position, limit: "unregistered" });
  };

  const root = document.root;
  if (!isBpmn(root, "definitions")) fail(root, `the root element must be definitions in the namespace ${BPMN_NAMESPACE}`);
  const processes = root.children.filter((child) => isBpmn(child, "process"));
  const process = processes[0];
  if (process === undefined) return fail(root, "the file holds no process");
  const collaborations = root.children.filter((child) => isBpmn(child, "collaboration"));
  const collaboration = collaborations[0];
  const participants = collaboration === undefined ? [] : collaboration.children.filter((child) => isBpmn(child, "participant"));
  const pooled = participants.length > 0;
  if (collaborations.length > 1) warnings.push(`the file holds ${collaborations.length} collaborations; the engine draws the first collaboration only`);
  if (collaboration !== undefined && !pooled) warnings.push("the collaboration holds no participant; the engine draws the first process");
  if (!pooled && processes.length > 1) warnings.push(`the file holds ${processes.length} processes; the engine draws the first process only`);

  const keys = new Map<string, number>();
  /** The key of the pool of each element. A file with no pool has no entry. */
  const owners = new Map<number, number>();
  const flowElements: XmlElement[] = [];
  const boundaries: { element: XmlElement; key: number }[] = [];
  const unknown = new WarningKinds<{ element: XmlElement; count: number; place: string }>();
  let lanes = false;
  let nextKey = 0;

  /** Counts one element that the engine does not draw, for the warning of its kind. */
  const skip = (child: XmlElement, place: string): void => {
    const name = `${place}{${child.namespace}}${child.local}`;
    const entry = unknown.kept.get(name);
    if (entry === undefined) unknown.add(name, { element: child, count: 1, place });
    else entry.count += 1;
  };

  /**
   * Reads the elements of a process or a sub-process. The XML reader bounds the depth of this walk. A process has a
   * scope and a sub-process has none.
   */
  const readContainer = (container: XmlElement, scope?: Scope, owner?: number): BpmnNode[] => {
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
        if (known && local === "laneSet") {
          if (scope === undefined) lanes = true;
          else scope.laneSets.push(child);
        } else if (!known || !NO_SHAPE.has(local)) skip(child, "process");
        continue;
      }
      const key = nextKey;
      nextKey += 1;
      const id = xmlAttribute(child, "id");
      if (id !== undefined) {
        if (keys.has(id)) fail(child, `the id "${shownName(id)}" is on two elements of the process`);
        keys.set(id, key);
        if (scope !== undefined) scope.ids.set(id, key);
      }
      if (owner !== undefined) owners.set(key, owner);
      const node: BpmnNode = { key, kind, name: xmlAttribute(child, "name") ?? "" };
      const marker = GATEWAYS.get(local);
      if (marker !== undefined) node.marker = marker;
      if (local === "boundaryEvent") boundaries.push({ element: child, key });
      nodes.push(node);
      if (kind === "subprocess") node.nodes = readContainer(child, undefined, owner);
    }
    return nodes;
  };

  const laneKeys = new Map<string, number>();
  /**
   * Reads the lanes of one lane set. `claimed` holds each element that a lane of the process has. `held` gets each
   * element that these lanes and the lanes in them have. The XML reader bounds the depth of this walk.
   */
  const readLanes = (laneSet: XmlElement, scope: Scope, claimed: Set<number>, held: Set<number>): BpmnFrame[] => {
    const frames: BpmnFrame[] = [];
    for (const lane of laneSet.children) {
      if (!isBpmn(lane, "lane")) continue;
      const key = nextKey;
      nextKey += 1;
      const id = xmlAttribute(lane, "id");
      if (id !== undefined && !laneKeys.has(id)) laneKeys.set(id, key);
      const inside = new Set<number>();
      const inner: BpmnFrame[] = [];
      for (const child of lane.children) if (isBpmn(child, "childLaneSet")) inner.push(...readLanes(child, scope, claimed, inside));
      const nodes: number[] = [];
      for (const ref of lane.children) {
        if (!isBpmn(ref, "flowNodeRef")) continue;
        const name = ref.text.trim();
        const node = scope.ids.get(name);
        if (node === undefined) return fail(ref, `the flowNodeRef "${shownName(name)}" names no drawn element at the top level of its process`);
        if (inside.has(node)) continue;
        if (claimed.has(node)) fail(ref, `two lanes hold the element "${shownName(name)}"`);
        claimed.add(node);
        inside.add(node);
        nodes.push(node);
      }
      for (const node of inside) held.add(node);
      frames.push({ key, kind: "lane", name: xmlAttribute(lane, "name") ?? "", nodes, frames: inner });
    }
    return frames;
  };

  /** Reads one drawn process: its elements, its lanes, and the keys of the elements that no lane has. */
  const readProcess = (element: XmlElement, owner?: number): { nodes: BpmnNode[]; frames: BpmnFrame[]; loose: number[] } => {
    const scope: Scope = { ids: new Map(), laneSets: [] };
    const nodes = readContainer(element, scope, owner);
    const claimed = new Set<number>();
    const frames: BpmnFrame[] = [];
    for (const laneSet of scope.laneSets) frames.push(...readLanes(laneSet, scope, claimed, new Set()));
    return { nodes, frames, loose: nodes.map((node) => node.key).filter((key) => !claimed.has(key)) };
  };

  let name = xmlAttribute(process, "name") ?? "";
  let nodes: BpmnNode[] = [];
  let frames: BpmnFrame[] = [];
  const pools = new Map<string, number>();
  if (!pooled) {
    const drawn = readProcess(process);
    nodes = drawn.nodes;
    frames = drawn.frames;
    if (nodes.length === 0) fail(process, "the process holds no element that the engine draws");
  } else {
    name = xmlAttribute(collaboration!, "name") ?? "";
    const byId = new Map<string, XmlElement>();
    for (const item of processes) {
      const id = xmlAttribute(item, "id");
      if (id !== undefined && !byId.has(id)) byId.set(id, item);
    }
    const used = new Set<XmlElement>();
    for (const child of collaboration!.children) {
      if (!isBpmn(child, "participant")) {
        if (!isBpmn(child, "messageFlow") && (child.namespace !== BPMN_NAMESPACE || !NO_SHAPE.has(child.local))) skip(child, "collaboration");
        continue;
      }
      const key = nextKey;
      nextKey += 1;
      const id = xmlAttribute(child, "id");
      if (id !== undefined) {
        if (pools.has(id)) fail(child, `the id "${shownName(id)}" is on two participants`);
        pools.set(id, key);
      }
      const frame: BpmnFrame = { key, kind: "pool", name: xmlAttribute(child, "name") ?? "", nodes: [], frames: [] };
      frames.push(frame);
      const ref = xmlAttribute(child, "processRef");
      if (ref === undefined) continue;
      const target = byId.get(ref);
      if (target === undefined) return fail(child, `the processRef "${shownName(ref)}" of the participant names no process of the file`);
      if (used.has(target)) fail(child, `two participants name the process "${shownName(ref)}"`);
      used.add(target);
      const drawn = readProcess(target, key);
      nodes.push(...drawn.nodes);
      frame.nodes = drawn.loose;
      frame.frames = drawn.frames;
    }
    const rest = processes.length - used.size;
    if (rest > 0) warnings.push(`no participant names ${rest} ${rest === 1 ? "process of the file; the engine does not draw it" : "processes of the file; the engine does not draw them"}`);
  }

  /** The key of the drawn element that an attribute of `element` names. */
  const reference = (element: XmlElement, attribute: string): number => {
    const id = xmlAttribute(element, attribute);
    if (id === undefined) return fail(element, `the ${element.local} has no ${attribute}`);
    const key = keys.get(id);
    if (key === undefined) return fail(element, `the ${attribute} "${shownName(id)}" of the ${element.local} names no drawn element of the process`);
    return key;
  };
  const flows = flowElements.map((element) => {
    const flow = { source: reference(element, "sourceRef"), target: reference(element, "targetRef"), name: xmlAttribute(element, "name") ?? "" };
    if (owners.get(flow.source) !== owners.get(flow.target)) fail(element, "the two ends of the sequenceFlow are in two processes");
    return flow;
  });
  const attachments = boundaries.map(({ element, key }) => ({ event: key, host: reference(element, "attachedToRef") }));

  /** The key of the drawn element or the pool that an attribute of a message flow names. */
  const messageEnd = (element: XmlElement, attribute: string): number => {
    const id = xmlAttribute(element, attribute);
    if (id === undefined) return fail(element, `the messageFlow has no ${attribute}`);
    const key = keys.get(id) ?? pools.get(id);
    if (key === undefined) return fail(element, `the ${attribute} "${shownName(id)}" of the messageFlow names no drawn element of a pool and no participant`);
    return key;
  };
  const messageElements = pooled ? collaboration!.children.filter((child) => isBpmn(child, "messageFlow")) : [];
  const messages = messageElements.map((element) => {
    const flow = { source: messageEnd(element, "sourceRef"), target: messageEnd(element, "targetRef"), name: xmlAttribute(element, "name") ?? "" };
    if ((owners.get(flow.source) ?? flow.source) === (owners.get(flow.target) ?? flow.target)) fail(element, "the two ends of the messageFlow are in one pool");
    return flow;
  });

  if (lanes) warnings.push("the engine draws no lane of a sub-process");
  // One pass of the source gives the line of each kind, so the kinds go in the order of the file.
  const kinds = [...unknown.kept.values()].sort((a, b) => a.element.offset - b.element.offset);
  const lines = xmlLines(source, kinds.map((kind) => kind.element.offset));
  kinds.forEach(({ element, count, place }, index) => {
    warnings.push(`line ${lines[index]}: the engine does not draw the element ${shownName(element.local)} (${count} in the ${place})`);
  });

  const summary = unknown.summary();
  if (summary !== undefined) warnings.push(summary);
  warnings.push(...omittedElements(root, ({ local }) => local === "documentation" || local === "extensionElements" ? local : undefined));
  const model: BpmnModel = { name, nodes, flows, attachments, warnings };
  if (frames.length > 0) model.frames = frames;
  if (pooled) model.messages = messages;
  if (root.children.some((child) => child.namespace === BPMNDI_NAMESPACE && child.local === "BPMNDiagram")) {
    const targets = new Map<string, DiagramTarget>();
    flowElements.forEach((element, index) => targets.set(xmlAttribute(element, "id") ?? "", { kind: "flow", index }));
    messageElements.forEach((element, index) => targets.set(xmlAttribute(element, "id") ?? "", { kind: "message", index }));
    for (const map of [laneKeys, pools, keys]) for (const [id, index] of map) targets.set(id, { kind: "shape", index });
    targets.delete("");
    const read = readDiagram({ root, model, targets, keys: nextKey, fail, limit });
    if (read.diagram !== undefined) model.diagram = read.diagram;
    warnings.push(...read.warnings);
  }
  return model;
}
