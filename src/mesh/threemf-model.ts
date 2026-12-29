/**
 * The reader of the 3D model part of a 3MF package (design section "OBJ and 3MF"). The part goes through the strict
 * XML reader. The reader takes each vertex and each triangle when its element closes, so the tree of the model stays
 * small. It reads the core specification only: the objects, their meshes and components, the build, the transforms
 * and the base materials. Each limit applies before an array grows.
 */
import { WarningKinds } from "../diagnostics.ts";
import { RenderError, stageError, type ErrorLimit } from "../errors.ts";
import { MAX_NESTING, nestingError } from "../nesting.ts";
import { readXml, xmlAttribute, xmlPosition, type XmlElement } from "../xml/strict.ts";
import { parseStringFloat } from "./ascii-number.ts";
import { withRoom } from "./grow.ts";
import { MESH_NAME_MAX, type CadFace, type CadMesh, type MeshFile } from "./read.ts";

/** The namespace of the 3MF core specification. */
export const THREEMF_CORE_NAMESPACE = "http://schemas.microsoft.com/3dmanufacturing/core/2015/02";
/** The namespace of the production extension. Its attribute `path` puts an object in another model part. */
const PRODUCTION_NAMESPACE = "http://schemas.microsoft.com/3dmanufacturing/production/2015/06";
/** The namespace of the prefix `xml`, as in `xml:lang`. */
const XML_NAMESPACE = "http://www.w3.org/XML/1998/namespace";
/** The millimetres of one unit of a model. */
const UNIT_MM: Readonly<Record<string, number>> = { micron: 0.001, millimeter: 1, centimeter: 10, inch: 25.4, foot: 304.8, meter: 1000 };
/** The types of an object. The reader reads each type in the same way. */
const OBJECT_TYPES: ReadonlySet<string> = new Set(["model", "solidsupport", "support", "surface", "other"]);
/** The name of a mesh whose object has no name. */
const DEFAULT_NAME = "model";
/** The first room of each array, in vertices or in triangles. */
const FIRST_ROOM = 256;
/** The longest part of a text of the source that a message shows. */
const MAX_SHOWN = 100;
/** The largest number of copies of objects that one build gives, when the caller gives no limit. */
export const MAX_3MF_COPIES = 65536;

/** Parses a non-negative decimal integer string `/^\d+$/` into a safe integer, or returns -1 if invalid. */
function parseUnsignedInt(text: string): number {
  const len = text.length;
  if (len === 0) return -1;
  let value = 0;
  for (let i = 0; i < len; i++) {
    const d = text.charCodeAt(i) - 48;
    if (d < 0 || d > 9) return -1;
    value = value * 10 + d;
  }
  return Number.isSafeInteger(value) ? value : -1;
}

/** A decimal number with an optional sign, fraction and exponent. The rule is that of an ASCII STL file. */
const COLOUR = /^#([0-9a-fA-F]{2})([0-9a-fA-F]{2})([0-9a-fA-F]{2})(?:[0-9a-fA-F]{2})?$/;

/** The warning of a model with a property that the reader does not read. */
export const THREEMF_PROPERTY_WARNING =
  "the 3mf model has properties that are not base materials, or triangles with more than one property; the reader ignores them, and a triangle keeps the base material of its first property";

/** A transform: the 12 numbers of a 3 by 4 matrix, in the row order of the 3MF specification. */
type Matrix = readonly number[];
const IDENTITY: Matrix = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];

/** The transform that applies `first` and then `second`. */
function compose(first: Matrix, second: Matrix): Matrix {
  const out = new Array<number>(12);
  for (let row = 0; row < 4; row++) {
    for (let column = 0; column < 3; column++) {
      let sum = row === 3 ? second[9 + column]! : 0;
      for (let k = 0; k < 3; k++) sum += first[3 * row + k]! * second[3 * k + column]!;
      out[3 * row + column] = sum;
    }
  }
  return out;
}

/** The determinant of the first three rows. A negative value means that the transform mirrors. */
function determinant(m: Matrix): number {
  return m[0]! * (m[4]! * m[8]! - m[5]! * m[7]!) - m[1]! * (m[3]! * m[8]! - m[5]! * m[6]!) + m[2]! * (m[3]! * m[7]! - m[4]! * m[6]!);
}

