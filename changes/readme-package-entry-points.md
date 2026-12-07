kind: Changed

The README has a section "Package entry points" with one entry for each module entry of `package.json`: the import line, the main exports and the reason to import it instead of the root. A test fails when `package.json` exports a module entry that the README does not name.
