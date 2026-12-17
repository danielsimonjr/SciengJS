/**
 * The 3MF reader of the mesh stage (design section "OBJ and 3MF"). A 3MF file is a ZIP archive. The reader reads the
 * parts `[Content_Types].xml` and `_rels/.rels` only to find the 3D model part, and then that one part. It reads no
 * other part, so a texture or a thumbnail is never inflated. Each XML part goes through the strict XML reader. The
 * model reader is `threemf-model.ts`, and the ZIP reader is `unzip.ts`.
 */
import { RenderError } from "../errors.ts";
import { readXml, xmlAttribute, type XmlElement } from "../xml/strict.ts";
import type { MeshFile } from "./read.ts";
import { MAX_3MF_COPIES, read3mfModel } from "./threemf-model.ts";
import { ZIP_LIMITS, readZipDirectory, readZipEntry, type ZipDirectory, type ZipLimits } from "./unzip.ts";

/** The limits of one 3MF package. */
export interface ThreeMfLimits extends ZipLimits {
  /** The largest declared size of the 3D model part, in bytes. */
  maxModelBytes: number;
  /** The largest declared size of `[Content_Types].xml` and of `_rels/.rels`, in bytes. */
  maxSmallPartBytes: number;
  /** The largest number of copies of objects that the build gives. */
  maxCopies: number;
}

/** The limits of a package, when the caller gives none. */
export const THREEMF_LIMITS: ThreeMfLimits = { ...ZIP_LIMITS, maxModelBytes: 268435456, maxSmallPartBytes: 1048576, maxCopies: MAX_3MF_COPIES };

const CONTENT_TYPES_PART = "[Content_Types].xml";
const RELATIONSHIPS_PART = "_rels/.rels";
/** The model part of a package that names none. */
const DEFAULT_MODEL_PART = "3D/3dmodel.model";
const CONTENT_TYPES_NAMESPACE = "http://schemas.openxmlformats.org/package/2006/content-types";
const RELATIONSHIPS_NAMESPACE = "http://schemas.openxmlformats.org/package/2006/relationships";
/** The type of the relationship from the package to its 3D model part. */
const MODEL_RELATIONSHIP = "http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel";
const MODEL_CONTENT_TYPE = "application/vnd.ms-package.3dmanufacturing-3dmodel+xml";
/** The longest part of a text of the file that a message shows. */
const MAX_SHOWN = 100;

/** The warning of a package that names no 3D model part. */
export const THREEMF_FALLBACK_WARNING = `the 3mf file names no 3D model part in ${RELATIONSHIPS_PART}; the reader takes the part ${DEFAULT_MODEL_PART}`;

/** A text of the file for a message, as JSON text, so a control character cannot enter the message. */
function shown(text: string): string {
  return JSON.stringify(text.length > MAX_SHOWN ? `${text.slice(0, MAX_SHOWN)}...` : text);
}

const input = (message: string): RenderError => new RenderError("E_INPUT", message);

/**
 * Reads a 3MF package to meshes, in millimetres. A file that is not a ZIP archive, a package with no
 * `[Content_Types].xml`, a package with no 3D model part and a model part with another content type reject with
 * E_INPUT. A part over its size limit rejects with E_LIMIT before the reader inflates the part. The rules of the
 * model are those of `read3mfModel`, and the rules of the archive are those of `readZipDirectory` and `readZipEntry`.
 */