/** One base material: its colour, and its name when it has one. */
interface Base {
  color: [number, number, number];
  name: string | undefined;
}

/** The property of a triangle as its attributes give it: the `pid` and the `p1`, each one optional. */
interface Property {
  pid: number | undefined;
  index: number | undefined;
}

/** The data of one mesh element, in the unit and the frame of its object. */
interface MeshData {
  positions: Float32Array;
  indices: Uint32Array;
  /** The number of the property of each triangle, as an index into the table of properties. The number 0 is no property. */
  properties: Uint32Array;
  /** The offset in the source of the first triangle of this mesh with each property. */
  firstUse: Map<number, number>;
}

/** One component of an object. */
interface Component {
  objectid: number;
  transform: Matrix;
  element: XmlElement;
}

/** One object of the resources. */
interface ObjectInfo {
  id: number;
  name: string;
  element: XmlElement;
  mesh: MeshData | undefined;
  components: Component[];
  faces: CadFace[];
  /** 0 before the walk, 1 while the walk is in the object, 2 after it. */
  state: 0 | 1 | 2;
  /** The sums of the object and of each object below it, one time for each copy. */
  copies: number;
  triangles: number;
  vertices: number;
  depth: number;
}

/** A text of the source for a message, as JSON text, so a control character cannot enter the message. */
function shown(text: string): string {
  return JSON.stringify(text.length > MAX_SHOWN ? `${text.slice(0, MAX_SHOWN)}...` : text);
}

/** A sum of counts that stays an exact number. */
const capped = (value: number): number => Math.min(value, Number.MAX_SAFE_INTEGER);

/**
 * Reads the text of a 3D model part to meshes, in millimetres. Each copy of a mesh object in the build is one mesh.
 * XML that the strict reader does not permit rejects with E_INPUT and its line. A triangle index or a property index
 * out of range rejects with E_INPUT and the line. A required extension rejects with E_UNSUPPORTED. A triangle count
 * over maxFacets, a vertex count over three times maxFacets, a component tree deeper than MAX_NESTING and a build
 * with more than maxCopies copies of objects reject with E_LIMIT.
 */
