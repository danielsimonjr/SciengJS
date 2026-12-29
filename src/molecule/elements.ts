/**
 * The element table of the molecule readers, of the design section "The element table". The numbers are common textbook
 * values: single-bond covalent radii, van der Waals radii for the display, and the colours of the CPK convention.
 */

/** One element: its symbol, its radii in angstrom and its RGB colour in the range 0 to 1. */
export interface ElementData {
  /** The atomic number. An unknown element has 0. */
  number: number;
  symbol: string;
  /** The single-bond covalent radius. The bond search uses it. */
  covalent: number;
  /** The display radius: a van der Waals radius. */
  display: number;
  color: [number, number, number];
}

/** The rows of the table: the atomic number, the symbol, the covalent radius, the display radius and the colour as hex. */
const ROWS: readonly (readonly [number, string, number, number, number])[] = [
  [1, "H", 0.31, 1.1, 0xffffff],
  [2, "He", 0.28, 1.4, 0xd9ffff],
  [3, "Li", 1.28, 1.82, 0xcc80ff],
  [4, "Be", 0.96, 1.53, 0xc2ff00],
  [5, "B", 0.84, 1.92, 0xffb5b5],
  [6, "C", 0.76, 1.7, 0x909090],
  [7, "N", 0.71, 1.55, 0x3050f8],
  [8, "O", 0.66, 1.52, 0xff0d0d],
  [9, "F", 0.57, 1.47, 0x90e050],
  [10, "Ne", 0.58, 1.54, 0xb3e3f5],
  [11, "Na", 1.66, 2.27, 0xab5cf2],
  [12, "Mg", 1.41, 1.73, 0x8aff00],
  [13, "Al", 1.21, 1.84, 0xbfa6a6],
  [14, "Si", 1.11, 2.1, 0xf0c8a0],
  [15, "P", 1.07, 1.8, 0xff8000],
  [16, "S", 1.05, 1.8, 0xffff30],
  [17, "Cl", 1.02, 1.75, 0x1ff01f],
  [18, "Ar", 1.06, 1.88, 0x80d1e3],
  [19, "K", 2.03, 2.75, 0x8f40d4],
  [20, "Ca", 1.76, 2.31, 0x3dff00],
  [21, "Sc", 1.7, 2.11, 0xe6e6e6],
  [22, "Ti", 1.6, 2.0, 0xbfc2c7],
  [23, "V", 1.53, 2.0, 0xa6a6ab],
  [24, "Cr", 1.39, 2.0, 0x8a99c7],
  [25, "Mn", 1.39, 2.0, 0x9c7ac7],
  [26, "Fe", 1.32, 2.0, 0xe06633],
  [27, "Co", 1.26, 2.0, 0xf090a0],
  [28, "Ni", 1.24, 1.63, 0x50d050],
  [29, "Cu", 1.32, 1.4, 0xc88033],
  [30, "Zn", 1.22, 1.39, 0x7d80b0],
  [31, "Ga", 1.22, 1.87, 0xc28f8f],
  [32, "Ge", 1.2, 2.11, 0x668f8f],
  [33, "As", 1.19, 1.85, 0xbd80e3],
  [34, "Se", 1.2, 1.9, 0xffa100],
  [35, "Br", 1.2, 1.85, 0xa62929],
  [36, "Kr", 1.16, 2.02, 0x5cb8d1],
  [37, "Rb", 2.2, 3.03, 0x702eb0],
  [38, "Sr", 1.95, 2.49, 0x00ff00],
  [39, "Y", 1.9, 2.0, 0x94ffff],
  [40, "Zr", 1.75, 2.0, 0x94e0e0],
  [41, "Nb", 1.64, 2.0, 0x73c2c9],
  [42, "Mo", 1.54, 2.0, 0x54b5b5],
  [43, "Tc", 1.47, 2.0, 0x3b9e9e],
  [44, "Ru", 1.46, 2.0, 0x248f8f],
  [45, "Rh", 1.42, 2.0, 0x0a7d8c],
  [46, "Pd", 1.39, 1.63, 0x006985],
  [47, "Ag", 1.45, 1.72, 0xc0c0c0],
  [48, "Cd", 1.44, 1.58, 0xffd98f],
  [49, "In", 1.42, 1.93, 0xa67573],
  [50, "Sn", 1.39, 2.17, 0x668080],
  [51, "Sb", 1.39, 2.06, 0x9e63b5],
  [52, "Te", 1.38, 2.06, 0xd47a00],
  [53, "I", 1.39, 1.98, 0x940094],
  [54, "Xe", 1.4, 2.16, 0x429eb0],
  [55, "Cs", 2.44, 3.43, 0x57178f],
  [56, "Ba", 2.15, 2.68, 0x00c900],
  [57, "La", 2.07, 2.0, 0x70d4ff],
  [58, "Ce", 2.04, 2.0, 0xffffc7],
  [64, "Gd", 1.96, 2.0, 0x45ffc7],
  [72, "Hf", 1.75, 2.0, 0x4dc2ff],
  [73, "Ta", 1.7, 2.0, 0x4da6ff],
  [74, "W", 1.62, 2.0, 0x2194d6],
  [75, "Re", 1.51, 2.0, 0x267dab],
  [76, "Os", 1.44, 2.0, 0x266696],
  [77, "Ir", 1.41, 2.0, 0x175487],
  [78, "Pt", 1.36, 1.75, 0xd0d0e0],
  [79, "Au", 1.36, 1.66, 0xffd123],
  [80, "Hg", 1.32, 1.55, 0xb8b8d0],
  [81, "Tl", 1.45, 1.96, 0xa6544d],
  [82, "Pb", 1.46, 2.02, 0x575961],
  [83, "Bi", 1.48, 2.07, 0x9e4fb5],
  [92, "U", 1.96, 1.86, 0x008fff],
];

