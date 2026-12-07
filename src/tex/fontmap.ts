// The font map of the TeX stage. A bundle can hold fonts whose TFM name differs from the name of the outline file, and whose
// glyph names come from an encoding file that the font file does not hold. The Latin Modern fonts are such fonts: the TFM
// `ec-lmr10` and the TFM `rm-lmr10` use the one outline file `lmr10.pfb`, each with its own encoding. A dvips map file
// (`lm.map`) names the outline file and the encoding file of each TFM name. This module reads that map and the encoding files.
import type { FontFiles } from "./dvi.ts";

/** The names of the map files that the tree may hold. A later file wins over an earlier file for the same font name. */
export const FONT_MAP_FILES: readonly string[] = ["lm.map"];

/** The number of codes of an encoding. */
const CODES = 256;

/** The files that a map line names for one font: the outline file and, when the line has one, the encoding file. */
export interface MapEntry {
  /** The outline file name, in lower case. */
  pfb: string;
  /** The encoding file name, in lower case, or `null` when the font keeps the encoding of its own file. */
  encoding: string | null;
}

const decode = (bytes: Uint8Array): string => new TextDecoder().decode(bytes);

/**
 * Reads the text of a dvips map file. Each line holds a TFM name, a PostScript name, an optional quoted PostScript part and
 * the files that the line downloads: `<name.enc` or `<[name.enc` for an encoding, `<name.pfb` for an outline. A comment line
 * starts with `%`. A line with no outline file gives no entry. A font name that two lines give keeps the last line.
 * Every name in the result is in lower case, as the names of the file tree are.
 */
export function parseFontMap(text: string): Map<string, MapEntry> {
  const out = new Map<string, MapEntry>();
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (line === "" || line.startsWith("%")) continue;
    const words = line.replace(/"[^"]*"/g, " ").split(/\s+/);
    let pfb: string | undefined;
    let encoding: string | null = null;
    for (const word of words.slice(1)) {
      if (!word.startsWith("<")) continue;
      const file = word.replace(/^<\[?/, "").toLowerCase();
      if (file.endsWith(".pfb") || file.endsWith(".pfa")) pfb = file;
      else if (file.endsWith(".enc")) encoding = file;
    }
    if (pfb !== undefined) out.set(words[0]!.toLowerCase(), { pfb, encoding });
  }
  return out;
}

/**
 * Reads the text of a dvips encoding file: a vector of 256 glyph names in brackets. The name `.notdef` gives `undefined`.
 * Comments start with `%`. A file that does not hold exactly 256 names throws, so a short vector never shifts the codes.
 */
export function parseEncoding(text: string): (string | undefined)[] {
  const body = text.replace(/%[^\r\n]*/g, "");
  const open = body.indexOf("[");
  const close = body.indexOf("]", open);
  const names = open < 0 || close < 0 ? [] : [...body.slice(open + 1, close).matchAll(/\/([^\s/[\]]+)/g)].map((m) => m[1]!);
  if (names.length !== CODES) throw new Error(`the encoding file names ${names.length} glyphs, and ${CODES} are expected`);
  return names.map((n) => (n === ".notdef" ? undefined : n));
}

/**
 * Makes the font lookup of a tree for `dviToSvg`. `get` reads a file of the tree by its lower-case name.
 * A font that the map names takes the outline file and the encoding of the map, also when a file of the font name exists:
 * the file of the font name holds another encoding. Any other font uses the file `<name>.pfb` and the encoding of that file.
 * A font with no TFM file gives `null`. A map that names an encoding file that the tree lacks throws.
 * The lookup reads the map files once, and each encoding file once.
 */
export function fontLookup(get: (name: string) => Uint8Array | undefined): (name: string) => FontFiles | null {
  let map: Map<string, MapEntry> | undefined;
  const encodings = new Map<string, (string | undefined)[]>();
  const mapOf = (): Map<string, MapEntry> => {
    if (map === undefined) {
      map = new Map();
      for (const file of FONT_MAP_FILES) {
        const bytes = get(file);
        if (bytes !== undefined) for (const [name, entry] of parseFontMap(decode(bytes))) map.set(name, entry);
      }
    }
    return map;
  };
  return (name) => {
    const tfm = get(`${name}.tfm`);
    if (tfm === undefined) return null;
    const entry = mapOf().get(name.toLowerCase());
    if (entry === undefined) return { tfm, pfb: get(`${name}.pfb`) ?? null, encoding: null };
    const pfb = get(entry.pfb) ?? null;
    if (pfb === null || entry.encoding === null) return { tfm, pfb, encoding: null };
    let encoding = encodings.get(entry.encoding);
    if (encoding === undefined) {
      const bytes = get(entry.encoding);
      if (bytes === undefined) throw new Error(`the font map names the encoding file ${entry.encoding} for the font ${name}, and the tree has no such file`);
      encoding = parseEncoding(decode(bytes));
      encodings.set(entry.encoding, encoding);
    }
    return { tfm, pfb, encoding };
  };
}
