/**
 * The visible labels of an SVG: the text of each `text` element and of each `foreignObject` element, with the markup
 * removed, the entities decoded and the white space joined, as a sorted list of distinct texts. A drawing of the browser
 * stage changes its sizes and positions with the fonts of the host, but its labels stay the same, so a test compares
 * this list and not the bytes.
 */
export function svgLabels(svg: string): string[] {
  const labels = new Set<string>();
  for (const match of svg.matchAll(/<(text|foreignObject)\b[^>]*>([\s\S]*?)<\/\1>/g)) {
    // Each tag ends a text run, so the words of two elements never join.
    for (const run of match[2]!.split(/<[^>]*>/)) {
      const label = decodeEntities(run).replace(/\s+/g, " ").trim();
      if (label !== "") labels.add(label);
    }
  }
  return [...labels].sort();
}

function decodeEntities(text: string): string {
  return text
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, "&");
}
