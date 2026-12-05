// Small STEP and IGES fixtures for the length units. The STEP file is a cube of side L in the unit of the file, and
// the IGES file is the corpus cube with its global section rewritten. A reader that honours the unit gives the cube a
// side of L times the size of the unit, in millimetres.

/** The length unit of a STEP fixture: an SI prefix of the metre, or a conversion based unit with a name and a factor in millimetres. */
export type StepUnit = { prefix: string | null } | { name: string; millimetres: number; base?: "milli" | "metre" } | { entity: string };

/** A STEP real: a decimal point is required, and an exponent is written as `1.E-7`. */
function real(v: number): string {
  const [mantissa, exponent] = v.toExponential(15).split("e") as [string, string];
  const plain = Number(mantissa) === 0 ? "0." : String(Number(mantissa)).includes(".") ? String(Number(mantissa)) : `${Number(mantissa)}.`;
  return exponent === "+0" ? plain : `${plain}E${exponent.replace("+", "")}`;
}

/** The entities of the unit and of the context that holds it, starting at the id `first`. The unit of length has the id `first`. */
function unitEntities(unit: StepUnit, first: number): string[] {
  const length = first;
  const lines: string[] = [];
  if ("entity" in unit) return [`#${length}=${unit.entity};`];
  if ("prefix" in unit) {
    const prefix = unit.prefix === null ? "$" : `.${unit.prefix}.`;
    lines.push(`#${length}=( LENGTH_UNIT() NAMED_UNIT(*) SI_UNIT(${prefix},.METRE.) );`);
    return lines;
  }
  lines.push(`#${length}=( CONVERSION_BASED_UNIT('${unit.name}',#${length + 1}) LENGTH_UNIT() NAMED_UNIT(#${length + 3}) );`);
  const metre = unit.base === "metre";
  lines.push(`#${length + 1}=LENGTH_MEASURE_WITH_UNIT(LENGTH_MEASURE(${real(metre ? unit.millimetres / 1000 : unit.millimetres)}),#${length + 2});`);
  lines.push(`#${length + 2}=( LENGTH_UNIT() NAMED_UNIT(*) SI_UNIT(${metre ? "$" : ".MILLI."},.METRE.) );`.replace("NAMED_UNIT(*)", `NAMED_UNIT(#${length + 3})`));
  lines.push(`#${length + 3}=DIMENSIONAL_EXPONENTS(1.,0.,0.,0.,0.,0.,0.);`);
  return lines;
}

/** The vertices of a cube, and the faces as vertex loops that run counter-clockwise seen from outside. */
const CORNERS = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]];
const FACES: { loop: number[]; normal: number[] }[] = [
  { loop: [0, 3, 2, 1], normal: [0, 0, -1] },
  { loop: [4, 5, 6, 7], normal: [0, 0, 1] },
  { loop: [0, 1, 5, 4], normal: [0, -1, 0] },
  { loop: [1, 2, 6, 5], normal: [1, 0, 0] },
  { loop: [2, 3, 7, 6], normal: [0, 1, 0] },
  { loop: [3, 0, 4, 7], normal: [-1, 0, 0] },
];

