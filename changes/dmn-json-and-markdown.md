kind: Added

The `dmn` input type has two data outputs. The output `json` gives the new `decision` schema of the structure output. The schema holds the requirements graph, and each decision table with its hit policy, its columns and its rules. The output `md` gives a Markdown document with one pipe table for each decision table and a list of the requirements. Each expression is text, and the engine never evaluates it. The two pairs take the option `decision`. The package ships the file `schemas/decision.schema.json`.
