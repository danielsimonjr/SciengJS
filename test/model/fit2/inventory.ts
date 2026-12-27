import { geometry, positions as mesh } from "./geometry.ts";
import { science, positions as data } from "./science.ts";
import { structures, positions as diagrams } from "./structures.ts";
import { documents, documentPositions } from "./documents.ts";
import { geometrySize, geometryCaps, geometryNotes } from "./geometry-size.ts";
import { scienceSize, scienceCaps, scienceNotes } from "./science-size.ts";
import { structuresSize, structuresCaps, structuresNotes } from "./structures-size.ts";
import { documentsSize, documentsCaps, documentsNotes } from "./documents-size.ts";

export const readers = { ...structures, ...geometry, ...science, ...documents };
export const positions = new Set([...mesh, ...data, ...diagrams, ...documentPositions]);
export const caps = { ...structuresCaps, ...geometryCaps, ...scienceCaps, ...documentsCaps };
export const generate = { ...structuresSize, ...geometrySize, ...scienceSize, ...documentsSize };
export const method = { ...structuresNotes, ...geometryNotes, ...scienceNotes, ...documentsNotes };
export const minimum = 40;
export function targets(type: string) {
  const cap = caps[type];
  return cap ? [Math.floor(cap.bytes / 10), cap.bytes] : [102400,1048576];
}