export function read3mfModel(source: string, maxFacets: number, maxCopies: number = MAX_3MF_COPIES): MeshFile {
  const maxVertices = 3 * maxFacets;
  const error = (code: "E_INPUT" | "E_UNSUPPORTED" | ErrorLimit, offset: number, message: string): RenderError => {
    const position = xmlPosition(source, offset);
    return stageError(code, `line ${position.line}: ${message}`, position);
  };
  const fail = (offset: number, message: string): RenderError => error("E_INPUT", offset, message);

  /** The value of a required attribute of a core element. */
  const need = (element: XmlElement, name: string): string => {
    const value = xmlAttribute(element, name);
    if (value === undefined) throw fail(element.offset, `the ${element.local} of the 3mf model has no attribute ${name}`);
    return value;
  };
  /** A decimal index of an attribute, or undefined when the element has no such attribute. */
  const index = (element: XmlElement, name: string): number | undefined => {
    const value = xmlAttribute(element, name);
    if (value === undefined) return undefined;
    const number = parseUnsignedInt(value);
    if (number < 0) throw fail(element.offset, `the attribute ${name} of the ${element.local} of the 3mf model is ${shown(value)}; the value is a decimal index`);
    return number;
  };
  const needIndex = (element: XmlElement, name: string): number => {
    const value = need(element, name);
    const number = parseUnsignedInt(value);
    if (number < 0) throw fail(element.offset, `the attribute ${name} of the ${element.local} of the 3mf model is ${shown(value)}; the value is a decimal index`);
    return number;
  };
  const parseIndexValue = (element: XmlElement, name: string, value: string | undefined): number | undefined => {
    if (value === undefined) return undefined;
    const number = parseUnsignedInt(value);
    if (number < 0) throw fail(element.offset, `the attribute ${name} of the ${element.local} of the 3mf model is ${shown(value)}; the value is a decimal index`);
    return number;
  };
  const parseCoordValue = (element: XmlElement, name: string, value: string | undefined): number => {
    if (value === undefined) throw fail(element.offset, `the ${element.local} of the 3mf model has no attribute ${name}`);
    const number = parseStringFloat(value, 0, value.length);
    if (!Number.isFinite(Math.fround(number))) throw fail(element.offset, `the attribute ${name} of the ${element.local} of the 3mf model is ${shown(value)}; the value is a finite number`);
    return number;
  };
  /** The transform of an item or of a component. An element with no transform has the identity. */
  const transformOf = (element: XmlElement): Matrix => {
    const value = xmlAttribute(element, "transform");
    if (value === undefined) return IDENTITY;
    const words = value.trim().split(/ +/);
    const numbers = words.map((word) => parseStringFloat(word, 0, word.length));
    if (numbers.length !== 12 || !numbers.every(Number.isFinite)) {
      throw fail(element.offset, `the transform of the ${element.local} of the 3mf model is ${shown(value)}; a transform is 12 finite numbers`);
    }
    return numbers;
  };

  /** The data of the mesh that is open. The arrays are used again for the next mesh. */
  let vertices = new Float32Array(3 * FIRST_ROOM);
  let vertexCount = 0;
  let indices = new Uint32Array(3 * FIRST_ROOM);
  let properties = new Uint32Array(FIRST_ROOM);
  let triangleCount = 0;
  let firstUse = new Map<number, number>();
  let verticesClosed = false;
  let trianglesClosed = false;
  /** The sums of all meshes of the part. */
  let allVertices = 0;
  let allTriangles = 0;

  const meshOf = new Map<XmlElement, MeshData>();
  /** The table of the properties of the triangles. The entry 0 is a triangle with no `pid` and no `p1`. */
  const propertyTable: Property[] = [{ pid: undefined, index: undefined }];
  const propertyNumber = new Map<string, number>();
  let lastPid: number | undefined = undefined;
  let lastP1: number | undefined = undefined;
  let lastPropNum = 0;
  const foreign = new WarningKinds();
  let ignoredProperty = false;

  const noteAttributes = (element: XmlElement): void => {
    const attrs = element.attributes;
    for (let i = 0; i < attrs.length; i++) {
      const ns = attrs[i]!.namespace;
      if (ns !== "" && ns !== XML_NAMESPACE) foreign.add(ns, true);
    }
  };
  const inCore = (element: XmlElement, local: string): boolean => element.local === local && element.namespace === THREEMF_CORE_NAMESPACE;

  const takeVertex = (element: XmlElement): void => {
    if (allVertices >= maxVertices) {
      throw error("maxCadFacets", element.offset, `the 3mf model has more than ${maxVertices} vertices; the limit is three times the facet limit ${maxFacets}`);
    }
    let sx: string | undefined;
    let sy: string | undefined;
    let sz: string | undefined;
    const attrs = element.attributes;
    for (let i = 0; i < attrs.length; i++) {
      const a = attrs[i]!;
      if (a.namespace === "") {
        if (a.local === "x") sx = a.value;
        else if (a.local === "y") sy = a.value;
        else if (a.local === "z") sz = a.value;
      } else if (a.namespace !== XML_NAMESPACE) {
        foreign.add(a.namespace, true);
      }
    }
    const v3 = 3 * vertexCount;
    if (v3 + 3 > vertices.length) vertices = withRoom(vertices, v3, 3);
    vertices[v3] = parseCoordValue(element, "x", sx);
    vertices[v3 + 1] = parseCoordValue(element, "y", sy);
    vertices[v3 + 2] = parseCoordValue(element, "z", sz);
    vertexCount += 1;
    allVertices += 1;
  };

  const takeTriangle = (element: XmlElement): void => {
    if (allTriangles >= maxFacets) throw error("maxCadFacets", element.offset, `the 3mf model has more than ${maxFacets} triangles; the limit is ${maxFacets}`);
    let sv1: string | undefined;
    let sv2: string | undefined;
    let sv3: string | undefined;
    let spid: string | undefined;
    let sp1: string | undefined;
    let sp2: string | undefined;
    let sp3: string | undefined;
    const attrs = element.attributes;
    for (let i = 0; i < attrs.length; i++) {
      const a = attrs[i]!;
      if (a.namespace === "") {
        const local = a.local;
        if (local === "v1") sv1 = a.value;
        else if (local === "v2") sv2 = a.value;
        else if (local === "v3") sv3 = a.value;
        else if (local === "pid") spid = a.value;
        else if (local === "p1") sp1 = a.value;
        else if (local === "p2") sp2 = a.value;
        else if (local === "p3") sp3 = a.value;
      } else if (a.namespace !== XML_NAMESPACE) {
        foreign.add(a.namespace, true);
      }
    }
    if (sv1 === undefined) throw fail(element.offset, `the ${element.local} of the 3mf model has no attribute v1`);
    const v1 = parseUnsignedInt(sv1);
    if (v1 < 0) throw fail(element.offset, `the attribute v1 of the ${element.local} of the 3mf model is ${shown(sv1)}; the value is a decimal index`);
    if (v1 >= vertexCount) throw fail(element.offset, `the triangle of the 3mf model names the vertex ${v1}; its mesh has ${vertexCount} vertices`);

    if (sv2 === undefined) throw fail(element.offset, `the ${element.local} of the 3mf model has no attribute v2`);
    const v2 = parseUnsignedInt(sv2);
    if (v2 < 0) throw fail(element.offset, `the attribute v2 of the ${element.local} of the 3mf model is ${shown(sv2)}; the value is a decimal index`);
    if (v2 >= vertexCount) throw fail(element.offset, `the triangle of the 3mf model names the vertex ${v2}; its mesh has ${vertexCount} vertices`);

    if (sv3 === undefined) throw fail(element.offset, `the ${element.local} of the 3mf model has no attribute v3`);
    const v3 = parseUnsignedInt(sv3);
    if (v3 < 0) throw fail(element.offset, `the attribute v3 of the ${element.local} of the 3mf model is ${shown(sv3)}; the value is a decimal index`);
    if (v3 >= vertexCount) throw fail(element.offset, `the triangle of the 3mf model names the vertex ${v3}; its mesh has ${vertexCount} vertices`);

    const t3 = 3 * triangleCount;
    if (t3 + 3 > indices.length) indices = withRoom(indices, t3, 3);
    if (triangleCount + 1 > properties.length) properties = withRoom(properties, triangleCount, 1);
    indices[t3] = v1;
    indices[t3 + 1] = v2;
    indices[t3 + 2] = v3;

    const pid = parseIndexValue(element, "pid", spid);
    const p1 = parseIndexValue(element, "p1", sp1);
    const p2 = parseIndexValue(element, "p2", sp2);
    const p3 = parseIndexValue(element, "p3", sp3);
    if ((p2 !== undefined && p2 !== p1) || (p3 !== undefined && p3 !== p1)) ignoredProperty = true;
    let number = 0;
    if (pid !== undefined || p1 !== undefined) {
      if (pid === lastPid && p1 === lastP1) {
        number = lastPropNum;
      } else {
        const key = `${pid ?? ""}/${p1 ?? ""}`;
        const known = propertyNumber.get(key);
        if (known === undefined) {
          number = propertyTable.length;
          propertyNumber.set(key, number);
          propertyTable.push({ pid, index: p1 });
        } else number = known;
        lastPid = pid;
        lastP1 = p1;
        lastPropNum = number;
      }
    }
    properties[triangleCount] = number;
    if (!firstUse.has(number)) firstUse.set(number, element.offset);
    triangleCount += 1;
    allTriangles += 1;
  };

  /** The function `take` of the XML reader: reads each closed element that holds mesh data, and drops each element that the reader does not need. */
  const take = (element: XmlElement, parent: XmlElement): boolean => {
    if (element.namespace !== THREEMF_CORE_NAMESPACE) {
      foreign.add(element.namespace, true);
      return true;
    }
    switch (element.local) {
      case "vertex":
        if (!inCore(parent, "vertices")) {
          noteAttributes(element);
          return false;
        }
        takeVertex(element);
        return true;
      case "triangle":
        if (!inCore(parent, "triangles")) {
          noteAttributes(element);
          return false;
        }
        takeTriangle(element);
        return true;
      case "vertices":
        noteAttributes(element);
        if (!inCore(parent, "mesh")) throw fail(element.offset, "the vertices element of the 3mf model is not in a mesh");
        if (verticesClosed) throw fail(element.offset, "a mesh of the 3mf model has two vertices elements");
        verticesClosed = true;
        return false;
      case "triangles":
        noteAttributes(element);
        if (!inCore(parent, "mesh")) throw fail(element.offset, "the triangles element of the 3mf model is not in a mesh");
        if (trianglesClosed) throw fail(element.offset, "a mesh of the 3mf model has two triangles elements");
        trianglesClosed = true;
        return false;
      case "mesh":
        noteAttributes(element);
        if (!inCore(parent, "object")) throw fail(element.offset, "the mesh element of the 3mf model is not in an object");
        meshOf.set(element, { positions: vertices.slice(0, 3 * vertexCount), indices: indices.slice(0, 3 * triangleCount), properties: properties.slice(0, triangleCount), firstUse });
        vertexCount = 0;
        triangleCount = 0;
        firstUse = new Map();
        verticesClosed = false;
        trianglesClosed = false;
        return false;
      case "metadata":
      case "metadatagroup":
        noteAttributes(element);
        return true;
      default:
        noteAttributes(element);
        return false;
    }
  };

  const document = readXml(source, { take, skipBlankText: true });
  const root = document.root;
  if (!inCore(root, "model")) {
    throw fail(root.offset, `the root of the 3mf model is ${shown(root.local)} in the namespace ${shown(root.namespace)}; the root is model in the namespace ${THREEMF_CORE_NAMESPACE}`);
  }
  noteAttributes(root);
  const unitName = xmlAttribute(root, "unit") ?? "millimeter";
  if (!Object.hasOwn(UNIT_MM, unitName)) {
    throw fail(root.offset, `the 3mf model has the unit ${shown(unitName)}; a unit is micron, millimeter, centimeter, inch, foot or meter`);
  }
  const unit = UNIT_MM[unitName]!;
  const required = (xmlAttribute(root, "requiredextensions") ?? "").trim();
  if (required !== "") throw error("E_UNSUPPORTED", root.offset, `the 3mf model requires the extensions ${shown(required)}; the reader reads the core specification only`);

  /** Rejects an item or a component whose object is in another model part. */
  const checkPath = (element: XmlElement): void => {
    const path = xmlAttribute(element, "path", PRODUCTION_NAMESPACE);
    if (path !== undefined) {
      throw error("E_UNSUPPORTED", element.offset, `the ${element.local} of the 3mf model names an object in the part ${shown(path)}; the reader reads one model part only`);
    }
  };

  // The resources: the base materials and the objects.
  const bases = new Map<number, Base[]>();
  const objects = new Map<number, ObjectInfo>();
  /** The `pid` and the `pindex` of each object. */
  const defaultOf = new Map<ObjectInfo, Property>();
  for (const resources of root.children.filter((child) => inCore(child, "resources"))) {
    for (const resource of resources.children) {
      if (inCore(resource, "basematerials")) {
        const list: Base[] = [];
        for (const base of resource.children.filter((child) => inCore(child, "base"))) {
          const text = need(base, "displaycolor");
          const match = COLOUR.exec(text);
          if (match === null) throw fail(base.offset, `the base of the 3mf model has the displaycolor ${shown(text)}; a colour is #RRGGBB or #RRGGBBAA`);
          const name = (xmlAttribute(base, "name") ?? "").slice(0, MESH_NAME_MAX);
          list.push({ color: [Number.parseInt(match[1]!, 16) / 255, Number.parseInt(match[2]!, 16) / 255, Number.parseInt(match[3]!, 16) / 255], name: name === "" ? undefined : name });
        }
        bases.set(needIndex(resource, "id"), list);
      } else if (inCore(resource, "object")) {
        const id = needIndex(resource, "id");
        if (objects.has(id)) throw fail(resource.offset, `the 3mf model has two objects with the id ${id}`);
        const type = xmlAttribute(resource, "type") ?? "model";
        if (!OBJECT_TYPES.has(type)) throw fail(resource.offset, `the object ${id} of the 3mf model has the type ${shown(type)}; a type is model, solidsupport, support, surface or other`);
        const content = resource.children.filter((child) => inCore(child, "mesh") || inCore(child, "components"));
        if (content.length !== 1) throw fail(resource.offset, `the object ${id} of the 3mf model has ${content.length} mesh or components elements; an object has one`);
        const components: Component[] = [];
        if (content[0]!.local === "components") {
          for (const component of content[0]!.children.filter((child) => inCore(child, "component"))) {
            checkPath(component);
            components.push({ objectid: needIndex(component, "objectid"), transform: transformOf(component), element: component });
          }
        }
        const name = (xmlAttribute(resource, "name") ?? "").slice(0, MESH_NAME_MAX);
        const object: ObjectInfo = {
          id,
          name: name === "" ? DEFAULT_NAME : name,
          element: resource,
          mesh: meshOf.get(content[0]!),
          components,
          faces: [],
          state: 0,
          copies: 0,
          triangles: 0,
          vertices: 0,
          depth: 0,
        };
        objects.set(id, object);
        defaultOf.set(object, { pid: index(resource, "pid"), index: index(resource, "pindex") });
      }
    }
  }

  // The face groups of each mesh object: each run of triangles with one base material.
  for (const object of objects.values()) {
    const mesh = object.mesh;
    const fallback = defaultOf.get(object)!;
    const label = `the object ${object.id} of the 3mf model`;
    const baseOf = (property: Property, offset: number, who: string): Base | null => {
      if (property.pid === undefined) return null;
      if (property.index === undefined) throw fail(offset, `${who} has a pid and no property index`);
      const list = bases.get(property.pid);
      if (list === undefined) {
        ignoredProperty = true;
        return null;
      }
      if (property.index >= list.length) throw fail(offset, `${who} names the property ${property.index} of the basematerials ${property.pid}, which has ${list.length}`);
      return list[property.index]!;
    };
    // The property of the object is checked first, so its error has the line of the object.
    baseOf(fallback, object.element.offset, label);
    if (mesh === undefined) continue;
    const styleOf = new Map<number, Base | null>();
    for (const [number, offset] of mesh.firstUse) {
      const property = propertyTable[number]!;
      styleOf.set(number, baseOf({ pid: property.pid ?? fallback.pid, index: property.index ?? fallback.index }, offset, `a triangle of ${label}`));
    }
    let open: { face: CadFace; style: Base | null } | undefined;
    for (let t = 0; t < mesh.properties.length; t++) {
      const style = styleOf.get(mesh.properties[t]!)!;
      if (open !== undefined && open.style === style) {
        open.face.last = t;
        continue;
      }
      const face: CadFace = { first: t, last: t, color: style === null ? null : style.color };
      if (style?.name !== undefined) face.name = style.name;
      object.faces.push(face);
      open = { face, style };
    }
  }

  // The sums of each object, with an explicit stack. An object that the walk is in is open: a component that names it closes a cycle.
  // The stack holds each object one time at most, and the XML reader limits the number of objects.
  const measure = (start: ObjectInfo): void => {
    if (start.state === 2) return;
    start.state = 1;
    const stack: { object: ObjectInfo; next: number }[] = [{ object: start, next: 0 }];
    while (stack.length > 0) {
      const frame = stack[stack.length - 1]!;
      const { object } = frame;
      const component = object.components[frame.next];
      if (component !== undefined) {
        frame.next += 1;
        const child = objects.get(component.objectid);
        if (child === undefined) throw fail(component.element.offset, `the component of the 3mf model names the object ${component.objectid}; the model has no such object`);
        if (child.state === 1) {
          throw fail(component.element.offset, `the component of the 3mf model names the object ${component.objectid}, which holds this component; the components make a cycle`);
        }
        if (child.state === 0) {
          child.state = 1;
          stack.push({ object: child, next: 0 });
        }
        continue;
      }
      object.copies = 1;
      object.triangles = object.mesh === undefined ? 0 : object.mesh.indices.length / 3;
      object.vertices = object.mesh === undefined ? 0 : object.mesh.positions.length / 3;
      object.depth = 1;
      for (const used of object.components) {
        const child = objects.get(used.objectid)!;
        object.copies = capped(object.copies + child.copies);
        object.triangles = capped(object.triangles + child.triangles);
        object.vertices = capped(object.vertices + child.vertices);
        object.depth = Math.max(object.depth, child.depth + 1);
      }
      if (object.depth > MAX_NESTING) {
        const position = xmlPosition(source, object.element.offset);
        throw nestingError("component tree of the 3mf model", position.line, position.column);
      }
      object.state = 2;
      stack.pop();
    }
  };
  for (const object of objects.values()) measure(object);

  // The build: the sums of all items first, then the meshes.
  const build = root.children.find((child) => inCore(child, "build"));
  if (build === undefined) throw fail(root.offset, "the 3mf model has no build element");
  const items: { object: ObjectInfo; transform: Matrix }[] = [];
  let copies = 0;
  let triangles = 0;
  let vertexSum = 0;
  for (const item of build.children.filter((child) => inCore(child, "item"))) {
    checkPath(item);
    const objectid = needIndex(item, "objectid");
    const object = objects.get(objectid);
    if (object === undefined) throw fail(item.offset, `the item of the 3mf model names the object ${objectid}; the model has no such object`);
    items.push({ object, transform: transformOf(item) });
    copies = capped(copies + object.copies);
    triangles = capped(triangles + object.triangles);
    vertexSum = capped(vertexSum + object.vertices);
  }
  if (copies > maxCopies) throw new RenderError("E_LIMIT", `the build of the 3mf model gives more than ${maxCopies} copies of objects; the limit is ${maxCopies}`, { limit: "unregistered" });
  if (triangles > maxFacets) throw new RenderError("E_LIMIT", `the build of the 3mf model has ${triangles} triangles; the limit is ${maxFacets}`, { limit: "maxCadFacets" });
  if (vertexSum > maxVertices) {
    throw new RenderError("E_LIMIT", `the build of the 3mf model has ${vertexSum} vertices; the limit is three times the facet limit ${maxFacets}`, { limit: "maxCadFacets" });
  }

  const meshes: CadMesh[] = [];
  /** Adds one copy of a mesh object, with its transform and the unit of the model. A mirror transform turns each triangle. */
  const addMesh = (object: ObjectInfo, mesh: MeshData, m: Matrix): void => {
    if (mesh.indices.length === 0) return;
    const from = mesh.positions;
    const positions = new Float32Array(from.length);
    let finite = true;
    for (let v = 0; v < from.length; v += 3) {
      const x = from[v]!;
      const y = from[v + 1]!;
      const z = from[v + 2]!;
      positions[v] = (x * m[0]! + y * m[3]! + z * m[6]! + m[9]!) * unit;
      positions[v + 1] = (x * m[1]! + y * m[4]! + z * m[7]! + m[10]!) * unit;
      positions[v + 2] = (x * m[2]! + y * m[5]! + z * m[8]! + m[11]!) * unit;
      finite &&= Number.isFinite(positions[v]!) && Number.isFinite(positions[v + 1]!) && Number.isFinite(positions[v + 2]!);
    }
    if (!finite) {
      throw new RenderError("E_INPUT", `the mesh ${shown(object.name)} of the 3mf model has a coordinate that is not a finite single-precision number after its transform and its unit`);
    }
    const copy = mesh.indices.slice();
    if (determinant(m) < 0) {
      for (let t = 0; t < copy.length; t += 3) {
        const second = copy[t + 1]!;
        copy[t + 1] = copy[t + 2]!;
        copy[t + 2] = second;
      }
    }
    meshes.push({ name: object.name, positions, normals: undefined, indices: copy, faces: object.faces.map((face) => ({ ...face })) });
  };
  for (const item of items) {
    const stack: { object: ObjectInfo; transform: Matrix }[] = [item];
    while (stack.length > 0) {
      const { object, transform } = stack.pop()!;
      if (object.mesh !== undefined) addMesh(object, object.mesh, transform);
      // The stack gives the last entry first, so the components go in from the last to the first.
      for (let k = object.components.length - 1; k >= 0; k--) {
        const component = object.components[k]!;
        stack.push({ object: objects.get(component.objectid)!, transform: compose(component.transform, transform) });
      }
    }
  }

  const warnings = [...document.warnings];
  for (const namespace of foreign.kept.keys()) {
    warnings.push(`the 3mf model has elements or attributes of the namespace ${shown(namespace)}; the reader reads the core specification only and ignores them`);
  }
  const summary = foreign.summary();
  if (summary !== undefined) warnings.push(summary);
  if (ignoredProperty) warnings.push(THREEMF_PROPERTY_WARNING);
  return { meshes, warnings };
}
