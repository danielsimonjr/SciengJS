/** Builds an ASCII DXF text from a flat list: a code, then its value, then the next code. The lines end with LF. */
export function groups(...list: (number | string)[]): string {
  return list.map((item) => String(item)).join("\n") + "\n";
}

/** One section of a DXF text, with its start and its end. */
export function section(name: string, ...list: (number | string)[]): string {
  return groups(0, "SECTION", 2, name, ...list, 0, "ENDSEC");
}

/** A DXF text with the given sections and the end mark. */
export function dxfFile(...sections: string[]): string {
  return sections.join("") + groups(0, "EOF");
}

/** A DXF text with one ENTITIES section that holds the given groups. */
export function entities(...list: (number | string)[]): string {
  return dxfFile(section("ENTITIES", ...list));
}
