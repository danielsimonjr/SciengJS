/** Writes five points, one variable length record and one extra byte per point. */
export function tile(format = 7, minor = 4): Uint8Array {
  const size = [20, 28, 26, 34, 57, 63, 30, 36, 38][format]! + 1;
  const header = [227, 235, 375][minor - 2]!;
  const start = header + 55;
  const bytes = new Uint8Array(start + 5 * size);
  const view = new DataView(bytes.buffer);
  bytes.set([76, 65, 83, 70]);
  bytes.set([1, minor], 24);
  view.setUint16(94, header, true);
  view.setUint32(96, start, true);
  view.setUint32(100, 1, true);
  view.setUint16(header + 20, 1, true);
  bytes[104] = format;
  view.setUint16(105, size, true);
  if (format < 6) view.setUint32(107, 5, true);
  if (minor === 4) view.setBigUint64(247, 5n, true);
  for (let axis = 0; axis < 3; axis++) {
    view.setFloat64(131 + axis * 8, 0.5, true);
    view.setFloat64(155 + axis * 8, 10, true);
    view.setFloat64(179 + axis * 16, 11 + axis, true);
    view.setFloat64(187 + axis * 16, 9 + axis, true);
  }
  for (let i = 0; i < 5; i++) {
    const startOfPoint = start + i * size;
    for (let axis = 0; axis < 3; axis++) view.setInt32(startOfPoint + axis * 4, i - 2 + axis * 2, true);
    bytes[startOfPoint + (format < 6 ? 15 : 16)] = format < 6 ? i + 32 : i;
    const rgb = [0, 0, 20, 28, 0, 0, 0, 30, 30][format]!;
    if (rgb) view.setUint16(startOfPoint + rgb + 2, 65535, true);
  }
  return bytes;
}