export function read3mf(bytes: Uint8Array, maxFacets: number, limits: ThreeMfLimits = THREEMF_LIMITS): MeshFile {
  const directory: ZipDirectory = readZipDirectory(bytes, limits);
  /** The text of a part. Bytes that are not UTF-8 reject. A byte order mark at the start is not part of the text. */
  const textOf = (name: string, maxBytes: number): string => {
    const data = readZipEntry(bytes, directory, name, maxBytes);
    try {
      return new TextDecoder("utf-8", { fatal: true }).decode(data);
    } catch {
      throw input(`the part ${shown(name)} of the 3mf file is not UTF-8 text`);
    }
  };
  /** The root of a small XML part. An error of the XML reader gets the name of the part, and loses its line: the line is not a line of the source. */
  const rootOf = (name: string, local: string, namespace: string): XmlElement => {
    const text = textOf(name, limits.maxSmallPartBytes);
    let root: XmlElement;
    try {
      root = readXml(text).root;
    } catch (error) {
      if (error instanceof RenderError) throw new RenderError(error.code, `the part ${name} of the 3mf file: ${error.message}`);
      throw error;
    }
    if (root.local !== local || root.namespace !== namespace) {
      throw input(`the root of the part ${name} of the 3mf file is ${shown(root.local)}; the root is ${local} of the package namespace`);
    }
    return root;
  };

  if (!directory.entries.has(CONTENT_TYPES_PART)) throw input(`the 3mf file has no part ${CONTENT_TYPES_PART}; the file is not a 3MF package`);

  // The way to the model part: the first 3D model relationship of the package, or the default part.
  const warnings: string[] = [];
  let modelPart: string | undefined;
  if (directory.entries.has(RELATIONSHIPS_PART)) {
    const relationships = rootOf(RELATIONSHIPS_PART, "Relationships", RELATIONSHIPS_NAMESPACE);
    const relationship = relationships.children.find(
      (child) => child.local === "Relationship" && child.namespace === RELATIONSHIPS_NAMESPACE && xmlAttribute(child, "Type") === MODEL_RELATIONSHIP,
    );
    if (relationship !== undefined) {
      const where = `the 3D model relationship of the part ${RELATIONSHIPS_PART} of the 3mf file`;
      if (xmlAttribute(relationship, "TargetMode") === "External") throw input(`${where} has an external target; the reader reads no file outside the package`);
      const target = xmlAttribute(relationship, "Target");
      if (target === undefined) throw input(`${where} has no Target`);
      // A target is a part name from the root of the package. The name is only a key of the table of entries.
      modelPart = target.startsWith("/") ? target.slice(1) : target;
      if (!directory.entries.has(modelPart)) throw input(`the 3mf file has no part ${shown(modelPart)}, which ${RELATIONSHIPS_PART} names as the 3D model part`);
    }
  }
  if (modelPart === undefined) {
    modelPart = DEFAULT_MODEL_PART;
    warnings.push(THREEMF_FALLBACK_WARNING);
    if (!directory.entries.has(modelPart)) throw input(`the 3mf file has no part ${shown(modelPart)}; the file has no 3D model part`);
  }

  // The content type of the model part: the Override of the part, or the Default of its extension.
  const types = rootOf(CONTENT_TYPES_PART, "Types", CONTENT_TYPES_NAMESPACE).children.filter((child) => child.namespace === CONTENT_TYPES_NAMESPACE);
  const lastSegment = modelPart.slice(modelPart.lastIndexOf("/") + 1);
  const dot = lastSegment.lastIndexOf(".");
  const extension = dot < 0 ? undefined : lastSegment.slice(dot + 1).toLowerCase();
  const override = types.find((child) => child.local === "Override" && xmlAttribute(child, "PartName") === `/${modelPart}`);
  const byDefault = types.find((child) => child.local === "Default" && extension !== undefined && xmlAttribute(child, "Extension")?.toLowerCase() === extension);
  const declared = override ?? byDefault;
  const contentType = declared === undefined ? undefined : xmlAttribute(declared, "ContentType");
  if (contentType?.toLowerCase() !== MODEL_CONTENT_TYPE) {
    const found = contentType === undefined ? "no content type" : `the content type ${shown(contentType)}`;
    throw input(`the part ${shown(modelPart)} of the 3mf file has ${found}; a 3D model part has ${MODEL_CONTENT_TYPE}`);
  }

  const model = read3mfModel(textOf(modelPart, limits.maxModelBytes), maxFacets, limits.maxCopies);
  return { meshes: model.meshes, warnings: [...warnings, ...model.warnings] };
}
