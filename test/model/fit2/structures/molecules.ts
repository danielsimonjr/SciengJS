type Build = (source: string, copies: number) => string;
const field = (value: number, width: number) => String(value).padStart(width);

// Repeat whole V2000 fragments. Renumber the bonds and both charges of each glycine.
const mol: Build = (source, n) => {
  const lines = source.split("\n");
  const header = [...lines.slice(0, 3), field(5 * n, 3) + field(4 * n, 3) + lines[3].slice(6)];
  const atoms: string[] = [], bonds: string[] = [], charges: string[] = [];
  for (let i = 0; i < n; i++) {
    for (const row of lines.slice(4, 9)) {
      atoms.push((Number(row.slice(0, 10)) + i * 5).toFixed(4).padStart(10) + row.slice(10));
    }
    for (const row of lines.slice(9, 13)) {
      bonds.push(field(Number(row.slice(0, 3)) + i * 5, 3) + field(Number(row.slice(3, 6)) + i * 5, 3) + row.slice(6));
    }
    charges.push("M  CHG  2" + field(i * 5 + 1, 4) + "   1" + field(i * 5 + 4, 4) + "  -1");
  }
  return [...header, ...atoms, ...bonds, ...charges, ...lines.slice(14)].join("\n");
};

const xyz: Build = (source, n) => {
  const [, title, ...atoms] = source.trim().split("\n");
  const lines = [String(n * atoms.length), title];
  for (let i = 0; i < n; i++) {
    for (const atom of atoms) lines.push(atom.replace(/0\.0000$/, (i * 4).toFixed(4)));
  }
  return lines.join("\n") + "\n";
};

const pdb: Build = (source, n) => {
  const rows = source.trimEnd().split("\n");
  const atoms = rows.filter(row => /^(ATOM|HETATM|TER)/.test(row));
  const links = rows.filter(row => row.startsWith("CONECT"));
  const lines = rows.slice(0, rows.indexOf(atoms[0]));
  const bonds: string[] = [];
  for (let i = 0; i < n; i++) {
    const serial = (old: string) => field(Number(old) + 15 * i, 5);
    for (const atom of atoms) {
      const residue = field([1, 2, 101, 201].indexOf(Number(atom.slice(22, 26))) + 1 + 4 * i, 4);
      const start = atom.slice(0, 6) + serial(atom.slice(6, 11)) + atom.slice(11, 22) + residue;
      const z = (Number(atom.slice(46, 54)) + i * 4).toFixed(3).padStart(8);
      lines.push(atom.startsWith("TER") ? start : start + atom.slice(26, 46) + z + atom.slice(54));
    }
    for (const line of links) bonds.push("CONECT" + line.slice(6).replace(/.{5}/g, serial));
  }
  return [...lines, ...bonds, "END", ""].join("\n");
};

const cif: Build = (source, n) => {
  const rows = source.split("\n");
  const start = rows.findIndex(row => row.startsWith("  C1 "));
  const a = rows.findIndex(row => row.startsWith("_cell_length_a"));
  rows[a] = "_cell_length_a   " + (3.56679 * n).toFixed(5) + "(3)";
  const atoms: string[] = [];
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < 2; j++) {
      const parts = rows[start + j].trim().split(/\s+/);
      parts[0] = "C" + (2 * i + j + 1);
      parts[2] = ((Number(parts[2]) + i) / n).toFixed(7);
      atoms.push("  " + parts.join("  "));
    }
  }
  return [...rows.slice(0, start), ...atoms, ...rows.slice(start + 2)].join("\n");
};

export const molecules: Record<string, Build> = {
  mol, xyz, pdb, cif,
  smiles: (s, n) => Array(n).fill(s.trim()).join("."),
  sdf: (s, n) => Array.from({ length: n }, (_, i) =>
    s.replace(/(^|\$\$\$\$\n)([^\n]+)/g, "$1$2 " + i)).join(""),
};
