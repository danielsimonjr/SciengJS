// Builders of 3MF packages for the tests and the corpus of the 3MF reader. The XML is written by hand and the archive
// comes from the builder of zip-files.ts, so a test of the reader does not trust the 3MF writer.
import { BOX_INDICES, boxVertices } from "./mesh-files.ts";
import { zipFile, type ZipFileOptions, type ZipPart } from "./zip-files.ts";

export const CORE_NAMESPACE = "http://schemas.microsoft.com/3dmanufacturing/core/2015/02";
export const PRODUCTION_NAMESPACE = "http://schemas.microsoft.com/3dmanufacturing/production/2015/06";
export const MATERIAL_NAMESPACE = "http://schemas.microsoft.com/3dmanufacturing/material/2015/02";
export const MODEL_RELATIONSHIP = "http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel";
export const MODEL_CONTENT_TYPE = "application/vnd.ms-package.3dmanufacturing-3dmodel+xml";

const DECLARATION = '<?xml version="1.0" encoding="UTF-8"?>\n';

/** The `[Content_Types].xml` part of a package whose model part has the extension `model`. */
export const CONTENT_TYPES =
  DECLARATION +
  '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">\n' +
  ' <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>\n' +
  ` <Default Extension="model" ContentType="${MODEL_CONTENT_TYPE}"/>\n` +
  "</Types>\n";

/** The `_rels/.rels` part that names the model part. */
export function relationships(target = "/3D/3dmodel.model", more = ""): string {
  return (
    DECLARATION +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">\n' +
    more +
    ` <Relationship Target="${target}" Id="rel0" Type="${MODEL_RELATIONSHIP}"/>\n` +
    "</Relationships>\n"
  );
}

/** A model part: the root element with the given attributes around the body. Each element of the body is on its own line. */
export function model(body: string, attributes = 'unit="millimeter"'): string {
  return `${DECLARATION}<model ${attributes} xml:lang="en-US" xmlns="${CORE_NAMESPACE}">\n${body}</model>\n`;
}

/** The `mesh` element of a box with 8 vertices and 12 triangles. `triangle` gives more attributes of the triangle with the given number. */
export function boxMesh(size: [number, number, number] = [10, 20, 30], origin: [number, number, number] = [0, 0, 0], triangle: (t: number) => string = () => ""): string {
  const v = boxVertices(size, origin);
  let out = "  <mesh>\n   <vertices>\n";
  for (let i = 0; i < 8; i++) out += `    <vertex x="${v[3 * i]}" y="${v[3 * i + 1]}" z="${v[3 * i + 2]}"/>\n`;
  out += "   </vertices>\n   <triangles>\n";
  for (let t = 0; t < 12; t++) out += `    <triangle v1="${BOX_INDICES[3 * t]}" v2="${BOX_INDICES[3 * t + 1]}" v3="${BOX_INDICES[3 * t + 2]}"${triangle(t)}/>\n`;
  return out + "   </triangles>\n  </mesh>\n";
}

/** One `object` element with a box mesh. */
export function boxObject(id: number, attributes = "", size?: [number, number, number], origin?: [number, number, number], triangle?: (t: number) => string): string {
  return ` <object id="${id}"${attributes === "" ? "" : " " + attributes}>\n${boxMesh(size, origin, triangle)} </object>\n`;
}

/** A model with the given resources and build items. */
export function modelOf(resources: string, items: string, attributes?: string): string {
  return model(`<resources>\n${resources}</resources>\n<build>\n${items}</build>\n`, attributes);
}

/** A model with one box and one build item. */
export const BOX_MODEL = modelOf(boxObject(1, 'type="model" name="box"'), ' <item objectid="1"/>\n');

/** The parts of a package, and the ZIP options. A part with the value null is not in the package. */
export interface PackageOptions {
  contentTypes?: string | null;
  rels?: string | null;
  modelName?: string;
  /** The method of each part: 0 stores, 8 deflates. */
  method?: 0 | 8;
  /** A change of the model part of the archive. */
  modelPart?: Partial<ZipPart>;
  more?: ZipPart[];
  zip?: ZipFileOptions;
}

/** A 3MF package with the given model part. */
export function package3mf(modelXml: string | Uint8Array, options: PackageOptions = {}): Uint8Array {
  const encoder = new TextEncoder();
  const method = options.method ?? 0;
  const parts: ZipPart[] = [];
  if (options.contentTypes !== null) parts.push({ name: "[Content_Types].xml", data: encoder.encode(options.contentTypes ?? CONTENT_TYPES), method });
  if (options.rels !== null) parts.push({ name: "_rels/.rels", data: encoder.encode(options.rels ?? relationships()), method });
  const data = typeof modelXml === "string" ? encoder.encode(modelXml) : modelXml;
  parts.push({ name: options.modelName ?? "3D/3dmodel.model", data, method, ...options.modelPart });
  return zipFile([...parts, ...(options.more ?? [])], options.zip);
}