/** The covalent radius of an unknown element. */
export const DEFAULT_COVALENT = 1.5;
/** The display radius of an unknown element. */
export const DEFAULT_DISPLAY = 2.0;
/** The colour of an unknown element: a pink. */
export const DEFAULT_COLOR: [number, number, number] = [1, 0x14 / 255, 0x93 / 255];

/** The colour of a hex number as three values from 0 to 1. */
function rgb(hex: number): [number, number, number] {
  return [(hex >> 16) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
}

const BY_SYMBOL = new Map<string, ElementData>();
const BY_NUMBER = new Map<number, ElementData>();
for (const [number, symbol, covalent, display, hex] of ROWS) {
  const data: ElementData = { number, symbol, covalent, display, color: rgb(hex) };
  BY_SYMBOL.set(symbol, data);
  BY_NUMBER.set(number, data);
}

/** The number of the rows of the table. */
export const ELEMENT_COUNT = ROWS.length;

/** The symbol in its usual form: the first letter in upper case and each other letter in lower case. */
export function normalizeSymbol(text: string): string {
  const len = text.length;
  if (len === 0) return "";
  const c0 = text.charCodeAt(0);
  if (len === 1) return c0 >= 65 && c0 <= 90 ? text : text.toUpperCase();
  const c1 = text.charCodeAt(1);
  if (len === 2 && c0 >= 65 && c0 <= 90 && c1 >= 97 && c1 <= 122) return text;
  return text.charAt(0).toUpperCase() + text.slice(1).toLowerCase();
}

/** Whether the table holds the symbol. The symbol is in its usual form. */
export function isKnownElement(symbol: string): boolean {
  return BY_SYMBOL.has(symbol);
}

/** The symbol of an atomic number, or undefined when the table has no row for the number. */
export function symbolOfNumber(number: number): string | undefined {
  return BY_NUMBER.get(number)?.symbol;
}

/** The data of a symbol in its usual form. An unknown symbol gets the default radii and the default colour. */
export function elementData(symbol: string): ElementData {
  return BY_SYMBOL.get(symbol) ?? { number: 0, symbol, covalent: DEFAULT_COVALENT, display: DEFAULT_DISPLAY, color: DEFAULT_COLOR };
}
