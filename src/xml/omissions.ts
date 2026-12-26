import type { XmlElement } from "./strict.ts";

/**
 * Counts omitted elements in document order. Each reader supplies a fixed set of warning names. The strict XML
 * reader bounds the depth. Ignore a subtree of another namespace, for example an embedded drawing.
 */
export function omittedElements(root: XmlElement, kind: (child: XmlElement, parent: XmlElement) => string | undefined): string[] {
  const counts = new Map<string, number>();
  const visit = (parent: XmlElement): void => {
    for (const child of parent.children) {
      if (child.namespace !== root.namespace) continue;
      const name = kind(child, parent);
      if (name !== undefined) counts.set(name, (counts.get(name) ?? 0) + 1);
      if (child.children.length > 0) visit(child);
    }
  };
  visit(root);
  return [...counts].map(([name, count]) => `the reader ignores ${name} (${count} in the file)`);
}
