/** The two unit shapes of the molecule mesh: a sphere and the side of a cylinder, each at four levels of detail. */

/** A shape as flat arrays: three values for each vertex, and three vertex positions for each triangle. */
export interface UnitShape {
  positions: Float64Array;
  indices: Uint32Array;
}

/** The triangle counts of the sphere and of the cylinder at each level of detail. Level 0 is the finest. */
export const DETAIL_LEVELS = [
  { sphere: 320, cylinder: 32 },
  { sphere: 80, cylinder: 16 },
  { sphere: 20, cylinder: 12 },
  { sphere: 8, cylinder: 6 },
] as const;

/** The golden ratio: the vertices of an icosahedron are the corners of three golden rectangles. */
const PHI = (1 + Math.sqrt(5)) / 2;

const ICOSAHEDRON = {
  vertices: [-1, PHI, 0, 1, PHI, 0, -1, -PHI, 0, 1, -PHI, 0, 0, -1, PHI, 0, 1, PHI, 0, -1, -PHI, 0, 1, -PHI, PHI, 0, -1, PHI, 0, 1, -PHI, 0, -1, -PHI, 0, 1],
  faces: [
    0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8,
    3, 9, 4, 3, 4, 2, 3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1,
  ],
};

const OCTAHEDRON = {
  vertices: [1, 0, 0, -1, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 1, 0, 0, -1],
  faces: [0, 2, 4, 2, 1, 4, 1, 3, 4, 3, 0, 4, 2, 0, 5, 1, 2, 5, 3, 1, 5, 0, 3, 5],
};

/** The base solid and the number of subdivisions of the sphere at each level. */
const SPHERE_RECIPES = [
  { base: ICOSAHEDRON, divisions: 2 },
  { base: ICOSAHEDRON, divisions: 1 },
  { base: ICOSAHEDRON, divisions: 0 },
  { base: OCTAHEDRON, divisions: 0 },
] as const;

/** The number of the sides of the cylinder at each level. A cylinder has two triangles for each side. */
const CYLINDER_SIDES = [16, 8, 6, 3] as const;

/** Adds a vertex at the distance 1 from the centre and gives its position in the list. */
function addVertex(vertices: number[], x: number, y: number, z: number): number {
  const length = Math.hypot(x, y, z);
  vertices.push(x / length, y / length, z / length);
  return vertices.length / 3 - 1;
}

/**
 * The unit sphere of a level: an icosahedron or an octahedron, with each triangle divided into four as many times as
 * the level tells. Each vertex is at the distance 1 from the origin, and each triangle is turned outward.
 */
export function unitSphere(level: number): UnitShape {
  const recipe = SPHERE_RECIPES[level]!;
  const vertices: number[] = [];
  for (let i = 0; i < recipe.base.vertices.length; i += 3) addVertex(vertices, recipe.base.vertices[i]!, recipe.base.vertices[i + 1]!, recipe.base.vertices[i + 2]!);
  let faces: number[] = [...recipe.base.faces];
  for (let division = 0; division < recipe.divisions; division++) {
    /** The vertex in the middle of each edge that the pass has divided, by the two ends of the edge. */
    const middles = new Map<number, number>();
    const middle = (a: number, b: number): number => {
      const key = Math.min(a, b) * 65536 + Math.max(a, b);
      let at = middles.get(key);
      if (at === undefined) {
        at = addVertex(vertices, vertices[3 * a]! + vertices[3 * b]!, vertices[3 * a + 1]! + vertices[3 * b + 1]!, vertices[3 * a + 2]! + vertices[3 * b + 2]!);
        middles.set(key, at);
      }
      return at;
    };
    const next: number[] = [];
    for (let t = 0; t < faces.length; t += 3) {
      const a = faces[t]!;
      const b = faces[t + 1]!;
      const c = faces[t + 2]!;
      const ab = middle(a, b);
      const bc = middle(b, c);
      const ca = middle(c, a);
      next.push(a, ab, ca, b, bc, ab, c, ca, bc, ab, bc, ca);
    }
    faces = next;
  }
  return { positions: Float64Array.from(vertices), indices: Uint32Array.from(faces) };
}

/**
 * The side of the unit cylinder of a level, with no end caps. The axis is the z axis. The first ring is at z 0 and the
 * second ring is at z 1, each with the radius 1. Each triangle is turned outward.
 */
export function unitCylinder(level: number): UnitShape {
  const sides = CYLINDER_SIDES[level]!;
  const positions = new Float64Array(6 * sides);
  const indices = new Uint32Array(6 * sides);
  for (let k = 0; k < sides; k++) {
    const angle = (2 * Math.PI * k) / sides;
    const x = k === 0 ? 1 : Math.cos(angle);
    const y = k === 0 ? 0 : Math.sin(angle);
    positions.set([x, y, 0], 3 * k);
    positions.set([x, y, 1], 3 * (sides + k));
    const after = (k + 1) % sides;
    indices.set([k, after, sides + k, after, sides + after, sides + k], 6 * k);
  }
  return { positions, indices };
}
