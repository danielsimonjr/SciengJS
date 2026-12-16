import { escapeXml } from "../svg/safe.ts";

/** Adds the prefix to each fragment reference of a CSS value: `url(#name)`, with or without quotes. */
function scopeUrls(value: string, prefix: string): string {
  return value.replace(/url\(\s*(?:&quot;|&apos;|["'])?#/g, (match) => match + prefix);
}

/** The position of the `>` that ends the tag at `from`. A `>` in a quoted attribute value does not end the tag. */
function tagEnd(svg: string, from: number): number {
  let quote = "";
  for (let i = from; i < svg.length; i++) {
    const ch = svg[i] as string;
    if (quote !== "") {
      if (ch === quote) quote = "";
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === ">") {
      return i;
    }
  }
  return svg.length - 1;
}

/** Writes one tag again, with the prefix on its `id` and on each reference to an `id`. */
function scopeTag(tag: string, prefix: string): string {
  return tag.replace(/([^\s=<>/"']+)(\s*=\s*)("[^"]*"|'[^']*')/g, (_, name: string, equals: string, quoted: string) => {
    const quote = quoted[0] as string;
    let value = quoted.slice(1, -1);
    if (name === "id") {
      value = prefix + value;
    } else if ((name === "href" || name === "xlink:href") && value.startsWith("#")) {
      value = "#" + prefix + value.slice(1);
    } else if (name === "aria-labelledby" || name === "aria-describedby") {
      value = value.replace(/\S+/g, (id) => prefix + id);
    } else {
      value = scopeUrls(value, prefix);
    }
    return name + equals + quote + value + quote;
  });
}

/**
 * Makes a sanitised SVG document safe to stand in an HTML page beside other SVGs. The result starts at the root element:
 * the XML declaration and the DOCTYPE go. Each `id` gets the prefix, and so does each reference to an `id`: `href`,
 * `xlink:href`, `url(#…)`, `aria-labelledby` and `aria-describedby`. Two diagrams of one page thus share no `id`.
 *
 * An HTML parser reads the page, not an XML parser. So each comment goes, and each CDATA section becomes escaped text:
 * the HTML parser ends a comment and a CDATA section at other places than the XML parser does.
 */
export function inlineSvg(svg: string, prefix: string): string {
  let out = "";
  let started = false;
  let inStyle = false;
  let i = 0;
  const text = (chunk: string): void => {
    if (started) out += inStyle ? scopeUrls(chunk, prefix) : chunk;
  };
  /** The end of a construct that closes with `close`: the position after it. */
  const after = (close: string, from: number): number => {
    const end = svg.indexOf(close, from);
    return end === -1 ? svg.length : end + close.length;
  };
  while (i < svg.length) {
    const lt = svg.indexOf("<", i);
    if (lt === -1) {
      text(svg.slice(i));
      break;
    }
    text(svg.slice(i, lt));
    if (svg.startsWith("<!--", lt)) {
      i = after("-->", lt + 4);
    } else if (svg.startsWith("<![CDATA[", lt)) {
      const end = svg.indexOf("]]>", lt + 9);
      text(escapeXml(svg.slice(lt + 9, end === -1 ? svg.length : end)));
      i = after("]]>", lt + 9);
    } else if (svg.startsWith("<?", lt)) {
      i = after("?>", lt + 2);
    } else if (svg.startsWith("<!", lt)) {
      i = tagEnd(svg, lt) + 1;
    } else {
      const end = tagEnd(svg, lt);
      const tag = svg.slice(lt, end + 1);
      started = true;
      out += scopeTag(tag, prefix);
      if (/^<style[\s/>]/.test(tag)) inStyle = !tag.endsWith("/>");
      else if (tag.startsWith("</style")) inStyle = false;
      i = end + 1;
    }
  }
  return out.trimEnd();
}
