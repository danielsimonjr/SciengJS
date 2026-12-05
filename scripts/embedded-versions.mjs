// Reads the version strings that a bundled build holds for the components that it embeds. The list of components
// is test/support/embedded-floors.json: each entry gives a name and a pattern whose first group is the version.
// The licence script and the test of the embedded versions use this one reader.

/** The different version strings that one pattern finds in a text, in the order of the first match. */
export function versionStrings(component, text) {
  return [...new Set([...text.matchAll(new RegExp(component.pattern, "g"))].map((m) => m[1]))];
}

/**
 * The version of each component in a text, as a map from the name. A component whose text holds no version string
 * or two different version strings stops the read with an error that names the component.
 */
export function embeddedVersions(components, text) {
  const versions = new Map();
  for (const component of components) {
    const found = versionStrings(component, text);
    if (found.length !== 1) {
      throw new Error(`the bundle holds ${found.length} version strings for ${component.name}, and the licence file needs exactly one`);
    }
    versions.set(component.name, found[0]);
  }
  return versions;
}
