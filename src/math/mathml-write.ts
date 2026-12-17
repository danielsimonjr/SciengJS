import { liteAdaptor } from "@mathjax/src/js/adaptors/liteAdaptor.js";
import { STATE } from "@mathjax/src/js/core/MathItem.js";
import type { MmlNode, TextNode } from "@mathjax/src/js/core/MmlTree/MmlNode.js";
import { SerializedMmlVisitor } from "@mathjax/src/js/core/MmlTree/SerializedMmlVisitor.js";
import { RegisterHTMLHandler } from "@mathjax/src/js/handlers/html.js";
import { mathjax } from "@mathjax/src/js/mathjax.js";
import { RenderError } from "../errors.ts";
import { FORBIDDEN_CHAR_WARNING, xmlSafe } from "../svg/safe.ts";
import { MHCHEM_ALIASES } from "./font-ranges.ts";
import { MATHML_NAMESPACE, mathmlValueAllowed } from "./mathml.ts";
import { checkTexNesting, stripRequires, texReader, type MathOptions } from "./tex.ts";

/** The standard arrow of each private-use arrow of mhchem, as characters. */
const MHCHEM_ARROWS: ReadonlyMap<string, string> = new Map(MHCHEM_ALIASES.map(([pua, real]) => [String.fromCharCode(pua), String.fromCharCode(real)]));

/** One character of the private-use area of the Basic Multilingual Plane. */
const PRIVATE_USE = /[\uE000-\uF8FF]/g;

/**
 * The writer of the MathML output. It writes the internal tree of MathJax as presentation MathML. It keeps an attribute
 * only when the attribute table of the MathML input holds the name and accepts the value. So the output holds no
 * `href`, no `class`, no `id` and no `data-` attribute, and each output of the corpus passes the checker of the input.
 */
class MathmlWriter extends SerializedMmlVisitor {
  /** True when the forbidden-character rule changed a text or a value. */
  changed = false;

  /** Replaces each character that XML forbids with U+FFFD, and records the change. */
  safe(text: string): string {
    const safe = xmlSafe(text);
    if (safe !== text) this.changed = true;
    return safe;
  }

  /** The text of a token: each mhchem arrow as its standard arrow. Each other private-use character rejects. */
  override visitTextNode(node: TextNode, _space: string): string {
    const text = this.safe(node.getText()).replace(PRIVATE_USE, (ch) => {
      const arrow = MHCHEM_ARROWS.get(ch);
      if (arrow === undefined) {
        const code = ch.charCodeAt(0).toString(16).toUpperCase();
        throw new RenderError("E_UNSUPPORTED", `the MathML output cannot hold the private-use character U+${code}; the character has no meaning for another reader`);
      }
      return arrow;
    });
    return this.quoteHTML(text);
  }

  /** MathJax writes a TeX error as an `merror` element. The TeX reader rejects the error before the writer runs. */
  visitMerrorNode(_node: MmlNode, _space: string): string {
    throw new RenderError("E_INTERNAL", "the MathML tree holds an merror element");
  }

  /** No package of this build gives a node of XML. */
  override visitXMLNode(_node: MmlNode, _space: string): string {
    throw new RenderError("E_INTERNAL", "the MathML tree holds a node of XML");
  }

  /** No package of this build gives a node of HTML. */
  override visitHtmlNode(_node: MmlNode, _space: string): string {
    throw new RenderError("E_INTERNAL", "the MathML tree holds a node of HTML");
  }

  /** No package of this build gives an annotation. */
  override visitAnnotationNode(_node: MmlNode, _space: string): string {
    throw new RenderError("E_INTERNAL", "the MathML tree holds an annotation");
  }

  /** The attributes of one element. The root gets the namespace and `display="block"`, then its other attributes. */
  protected override getAttributes(node: MmlNode): string {
    const isRoot = node.isKind("math");
    const parts = isRoot ? [`xmlns="${MATHML_NAMESPACE}"`, 'display="block"'] : [];
    const attributes = this.getAttributeList(node);
    for (const name of Object.keys(attributes)) {
      const value = this.safe(String(attributes[name]));
      if (name === "display" || !mathmlValueAllowed(name, value)) continue;
      parts.push(`${name}="${this.quoteHTML(value)}"`);
    }
    return parts.length > 0 ? ` ${parts.join(" ")}` : "";
  }
}

/**
 * Converts LaTeX math to presentation MathML with the checks and the TeX parser of the SVG output. The root has the
 * MathML namespace and `display="block"`. The text is ASCII: each character outside ASCII is a numeric reference.
 * Rejects with the error that `mathToSvg` gives for the same fault: E_LIMIT, E_UNSUPPORTED or E_INPUT. A glyph that the
 * math font does not hold is not found, because only the SVG output shows it.
 */
export async function mathToMathml(source: string, options: MathOptions): Promise<{ mathml: string; warnings: string[] }> {
  checkTexNesting(source, options.maxChemChars);
  const tex = stripRequires(source);
  RegisterHTMLHandler(liteAdaptor());
  const reader = texReader();
  const doc = mathjax.document("", { InputJax: reader.input });
  const root = doc.convert(tex, { display: options.display, end: STATE.CONVERT }) as MmlNode;
  reader.rejectInputError();
  const writer = new MathmlWriter();
  const mathml = writer.visitTree(root);
  return { mathml, warnings: writer.changed ? [FORBIDDEN_CHAR_WARNING] : [] };
}
