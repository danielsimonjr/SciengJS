/**
 * The 3MF writer of the mesh stage (design section "CAD"). The output is a 3MF Core package: a ZIP archive with
 * the parts `[Content_Types].xml`, `_rels/.rels` and `3D/3dmodel.model`. The ZIP module stores each part without
 * compression, with a fixed date, so the same meshes always give the same bytes.
 */
import { RenderError } from "../errors.ts";
import { escapeXml } from "../svg/safe.ts";
import { assertFinite } from "./finite.ts";
import { DEFAULT_COLOUR, materialName, triangleGroups } from "./glb.ts";
import type { CadMesh } from "./read.ts";
import { writeStoredZip } from "./zip.ts";

const XML_DECLARATION = '<?xml version="1.0" encoding="UTF-8"?>';

const CONTENT_TYPES =
  XML_DECLARATION +
  '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
  '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
  '<Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>' +
  "</Types>";

const RELATIONSHIPS =
  XML_DECLARATION +
  '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
  '<Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>' +
  "</Relationships>";

const MODEL_OPEN =
  XML_DECLARATION +
  '<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">';

/**
 * The bytes that a size bound counts per vertex, per triangle, per mesh, per colour and per code unit of a name
 * (the longest escape, `&quot;`, has six bytes), and the fixed part.
 */
const BOUND = { vertex: 120, triangle: 80, mesh: 200, colour: 100, nameUnit: 6, fixed: 4096 };

/**
 * Escapes a text for an attribute value of the 3MF model: the escape of `escapeXml`, and then a tab and a line
 * end become character references, so a reader keeps them. A character that XML does not allow becomes U+FFFD.
 */
export function escapeAttribute(text: string): string {
  return escapeXml(text)
    .replace(/\t/g, "&#9;")
    .replace(/\n/g, "&#10;")
    .replace(/\r/g, "&#13;");
}

/** The `#RRGGBBFF` text of a colour with channels from 0 to 1. */
function displayColor(colour: readonly number[]): string {
  const hex = colour.map((c) => Math.min(255, Math.max(0, Math.round(c * 255))).toString(16).toUpperCase().padStart(2, "0"));
  return `#${hex.join("")}FF`;
}

/** A float32 coordinate as text, with seven significant digits. */
const coordinate = (value: number): string => String(Number(value.toPrecision(7)));

/**
 * The vertices of a mesh with the vertices at one position joined, and the new index of each old vertex. The mesh of
 * the build splits each sharp edge into vertices with two normals, so a cube has 24 vertices. A 3MF consumer that
 * checks the solid needs each edge shared by two triangles, and this needs one vertex for one position. The text of the
 * coordinates is the key, so two vertices that a reader sees at one position are one vertex. The triangles keep their
 * order and their count.
 */
function weldedVertices(p: ArrayLike<number>): { vertices: string[]; slotOf: number[] } {
  const vertices: string[] = [];
  const slotByText = new Map<string, number>();
  const slotOf: number[] = [];
  for (let i = 0; i + 2 < p.length; i += 3) {
    const text = `<vertex x="${coordinate(p[i]!)}" y="${coordinate(p[i + 1]!)}" z="${coordinate(p[i + 2]!)}"/>`;
    let slot = slotByText.get(text);
    if (slot === undefined) {
      slot = vertices.length;
      slotByText.set(text, slot);
      vertices.push(text);
    }
    slotOf.push(slot);
  }
  return { vertices, slotOf };
}

/** The text of the 3D/3dmodel.model part. */
function modelXml(meshes: CadMesh[]): string {
  const bases: string[] = [];
  const baseOf = new Map<string, number>();
  const objects: string[] = [];
  const items: string[] = [];
  let nextId = 2;
  for (const mesh of meshes) {
    const triangles = mesh.indices.length / 3;
    if (triangles === 0) continue;
    const keyOf = new Array<string>(triangles);
    for (const group of triangleGroups(mesh)) {
      for (const t of group.triangles) keyOf[t] = group.key;
      if (!baseOf.has(group.key)) {
        baseOf.set(group.key, bases.length);
        bases.push(`<base name="${escapeAttribute(materialName(group))}" displaycolor="${displayColor(group.colour ?? DEFAULT_COLOUR)}"/>`);
      }
    }
    const p = mesh.positions;
    assertFinite("3mf", `mesh "${mesh.name}" positions`, p);
    const { vertices, slotOf } = weldedVertices(p);
    const ix = mesh.indices;
    const faces: string[] = [];
    for (let t = 0; t < triangles; t++) {
      const v = 3 * t;
      faces.push(`<triangle v1="${slotOf[ix[v]!]}" v2="${slotOf[ix[v + 1]!]}" v3="${slotOf[ix[v + 2]!]}" pid="1" p1="${baseOf.get(keyOf[t]!)}"/>`);
    }
    const id = nextId++;
    objects.push(
      `<object id="${id}" type="model" name="${escapeAttribute(mesh.name)}" pid="1" pindex="${baseOf.get(keyOf[0]!)}">` +
        `<mesh><vertices>${vertices.join("")}</vertices><triangles>${faces.join("")}</triangles></mesh></object>`,
    );
    items.push(`<item objectid="${id}"/>`);
  }
  if (objects.length === 0) throw new RenderError("E_INPUT", "the meshes hold no triangles");
  return (
    `${MODEL_OPEN}<resources><basematerials id="1">${bases.join("")}</basematerials>${objects.join("")}</resources>` +
    `<build>${items.join("")}</build></model>`
  );
}

/**
 * An upper bound of the size of the 3MF output of the meshes, in bytes, from the counts only. The backend compares the
 * bound with maxMemoryMb before the writer builds any text.
 */
export function threemfByteLength(meshes: CadMesh[]): number {
  let total = BOUND.fixed;
  for (const mesh of meshes) {
    total += BOUND.mesh + BOUND.nameUnit * mesh.name.length + BOUND.vertex * (mesh.positions.length / 3) + BOUND.triangle * (mesh.indices.length / 3);
    total += BOUND.colour * (mesh.faces.length + 1);
    // Each distinct group of colour and name is one material, and the name is written once for each material.
    const named = new Set<string>();
    for (const face of mesh.faces) {
      if (face.name === undefined) continue;
      const key = JSON.stringify([face.color, face.name]);
      if (named.has(key)) continue;
      named.add(key);
      total += BOUND.nameUnit * face.name.length;
    }
  }
  return total;
}

/**
 * Writes the meshes as one 3MF Core package. The writer skips a mesh with no triangle. If all meshes have no
 * triangle, the function rejects with E_INPUT, because a 3MF build holds at least one item.
 */
export function write3mf(meshes: CadMesh[]): Uint8Array {
  const encoder = new TextEncoder();
  return writeStoredZip([
    { name: "[Content_Types].xml", data: encoder.encode(CONTENT_TYPES) },
    { name: "_rels/.rels", data: encoder.encode(RELATIONSHIPS) },
    { name: "3D/3dmodel.model", data: encoder.encode(modelXml(meshes)) },
  ]);
}
