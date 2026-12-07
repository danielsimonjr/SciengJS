kind: Changed

The README has a section "Package entry points". The section gives one entry for each module entry of `package.json`. Each entry holds the import line, the main exports and the reason to import the entry instead of the root. A test fails when `package.json` exports a module entry that the README does not name.
