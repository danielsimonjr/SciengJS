/** The encoding label of the XML declaration at the start of a text, or undefined when the text has no such label. */
export function declaredLabel(text: string): string | undefined {
  return /^\uFEFF?<\?xml[ \t\r\n][^?]*?[ \t\r\n]encoding[ \t\r\n]*=[ \t\r\n]*["']([^"']*)["']/.exec(text)?.[1];
}

/**
 * The text of UTF-8 bytes as a reader that obeys the XML declaration reads them: in the encoding that the label of the
 * declaration names, or in UTF-8 when there is no label. A label that `TextDecoder` does not know throws a RangeError.
 */
export function readAsLabelled(bytes: Uint8Array): string {
  const label = declaredLabel(new TextDecoder().decode(bytes)) ?? "utf-8";
  // The type of the label parameter lists the WHATWG labels. The test reads labels that the type does not list.
  return new TextDecoder(label as ConstructorParameters<typeof TextDecoder>[0]).decode(bytes);
}
