/**
 * The reader of the diagram positions of a BPMN file (BPMN diagram interchange). It reads the shapes and the edges of
 * the first plane of the first diagram. Each number is a strict decimal number in a fixed range. Each reference names
 * an element of the file. The positions are complete when each drawn element has one. Only then the reader gives a
 * diagram, and the SVG writer of the stage draws it. The work is linear in the elements of the file.
 */
import { shownName, xmlAttribute, type XmlElement } from "../xml/strict.ts";
import type { BpmnFrame, BpmnModel, BpmnNode } from "./model.ts";

/** The namespace of the BPMN 2.0 diagram interchange: `BPMNDiagram`, `BPMNPlane`, `BPMNShape`, `BPMNEdge` and `BPMNLabel`. */
export const BPMNDI_NAMESPACE = "http://www.omg.org/spec/BPMN/20100524/DI";
/** The namespace of `Bounds`. */
export const DC_NAMESPACE = "http://www.omg.org/spec/DD/20100524/DC";
/** The namespace of `waypoint`. */
export const DI_NAMESPACE = "http://www.omg.org/spec/DD/20100524/DI";

/** The longest text of one number, in characters. */
export const MAX_BPMN_NUMBER = 32;
/** The largest absolute value of one number of the diagram. */
export const MAX_BPMN_COORDINATE = 1000000;
/** The largest width and the largest height of the page, in units of the file. */
export const MAX_BPMN_PAGE = 20000;

/** A rectangle of the diagram. */
export interface BpmnBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** A point of the diagram. */
export interface BpmnPoint {
  x: number;
  y: number;
}

/** The position of one element, pool or lane. */
export interface BpmnShape {
  bounds: BpmnBounds;
  /** The bounds of the label, when the file gives them. */
  label?: BpmnBounds;
  /** Whether the file shows a sub-process open. */
  expanded: boolean;
  /** Whether a pool or a lane goes from left to right. */
  horizontal: boolean;
}

/** The position of one flow. */
export interface BpmnEdge {
  /** Two or more waypoints. */
  points: BpmnPoint[];
  /** The bounds of the label, when the file gives them. */
  label?: BpmnBounds;
}

/** The complete positions of one model. */
export interface BpmnDiagram {
  /** The shape of each element, pool and lane, by its key. An element in a closed sub-process has no shape. */
  shapes: (BpmnShape | undefined)[];
  /** The edge of each sequence flow of the model, by its index. A flow with an end in a closed sub-process has none. */
  flows: (BpmnEdge | undefined)[];
  /** The edge of each message flow of the model, by its index. */
  messages: (BpmnEdge | undefined)[];
  /** The smallest rectangle around each used shape, each used label and each waypoint. */
  page: BpmnBounds;
  /** The number of the elements in closed sub-processes. The engine does not draw them. */
  hidden: number;
}

/** The thing of the model that an id names: an element, a pool or a lane by its key, or a flow by its index. */
export interface DiagramTarget {
  kind: "shape" | "flow" | "message";
  index: number;
}

/** The input of the reader. */
export interface DiagramInput {
  /** The `definitions` element. */
  root: XmlElement;
  model: BpmnModel;
  /** The target of each id of a drawn thing. */
  targets: ReadonlyMap<string, DiagramTarget>;
  /** The number of keys of the model. */
  keys: number;
  /** Rejects with E_INPUT at the element. */
  fail: (element: XmlElement, message: string) => never;
  /** Rejects with E_LIMIT at the element. */
  limit: (element: XmlElement, message: string) => never;
}

