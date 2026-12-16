import type { SolidNode as StructureNode } from "../structure/types.ts";
import type { CadDocument, CadNode } from "./cad-document.ts";

/** The scalar fields and the vector fields of a node that the output keeps, in the order of the output. */
const KEPT_FIELDS = ["size", "center", "radius", "radius1", "radius2", "height", "segments", "twist", "scale", "divisions", "degrees", "offset", "angles", "factor", "normal"] as const;

/** The fields of a node that the output gives as a count of their items. */
const COUNTED_FIELDS = ["points", "faces"] as const;

/** The children of a node of the document: the list of a boolean node, the one child of another node, or none. */
function childrenOf(node: CadNode): CadNode[] {
  const holder = node as { children?: CadNode[]; child?: CadNode };
  if (Array.isArray(holder.children)) return holder.children;
  return holder.child === undefined ? [] : [holder.child];
}

/** A copy of a field value: a list becomes a new list, so that the output shares no list with the document. */
function copyOf(value: unknown): unknown {
  return Array.isArray(value) ? [...(value as unknown[])] : value;
}

/**
 * The flat node list of a checked CAD document: the parent before its children, the root first. Each node keeps its
 * type, its name, its colour and its scalar and vector fields. `children` holds the positions of its children in the
 * list. A list of points or of faces becomes its count. The walk uses its own stack, so a deep tree cannot fill the
 * call stack, and the flat list needs no deep JSON.
 */
export function solidNodes(document: CadDocument): StructureNode[] {
  const out: StructureNode[] = [];
  const stack: { node: CadNode; parent: StructureNode | undefined }[] = [{ node: document.model, parent: undefined }];
  while (stack.length > 0) {
    const { node, parent } = stack.pop()!;
    const source = node as unknown as Record<string, unknown>;
    const entry: StructureNode = { type: node.type };
    if (node.name !== undefined) entry.name = node.name;
    if (node.color !== undefined) entry.color = [...node.color];
    for (const field of KEPT_FIELDS) if (source[field] !== undefined) entry[field] = copyOf(source[field]);
    for (const field of COUNTED_FIELDS) if (Array.isArray(source[field])) entry[field] = (source[field] as unknown[]).length;
    if (parent !== undefined) (parent.children ??= []).push(out.length);
    out.push(entry);
    const children = childrenOf(node);
    for (let i = children.length - 1; i >= 0; i--) stack.push({ node: children[i]!, parent: entry });
  }
  return out;
}
