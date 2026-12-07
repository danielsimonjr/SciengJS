kind: None

A change of the tests, the CI gate and the `pins:sync` config only. The package does not change. The command `bun run pins:sync` now also writes the Mermaid version of the README. Three tests and one mutant no longer name a pinned version by hand, and a new test fails when a file that the command does not write names one. The browser gates now render a real pinned Mermaid page and check that the client refuses no request.
