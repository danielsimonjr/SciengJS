// Test-only backend: keeps about 96 MB of arrays, then returns. A worker heap limit of 16 MB must end it.
// When the limit does not hold, it returns an SVG, so the test sees the fault at once and uses little memory.
export function render() {
  const kept = [];
  for (let i = 0; i < 12; i++) kept.push(new Array(1_000_000).fill(i));
  return { bytes: new TextEncoder().encode(`<svg xmlns="http://www.w3.org/2000/svg" data-kept="${kept.length}"/>`), warnings: [] };
}