/** A STEP file with one cube, from the origin to (side, side, side), written in the given unit of length. */
export function stepCube(side: number, unit: StepUnit): string {
  const out: string[] = [];
  let id = 100;
  const add = (text: (id: number) => string): number => {
    const mine = id++;
    out.push(`#${mine}=${text(mine)};`);
    return mine;
  };
  const num = real;
  const dir = (d: number[]): number => add(() => `DIRECTION('',(${d.map(num).join(",")}))`);
  const point = (p: number[]): number => add(() => `CARTESIAN_POINT('',(${p.map((v) => num(v * side)).join(",")}))`);
  const points = CORNERS.map(point);
  const vertices = points.map((p) => add(() => `VERTEX_POINT('',#${p})`));
  // One edge for each pair of corners that a face loop joins. The edge runs in the direction of its first use.
  const edges = new Map<string, { id: number; from: number }>();
  const edgeOf = (a: number, b: number): { id: number; forward: boolean } => {
    const key = a < b ? `${a},${b}` : `${b},${a}`;
    let edge = edges.get(key);
    if (edge === undefined) {
      const vector = add(() => `VECTOR('',#${dir(CORNERS[b]!.map((v, i) => v - CORNERS[a]![i]!))},${num(side)})`);
      const line = add(() => `LINE('',#${points[a]},#${vector})`);
      edge = { id: add(() => `EDGE_CURVE('',#${vertices[a]},#${vertices[b]},#${line},.T.)`), from: a };
      edges.set(key, edge);
    }
    return { id: edge.id, forward: edge.from === a };
  };
  const faces = FACES.map(({ loop, normal }) => {
    const oriented = loop.map((a, i) => {
      const edge = edgeOf(a, loop[(i + 1) % loop.length]!);
      return add(() => `ORIENTED_EDGE('',*,*,#${edge.id},${edge.forward ? ".T." : ".F."})`);
    });
    const edgeLoop = add(() => `EDGE_LOOP('',(${oriented.map((o) => `#${o}`).join(",")}))`);
    const bound = add(() => `FACE_OUTER_BOUND('',#${edgeLoop},.T.)`);
    const first = CORNERS[loop[0]!]!;
    const second = CORNERS[loop[1]!]!;
    const placement = add(() => `AXIS2_PLACEMENT_3D('',#${points[loop[0]!]},#${dir(normal)},#${dir(second.map((v, i) => v - first[i]!))})`);
    const plane = add(() => `PLANE('',#${placement})`);
    return add(() => `ADVANCED_FACE('',(#${bound}),#${plane},.T.)`);
  });
  const shell = add(() => `CLOSED_SHELL('',(${faces.map((f) => `#${f}`).join(",")}))`);
  const solid = add(() => `MANIFOLD_SOLID_BREP('cube',#${shell})`);
  const lengthUnit = id;
  const unitLines = unitEntities(unit, lengthUnit);
  id += unitLines.length;
  const angle = id++;
  const solidAngle = id++;
  const uncertainty = id++;
  const context = id++;
  const head = [
    "#1=APPLICATION_CONTEXT('automotive design');",
    "#2=APPLICATION_PROTOCOL_DEFINITION('international standard','automotive_design',2000,#1);",
    "#3=PRODUCT_CONTEXT('',#1,'mechanical');",
    "#4=PRODUCT('cube','cube','',(#3));",
    "#5=PRODUCT_DEFINITION_FORMATION('','',#4);",
    "#6=PRODUCT_DEFINITION_CONTEXT('part definition',#1,'design');",
    "#7=PRODUCT_DEFINITION('design','',#5,#6);",
    "#8=PRODUCT_DEFINITION_SHAPE('','',#7);",
    "#9=SHAPE_DEFINITION_REPRESENTATION(#8,#10);",
    `#10=ADVANCED_BREP_SHAPE_REPRESENTATION('',(#${solid}),#${context});`,
  ];
  const tail = [
    ...unitLines,
    `#${angle}=( NAMED_UNIT(*) PLANE_ANGLE_UNIT() SI_UNIT($,.RADIAN.) );`,
    `#${solidAngle}=( NAMED_UNIT(*) SI_UNIT($,.STERADIAN.) SOLID_ANGLE_UNIT() );`,
    `#${uncertainty}=UNCERTAINTY_MEASURE_WITH_UNIT(LENGTH_MEASURE(1.E-07),#${lengthUnit},'distance_accuracy_value','confusion accuracy');`,
    `#${context}=( GEOMETRIC_REPRESENTATION_CONTEXT(3) GLOBAL_UNCERTAINTY_ASSIGNED_CONTEXT((#${uncertainty})) GLOBAL_UNIT_ASSIGNED_CONTEXT((#${lengthUnit},#${angle},#${solidAngle})) REPRESENTATION_CONTEXT('ID','3D') );`,
  ];
  return [
    "ISO-10303-21;",
    "HEADER;",
    "FILE_DESCRIPTION(('cube'),'2;1');",
    "FILE_NAME('cube.stp','2026-01-01T00:00:00',(''),(''),'','','');",
    "FILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 1 }'));",
    "ENDSEC;",
    "DATA;",
    ...head,
    ...out,
    ...tail,
    "ENDSEC;",
    "END-ISO-10303-21;",
    "",
  ].join("\n");
}

/**
 * The corpus IGES cube (10 units on a side) with the unit of the global section replaced. The geometry stays the same
 * numbers, so the cube is 10 times the length of the named unit. The global section is written again in lines of 72
 * characters, and the terminate line counts the new lines.
 * @param flag Parameter 14 of the global section: the units flag. An empty string writes the default of the format.
 * @param name Parameter 15, the unit name, or `undefined` to leave it empty.
 * @param explicitDelimiters Write parameters 1 and 2 as `1H,` and `1H;`, and not as empty parameters.
 */
export function igesCube(corpus: string, flag: number | string, name?: string, explicitDelimiters = false): string {
  const lines = corpus.split("\n").map((line) => line.replace(/\r$/, ""));
  const section = (letter: string): string[] => lines.filter((line) => line[72] === letter);
  const original = section("G").map((line) => line.slice(0, 72)).join("");
  const anchor = "2,2HMM,";
  if (!original.includes(anchor)) throw new Error("the corpus global section has no unit parameters");
  const unitText = name === undefined ? `${flag},,` : `${flag},${name.length}H${name},`;
  let text = original.replace(anchor, unitText).trimEnd();
  if (explicitDelimiters) {
    if (!text.startsWith(",,,")) throw new Error("the corpus global section does not start with empty delimiters");
    text = `1H,,1H;,,${text.slice(3)}`;
  }
  const global: string[] = [];
  for (let i = 0; i < text.length; i += 72) {
    global.push(`${text.slice(i, i + 72).padEnd(72, " ")}G${String(global.length + 1).padStart(7, " ")}`);
  }
  const count = (letter: string, n: number): string => `${letter}${String(n).padStart(7, " ")}`;
  const terminate = `${count("S", section("S").length)}${count("G", global.length)}${count("D", section("D").length)}${count("P", section("P").length)}`.padEnd(72, " ") + "T      1";
  return [...section("S"), ...global, ...section("D"), ...section("P"), terminate, ""].join("\n");
}
