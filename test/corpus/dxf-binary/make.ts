import { writeFileSync } from "node:fs";

/** The same line as text and as binary DXF in the two code widths. */
const groups: [number, string | number][] = [
  [0, "SECTION"], [2, "HEADER"], [9, "$ACADVER"], [1, "AC1021"], [0, "ENDSEC"],
  [0, "SECTION"], [2, "ENTITIES"], [999, "comment"], [0, "LINE"], [8, "0"], [62, 1],
  [10, -4.25], [20, 2], [11, 8], [21, 3.5], [0, "ENDSEC"], [0, "EOF"],
];
const save = (name: string, bytes: Uint8Array | string) => writeFileSync(new URL(name, import.meta.url), bytes);
save("line.txt", groups.flat().join("\n") + "\n");
for (const old of [false, true]) {
  const parts = [Buffer.from("AutoCAD Binary DXF\r\n\x1a\0")];
  for (const [code, value] of groups) {
    if (old && code > 254) parts.push(Buffer.from([255]));
    parts.push(Buffer.from(old && code <= 254 ? [code] : [code & 255, code >> 8]));
    if (typeof value === "string") parts.push(Buffer.from((old && code === 1 ? "AC1009" : value) + "\0"));
    else if (code === 62) parts.push(Buffer.from([1, 0]));
    else {
      const bytes = Buffer.alloc(8);
      bytes.writeDoubleLE(value);
      parts.push(bytes);
    }
  }
  const file = Buffer.concat(parts);
  save(old ? "r12.dxf" : "r2007.dxf", file);
  if (!old) {
    save("missing-nul.dxf", file.subarray(0, -1));
    save("short-double.dxf", file.subarray(0, -20));
    save("bad-code.dxf", Buffer.concat([file.subarray(0, 32), Buffer.from([255, 255])]));
  }
}