const DECIMAL = /^[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?$/;

/**
 * Reads one decimal number: an optional sign, digits, an optional fraction and an optional exponent. Each other text
 * gives undefined, also a text that is longer than `MAX_BPMN_NUMBER` and a number that is too large for a double.
 */
export function readDecimal(text: string): number | undefined {
  if (text.length > MAX_BPMN_NUMBER || !DECIMAL.test(text)) return undefined;
  const value = Number(text);
  return Number.isFinite(value) ? value : undefined;
}

const isDi = (element: XmlElement, local: string): boolean => element.namespace === BPMNDI_NAMESPACE && element.local === local;

/** Each `id` of the file outside its diagrams. The walk has an explicit stack. */
function fileIds(root: XmlElement): Set<string> {
  const ids = new Set<string>();
  const stack = [root];
  while (stack.length > 0) {
    const element = stack.pop()!;
    const id = xmlAttribute(element, "id");
    if (id !== undefined) ids.add(id);
    for (const child of element.children) if (!isDi(child, "BPMNDiagram")) stack.push(child);
  }
  return ids;
}

/**
 * Reads the positions of the file for a model. The result has the diagram when the positions are complete, and one
 * warning when they are not. A bad number and a bad reference reject.
 */
export function readDiagram(input: DiagramInput): { diagram?: BpmnDiagram; warnings: string[] } {
  const { root, model, targets, fail, limit } = input;
  const warnings: string[] = [];
  const diagrams = root.children.filter((child) => isDi(child, "BPMNDiagram"));
  if (diagrams.length > 1) warnings.push(`the file holds ${diagrams.length} diagrams; the engine reads the first diagram only`);
  const plane = diagrams[0]!.children.find((child) => isDi(child, "BPMNPlane"));
  const ids = fileIds(root);

  /** Reads one number of an element. */
  const number = (element: XmlElement, attribute: string): number => {
    const text = xmlAttribute(element, attribute);
    if (text === undefined) return fail(element, `the ${element.local} has no ${attribute}`);
    const value = readDecimal(text);
    if (value === undefined) return fail(element, `the ${attribute} "${shownName(text)}" of the ${element.local} is not a decimal number`);
    if (Math.abs(value) > MAX_BPMN_COORDINATE) limit(element, `the ${attribute} of the ${element.local} is outside the range from -${MAX_BPMN_COORDINATE} to ${MAX_BPMN_COORDINATE}`);
    return value;
  };
  /** Reads one side of a rectangle. */
  const side = (element: XmlElement, attribute: string): number => {
    const value = number(element, attribute);
    if (!(value > 0)) fail(element, `the ${attribute} of the Bounds must be larger than 0`);
    return value;
  };
  /** Reads the first `Bounds` child of an element, or gives undefined. */
  const bounds = (parent: XmlElement): BpmnBounds | undefined => {
    const element = parent.children.find((child) => child.namespace === DC_NAMESPACE && child.local === "Bounds");
    if (element === undefined) return undefined;
    return { x: number(element, "x"), y: number(element, "y"), width: side(element, "width"), height: side(element, "height") };
  };
  /** Reads the bounds of the label of a shape or an edge, or gives undefined. */
  const label = (parent: XmlElement): BpmnBounds | undefined => {
    const element = parent.children.find((child) => isDi(child, "BPMNLabel"));
    return element === undefined ? undefined : bounds(element);
  };
  /** Reads an attribute that is `true` or `false`. */
  const flag = (element: XmlElement, attribute: string, missing: boolean): boolean => {
    const text = xmlAttribute(element, attribute);
    if (text === undefined) return missing;
    if (text !== "true" && text !== "false") fail(element, `the ${attribute} "${shownName(text)}" of the BPMNShape is not true or false`);
    return text === "true";
  };
  /** The target of the `bpmnElement` of a shape or an edge, or undefined for an element that the engine does not draw. */
  const target = (element: XmlElement): DiagramTarget | undefined => {
    const id = xmlAttribute(element, "bpmnElement");
    if (id === undefined) return fail(element, `the ${element.local} has no bpmnElement`);
    const found = targets.get(id);
    if (found === undefined && !ids.has(id)) fail(element, `the bpmnElement "${shownName(id)}" of the ${element.local} names no element of the file`);
    return found;
  };

  const shapes: (BpmnShape | undefined)[] = Array.from({ length: input.keys }, () => undefined);
  const flows: (BpmnEdge | undefined)[] = model.flows.map(() => undefined);
  const messages: (BpmnEdge | undefined)[] = (model.messages ?? []).map(() => undefined);
  if (plane !== undefined) {
    const planeElement = xmlAttribute(plane, "bpmnElement");
    if (planeElement !== undefined && !ids.has(planeElement)) fail(plane, `the bpmnElement "${shownName(planeElement)}" of the BPMNPlane names no element of the file`);
    for (const child of plane.children) {
      if (isDi(child, "BPMNShape")) {
        const found = target(child);
        const id = shownName(xmlAttribute(child, "bpmnElement")!);
        const box = bounds(child);
        if (box === undefined) return fail(child, "the BPMNShape has no Bounds");
        const shape: BpmnShape = { bounds: box, expanded: flag(child, "isExpanded", false), horizontal: flag(child, "isHorizontal", true) };
        const text = label(child);
        if (text !== undefined) shape.label = text;
        if (found === undefined) continue;
        if (found.kind !== "shape") fail(child, `the BPMNShape names the flow "${id}"`);
        if (shapes[found.index] !== undefined) fail(child, `two shapes of the plane name the element "${id}"`);
        shapes[found.index] = shape;
      } else if (isDi(child, "BPMNEdge")) {
        const found = target(child);
        const id = shownName(xmlAttribute(child, "bpmnElement")!);
        const points = child.children.filter((item) => item.namespace === DI_NAMESPACE && item.local === "waypoint").map((item) => ({ x: number(item, "x"), y: number(item, "y") }));
        if (points.length < 2) fail(child, "the BPMNEdge has fewer than 2 waypoints");
        const edge: BpmnEdge = { points };
        const text = label(child);
        if (text !== undefined) edge.label = text;
        if (found === undefined) continue;
        if (found.kind === "shape") fail(child, `the BPMNEdge names the element "${id}", which is not a flow`);
        const list = found.kind === "flow" ? flows : messages;
        if (list[found.index] !== undefined) fail(child, `two edges of the plane name the flow "${id}"`);
        list[found.index] = edge;
      }
    }
  }

  // The complete check. An element in a closed sub-process needs no position, and its shape is not used.
  let need = 0;
  let have = 0;
  let hidden = 0;
  const closed = new Set<number>();
  /** Counts the elements of one container. The XML reader bounds the depth of this walk. */
  const count = (nodes: readonly BpmnNode[], inClosed: boolean): void => {
    for (const node of nodes) {
      const shape = shapes[node.key];
      if (inClosed) {
        hidden += 1;
        closed.add(node.key);
        shapes[node.key] = undefined;
      } else {
        need += 1;
        if (shape !== undefined) have += 1;
      }
      if (node.nodes !== undefined) count(node.nodes, inClosed || (shape !== undefined && !shape.expanded));
    }
  };
  count(model.nodes, false);
  const countFrames = (frames: readonly BpmnFrame[]): void => {
    for (const frame of frames) {
      need += 1;
      if (shapes[frame.key] !== undefined) have += 1;
      countFrames(frame.frames);
    }
  };
  countFrames(model.frames ?? []);
  const countEdges = (list: readonly { source: number; target: number }[], edges: (BpmnEdge | undefined)[]): void => {
    list.forEach((flow, index) => {
      if (closed.has(flow.source) || closed.has(flow.target)) {
        edges[index] = undefined;
        return;
      }
      need += 1;
      if (edges[index] !== undefined) have += 1;
    });
  };
  countEdges(model.flows, flows);
  countEdges(model.messages ?? [], messages);
  if (have < need) {
    warnings.push(`the diagram of the file gives a position to ${have} of ${need} drawn elements; the graph stage sets the layout`);
    return { warnings };
  }
  if (hidden > 0) warnings.push(`the diagram shows a sub-process closed; the engine does not draw the ${hidden} ${hidden === 1 ? "element" : "elements"} in it`);

  // The page. The positions are complete, so the model has one element or more, and the page has one shape or more.
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  const grow = (box: BpmnBounds | undefined): void => {
    if (box === undefined) return;
    left = Math.min(left, box.x);
    top = Math.min(top, box.y);
    right = Math.max(right, box.x + box.width);
    bottom = Math.max(bottom, box.y + box.height);
  };
  for (const shape of shapes) {
    grow(shape?.bounds);
    grow(shape?.label);
  }
  for (const edge of [...flows, ...messages]) {
    grow(edge?.label);
    for (const point of edge?.points ?? []) grow({ x: point.x, y: point.y, width: 0, height: 0 });
  }
  const page = { x: left, y: top, width: right - left, height: bottom - top };
  if (page.width > MAX_BPMN_PAGE || page.height > MAX_BPMN_PAGE) {
    limit(plane!, `the page of the diagram is ${page.width} wide and ${page.height} high; the limit is ${MAX_BPMN_PAGE}`);
  }
  return { diagram: { shapes, flows, messages, page, hidden }, warnings };
}
