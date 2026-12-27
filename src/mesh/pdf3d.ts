import { RenderError } from "../errors.ts";

/** The centre and the radius of a sphere around the mesh, in model units. */
export interface SceneBounds {
  center: number[];
  radius: number;
}

const ascii = (text: string) => Buffer.from(text, "ascii");

/** The browser gives a non-interlaced RGB PNG. The PDF predictor reads its filtered rows directly. */
function posterData(png: Uint8Array) {
  const data = Buffer.from(png.buffer, png.byteOffset, png.byteLength);
  const reject = (): never => { throw new RenderError("E_INTERNAL", "unexpected 3D poster image"); };
  if (data.length < 33 || data.toString("hex", 0, 8) !== "89504e470d0a1a0a" ||
      data.toString("ascii", 12, 16) !== "IHDR" || data[24] !== 8 || data[25] !== 2 || data[28] !== 0) reject();
  const width = data.readUInt32BE(16);
  const height = data.readUInt32BE(20);
  const parts: Buffer[] = [];
  for (let at = 33; at + 12 <= data.length;) {
    const size = data.readUInt32BE(at);
    const tag = data.toString("ascii", at + 4, at + 8);
    if (size > data.length - at - 12) reject();
    if (tag === "IDAT") parts.push(data.subarray(at + 8, at + 8 + size));
    if (tag === "IEND" && parts.length && width && height) return { width, height, parts };
    at += 12 + size;
  }
  return reject();
}

/** Write decimal PDF numbers without exponent notation. */
function decimal(n: number): string {
  if (!Number.isFinite(n) || Math.abs(n) > 1e15) throw new RenderError("E_LIMIT", "3D camera extent outside the supported range", { limit: "unregistered" });
  return n.toFixed(9).replace(/\.?0+$/, "");
}

/** The camera axes point left, up and towards the model centre. The cross product of left and up gives the third axis. */
function view(name: string, left: number[], up: number[], forward: number[], scene: SceneBounds): string {
  const distance = Math.max(scene.radius * 3, 1e-6);
  const eye = scene.center.map((c, i) => c - distance * forward[i]!);
  const matrix = [...left, ...up, ...forward, ...eye].map(decimal).join(" ");
  return `<< /Type /3DView /XN (${name}) /IN (${name}) /MS /M /C2W [${matrix}] /CO ${decimal(distance)} /P << /Subtype /P /FOV 45 /PS /Min /CS /XNF /N ${decimal(distance / 3)} /F ${decimal(distance * 2)} >> /LS << /Subtype /CAD >> /RM << /Subtype /Solid >> >>`;
}

/** Write a single PDF page. The annotation and the page share a poster for viewers without 3D support. */
export function writePdf3d(model: Uint8Array, png: Uint8Array, scene: SceneBounds, maxMemoryMb: number, format: "u3d" | "prc" = "u3d"): Uint8Array {
  const limit = Math.floor(maxMemoryMb * 1048576);
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let size = 0;
  const append = (bytes: Uint8Array) => {
    size += bytes.length;
    if (size > limit || size > 9999999999) throw new RenderError("E_LIMIT", "the 3D PDF exceeds the byte limit", { limit: "unregistered" });
    chunks.push(bytes);
  };
  const object = (body: string, parts?: Uint8Array[]) => {
    offsets.push(size);
    append(ascii(`${offsets.length} 0 obj\n`));
    if (parts) {
      const length = parts.reduce((n, part) => n + part.length, 0);
      append(ascii(`<< ${body} /Length ${length} >>\nstream\n`));
      parts.forEach(append);
      append(ascii("\nendstream"));
    } else append(ascii(body));
    append(ascii("\nendobj\n"));
  };
  const { width, height, parts } = posterData(png);
  const prc = format === "prc";
  append(Buffer.from(`%PDF-1.7\n%\xe2\xe3\xcf\xd3\n`, "latin1"));
  const extensions = prc ? " /Extensions << /ADBE << /BaseVersion /1.7 /ExtensionLevel 3 >> >>" : "";
  object(`<< /Type /Catalog /Pages 2 0 R${extensions} >>`);
  object("<< /Type /Pages /Count 1 /Kids [3 0 R] >>");
  object("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 792 612] /Resources << /Font << /F1 4 0 R >> /XObject << /Poster 6 0 R >> >> /Contents 5 0 R /Annots [8 0 R] >>");
  object("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  object("", [ascii("BT /F1 16 Tf 36 575 Td (3D model) Tj ET\nq 1 0 0 1 36 20 cm /Poster Do Q")]);
  object("/Type /XObject /Subtype /Form /BBox [0 0 720 540] /Resources << /XObject << /Im 7 0 R >> >>", [ascii("q 720 0 0 540 0 0 cm /Im Do Q")]);
  object(`/Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /DecodeParms << /Predictor 15 /Colors 3 /BitsPerComponent 8 /Columns ${width} >>`, parts);
  object("<< /Type /Annot /Subtype /3D /P 3 0 R /Rect [36 20 756 560] /F 4 /Contents (3D model) /AP << /N 6 0 R >> /3DD 9 0 R /3DV 10 0 R /3DA << /A /XA /D /PI >> >>");
  object(`/Type /3D /Subtype /${prc ? "PRC" : "U3D"} /VA [10 0 R 11 0 R 12 0 R 13 0 R] /DV 10 0 R`, [model]);
  const a = 1 / Math.sqrt(2), b = 1 / Math.sqrt(6), c = 1 / Math.sqrt(3);
  object(view("Isometric", [-a,-a,0], [-b,b,2*b], [-c,c,-c], scene));
  object(view("Front", [-1,0,0], [0,0,1], [0,1,0], scene));
  object(view("Top", [-1,0,0], [0,1,0], [0,0,-1], scene));
  object(view("Right", [0,-1,0], [0,0,1], [-1,0,0], scene));
  const start = size;
  append(ascii(`xref\n0 ${offsets.length+1}\n0000000000 65535 f \n`));
  offsets.forEach(offset => append(ascii(`${String(offset).padStart(10, "0")} 00000 n \n`)));
  append(ascii(`trailer\n<< /Size ${offsets.length+1} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`));
  return Buffer.concat(chunks, size);
}
