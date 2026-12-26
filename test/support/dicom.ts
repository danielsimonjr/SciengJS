/** A synthetic two by two Part 10 image, with fake personal tags and an unrelated nested image. */
export function dicom(options: {
  syntax?: "implicit" | "explicit" | "big" | "rle" | "jpeg";
  rgb?: boolean; planar?: boolean; frames?: number; signed?: boolean; inverse?: boolean;
  depth?: number; bad?: "size" | "vr" | "offset" | "run" | "window" | "end" | "duplicate" | "dimensions";
} = {}): Uint8Array {
  const { syntax = "explicit", frames = 1, rgb, signed, planar, inverse, bad, depth = 1 } = options;
  const bytes = new Array<number>(128).fill(0);
  const text = (s: string) => [...new TextEncoder().encode(s)];
  bytes.push(...text("DICM"));
  let big = false;
  let implicit = false;
  function word(value: number, size = 2) {
    const b = Array.from({ length: size }, (_, i) => (value >>> (8 * i)) & 255);
    return big ? b.reverse() : b;
  }
  function element(tag: number, vr: string, data: number[], length = data.length) {
    bytes.push(...word(tag >>> 16), ...word(tag));
    if (implicit || vr === "") bytes.push(...word(length, 4));
    else {
      bytes.push(...text(vr));
      if (["OB", "OW", "SQ"].includes(vr)) bytes.push(0, 0, ...word(length, 4));
      else bytes.push(...word(length));
    }
    bytes.push(...data);
  }
  function str(tag: number, vr: string, s: string) {
    element(tag, vr, text(s + (s.length % 2 ? vr === "UI" ? "\0" : " " : "")));
  }
  const suffix = { implicit: "", explicit: ".1", big: ".2", rle: ".5", jpeg: ".4.50" }[syntax];
  str(0x00020010, "UI", "1.2.840.10008.1.2" + suffix);
  big = syntax === "big";
  implicit = syntax === "implicit";
  for (let i = 0; i < depth; i++) {
    element(0x00081111, "SQ", [], -1);
    element(0xfffee000, "", [], -1);
  }
  if (depth) element(0x00280010, "US", word(400));
  for (let i = 0; i < depth; i++) {
    element(0xfffee00d, "", []);
    if (bad !== "end") element(0xfffee0dd, "", []);
  }
  str(0x00100010, "PN", "PRIVATE^EXAMPLE");
  str(0x00100020, "LO", "synthetic-ID");
  element(0x00280002, "US", word(rgb ? 3 : 1));
  str(0x00280004, "CS", rgb ? "RGB" : inverse ? "MONOCHROME1" : "MONOCHROME2");
  if (rgb) element(0x00280006, "US", word(planar ? 1 : 0));
  str(0x00280008, "IS", String(frames));
  element(0x00280010, bad === "vr" ? "SS" : "US", word(bad === "dimensions" ? 65535 : 2));
  if (bad === "duplicate") element(0x00280010, "US", word(2));
  element(0x00280011, "US", word(bad === "dimensions" ? 65535 : 2));
  element(0x00280100, "US", word(signed ? 16 : 8));
  element(0x00280101, "US", word(signed ? 12 : 8));
  element(0x00280102, "US", word(signed ? 11 : 7));
  element(0x00280103, "US", word(signed ? 1 : 0));
  if (!rgb) {
    str(0x00281050, "DS", signed ? "10" : "128");
    str(0x00281051, "DS", bad === "window" ? "PRIVATE" : signed ? "5" : "256");
    if (signed) {
      str(0x00281052, "DS", "10");
      str(0x00281053, "DS", "2");
    }
  }
  const mono = [0, 64, 128, 255];
  const planes = [[255, 0, 0, 255], [0, 255, 0, 255], [0, 0, 255, 255]];
  if (syntax === "rle") {
    element(0x7fe00010, "OB", [], -1);
    const segments = rgb ? planes : [mono];
    const size = 64 + 6 * segments.length;
    element(0xfffee000, "", Array.from({ length: frames }, (_, i) => word(i * (8 + size) + (bad === "offset" ? 1 : 0), 4)).flat());
    for (let i = 0; i < frames; i++) {
      const header = [segments.length, ...segments.map((_, j) => 64 + 6 * j), ...Array(15 - segments.length).fill(0)];
      const payload = segments.flatMap(segment => i === 0 ? [bad === "run" ? 4 : 3, ...segment, 0] : [253, 85, 128, 128, 128, 128]);
      element(0xfffee000, "", [...header.flatMap(n => word(n, 4)), ...payload]);
    }
    element(0xfffee0dd, "", []);
  } else {
    const pixels = signed ? [-2, -1, 0, 1].flatMap(n => word(n)) : !rgb ? mono
      : planar ? planes.flat() : mono.flatMap((_, i) => planes.map(p => p[i]!));
    const all = Array.from({ length: frames }, (_, i) => i ? pixels.map(() => 85) : pixels).flat();
    element(0x7fe00010, signed ? "OW" : "OB", bad === "size" ? all.slice(2) : all);
  }
  return Uint8Array.from(bytes);
}
