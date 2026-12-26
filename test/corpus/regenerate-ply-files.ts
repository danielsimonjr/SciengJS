import { writeFileSync } from "node:fs";

/** Write the four corners of a square with an extra attribute before the position. */
const header = `ply
format ascii 1.0
comment an original square
element vertex 4
property uchar red
property uchar green
property uchar blue
property float z
property float x
property float y
element face 1
property list uchar int vertex_indices
end_header
`;
const vertices = [[255, 0, 0, 0, 0, 0], [0, 255, 0, 0, 1, 0], [0, 0, 255, 0, 1, 1], [128, 128, 128, 0, 0, 1]];
const rows = vertices.map(row => row.join(" ")).join("\n") + "\n";
const write = (name: string, data: string | Uint8Array) => writeFileSync(new URL(`./ply/${name}.ply`, import.meta.url), data);
write("square", header + rows + "4 0 1 2 3\n");
write("points", header.replace(/element face[^]*end_header/, "end_header") + rows);
write("bad/index", header + rows + "4 0 1 2 4\n");
write("bad/count", header + rows + "2 0 1\n");
write("bad/limit", header.replace("vertex 4", "vertex 999999999"));
for (const little of [true, false]) {
  const order = little ? "little" : "big";
  const start = new TextEncoder().encode(header.replace("ascii", `binary_${order}_endian`).replaceAll("\n", "\r\n"));
  const out = new Uint8Array(start.length + 4 * 15 + 17);
  out.set(start);
  const view = new DataView(out.buffer);
  let p = start.length;
  for (const row of vertices) {
    out.set(row.slice(0, 3), p);
    p += 3;
    for (const value of row.slice(3)) {
      view.setFloat32(p, value, little);
      p += 4;
    }
  }
  out[p++] = 4;
  for (let i = 0; i < 4; i++) view.setInt32(p + 4 * i, i, little);
  write(order, out);
  if (little) write("bad/short", out.slice(0, -1));
}
// The SVG drawing stage needs a closed surface with outward face normals.
write("tetrahedron", header.replace("an original square", "a closed solid").replace("face 1", "face 4")
  + rows.replace("128 128 128 0 0 1", "128 128 128 1 0 0")
  + "3 0 2 1\n3 0 1 3\n3 1 2 3\n3 2 0 3\n");
