import { fixture } from "../fixtures.ts";
import { fit } from "./scale.ts";

const decoder = new TextDecoder();
const encoder = new TextEncoder();

// These edits are specific to the three pinned files, including their geometry and units.
export function step(target: number) {
  const source = decoder.decode(fixture("step"));
  const start = source.indexOf("DATA;\n") + "DATA;\n".length;
  const end = source.lastIndexOf("ENDSEC;");
  const body = source.slice(start, end);
  const stride = Math.max(...Array.from(body.matchAll(/^#(\d+) =/gm), m => Number(m[1])));
  // Use the first product and its coordinate frame for the complete compound.
  // Omit the second product definition. Keep both solids and all their styled faces.
  const shared = new Set([2, 3, 4, 5, 8, 21, 22, 23, 24, 25, 31, 33, 34, 35, 55, 56, 58,
    65, 68, 70, 104, 105, 107, 108, 109, 115]);
  const omitted = new Set([6, 7, 26, 27, 28, 59, 60, 62, 110, 112, 113, 114]);
  const header: string[] = [];
  const shape: string[] = [];
  for (const line of body.trimEnd().split("\n")) {
    const id = Number(line.slice(1, line.indexOf(" ")));
    if (shared.has(id)) header.push(line.replace(/blue_cylinder/g, "boxes_and_cylinders"));
    else if (!omitted.has(id)) shape.push(line);
  }
  const geometry = shape.join("\n") + "\n";
  return fit(target, geometry.length, count => {
    const solids = ["#58"];
    const copies = Array.from({ length: count }, (_, i) => {
      solids.push("#" + (57 + i * stride), "#" + (61 + i * stride));
      return geometry
        .replace(/#(\d+)/g, (ref, id) => shared.has(Number(id)) ? ref : "#" + (Number(id) + i * stride))
        .replace(/blue_cylinder|red_cube/g, name => name + "_" + i)
        .replace(/(CARTESIAN_POINT\( '', \( )([^,]+)/g, (_, prefix, x) => prefix + (Number(x) + i / 10).toFixed(15));
    });
    const product = header.join("\n").replace("#57, #58", solids.join(", ")) + "\n";
    return encoder.encode(source.slice(0, start) + product + copies.join("") + source.slice(end));
  });
}

// IGES pointers use the first directory line of an entity. In this cube, all curves
// are linear B-splines and the surfaces have two control points in each direction.
function igesParameters(body: string, shift: number, dx: number): string[] {
  const fields = body.slice(0, -1).split(",");
  const pointer = (i: number) => { fields[i] = String(Number(fields[i]) + shift); };
  const points = (start: number, count: number) => {
    for (let i = start; i < start + 3 * count; i += 3) fields[i] = (Number(fields[i]) + dx).toFixed(2);
  };
  switch (fields[0]) {
    case "186": pointer(1); pointer(6); break; // solid, shell and name
    case "514": for (let i = 2; i < fields.length; i += 2) pointer(i); break; // shell faces
    case "510": pointer(1); pointer(4); break; // surface and loop
    case "508": for (let i = 3; i < fields.length; i += 5) pointer(i); break; // loop edge lists
    case "504": // edge curves and start and end vertex lists
      for (let i = 2; i < fields.length; i += 5) { pointer(i); pointer(i + 1); pointer(i + 3); }
      break;
    case "502": points(2, 8); break;
    case "126": points(13, 2); break;
    case "128": points(22, 4); break;
  }
  const rows = [""];
  fields.forEach((value, i) => {
    const token = value + (i + 1 === fields.length ? ";" : ",");
    if (rows[rows.length - 1].length + token.length > 64) rows.push("");
    rows[rows.length - 1] += token;
  });
  return rows;
}

export function iges(target: number) {
  const source = decoder.decode(fixture("iges"));
  const lines = source.trimEnd().split("\n");
  const header = lines.slice(0, 4);
  const directory = lines.filter(row => row[72] === "D");
  const parameters = lines.filter(row => row[72] === "P");
  const column = (n: number) => String(n).padStart(8);
  const ordinal = (section: string, n: number) => section + String(n).padStart(7);
  return fit(target, source.length, count => {
    const d: string[] = [];
    const p: string[] = [];
    for (let copy = 0; copy < count; copy++) {
      const shift = d.length;
      for (let i = 0; i < directory.length; i += 2) {
        const first = directory[i];
        const second = directory[i + 1];
        const start = Number(first.slice(8, 16)) - 1;
        const length = Number(second.slice(24, 32));
        const body = parameters.slice(start, start + length).map(row => row.slice(0, 64).trim()).join("");
        const records = igesParameters(body, shift, copy * 100);
        const colour = second.slice(16, 24);
        const id = d.length + 1;
        d.push(first.slice(0, 8) + column(p.length + 1) + first.slice(16, 72) + ordinal("D", id));
        d.push(second.slice(0, 16) + (Number(colour) < 0 ? column(Number(colour) - shift) : colour)
          + column(records.length) + second.slice(32, 72) + ordinal("D", id + 1));
        for (const row of records) p.push(row.padEnd(64) + column(id) + ordinal("P", p.length + 1));
      }
    }
    const totals = ordinal("S", 1) + ordinal("G", 3) + ordinal("D", d.length) + ordinal("P", p.length);
    return encoder.encode([...header, ...d, ...p, totals.padEnd(72) + ordinal("T", 1), ""].join("\n"));
  });
}

// The cylinder has three curves, three surfaces, three triangulations, six
// 2D curves and six polygons. Each topology record refers to the matching copy.
function cylinder(topology: string, i: number, count: number) {
  const shift3 = 3 * i;
  const shift6 = 6 * i;
  // Shape IDs count backwards from the new outer compound.
  const shiftShape = 1 + 15 * (count - 1 - i);
  return topology
    .replace(/^([+-].*)$/gm, line => line.replace(/([+-])(\d+)/g, (_, sign, id) => sign + (Number(id) + shiftShape)))
    .replace(/^1  (\d+) /gm, (_, curve) => "1  " + (Number(curve) + shift3) + " ")
    .replace(/^([26])  (\d+) (\d+) /gm, (_, kind, a, b) => kind + "  " + (Number(a) + shift6) + " " + (Number(b) + shift3) + " ")
    .replace(/^([37])  (\d+) (\d+)(CN | )(\d+) /gm,
      (_, kind, a, b, mode, c) => kind + "  " + (Number(a) + shift6) + " " + (Number(b) + shift6) + mode + (Number(c) + shift3) + " ")
    .replace(/^0  1e-07 (\d+) 0$/gm, (_, surface) => "0  1e-07 " + (Number(surface) + shift3) + " 0")
    .replace(/^2  (\d+)$/gm, (_, triangles) => "2  " + (Number(triangles) + shift3));
}

export function brep(target: number) {
  const source = decoder.decode(fixture("brep"));
  const headers = [...source.matchAll(/^(Curve2ds|Curves|Polygon3D|PolygonOnTriangulations|Surfaces|Triangulations|TShapes) (\d+)\n/gm)];
  const locations = source.slice(0, headers[0].index);
  const shapes = source.slice(source.indexOf("Ve\n"), source.lastIndexOf("+1 0"));
  return fit(target, source.length, count => {
    const parts = [locations.replace("Locations 2", "Locations " + (count + 2))];
    for (let i = 0; i < count; i++) parts.push("1\n1 0 0 " + i * 100 + "\n0 1 0 0\n0 0 1 0\n");
    headers.slice(0, -1).forEach(([tag, name, size], k) => {
      const body = source.slice(headers[k].index! + tag.length, headers[k + 1].index);
      parts.push(name + " " + Number(size) * count + "\n", body.repeat(count));
    });
    parts.push("TShapes " + (count * 15 + 1) + "\n");
    for (let i = 0; i < count; i++) parts.push(cylinder(shapes, i, count));
    parts.push("Co\n\n1100000\n");
    for (let i = 0; i < count; i++) parts.push("+" + (2 + 15 * (count - i - 1)) + " " + (i + 3) + " ");
    parts.push("*\n\n+1 0\n");
    return encoder.encode(parts.join(""));
  });
}
