# Lean and YAML files

The render and check APIs take text. Use `lean` for a `.lean` file and `yaml` for `.yaml` and `.yml`.
Each type can go to all 23 output formats. Each reader also has a package entry point.

## Read the file

- `parseLean` in `./lean` reads a [Lean 4 module](https://lean-lang.org/doc/reference/latest/Source-Files-and-Modules/).
  Follow the [command grammar](https://github.com/leanprover/lean4/blob/v4.19.0/src/Lean/Parser/Command.lean) for imports and common named declarations.
  The outline lists imports and declarations in file order. A declaration has a kind, a qualified name and a line number that starts at 1.
  The reader tracks namespaces. It skips comments, literals, anonymous examples and proof bodies.
  It neither loads modules nor runs commands. A check of this subset cannot certify a proof or expand custom syntax.
  At most 10 000 entries and 512 characters per name are permitted.
- `parseYaml` in `./yaml` reads one data document of the [YAML 1.2.2 core schema](https://yaml.org/spec/1.2.2/#103-core-schema).
  Use string keys, block collections, flow collections on one line, plain and quoted scalars, or literal and folded blocks.
  The result holds maps, sequences, strings, finite numbers, booleans and null.
  Use at most 100 000 lines, 100 000 nodes and 256 levels. Duplicate keys and bad indentation give `E_INPUT`.
  Tags, anchors, aliases, merge keys, directives, multiple documents and integers outside the safe range are outside this subset.
  So are keys that can change a prototype, explicit block indentation indicators and quoted strings on multiple lines.

A syntax fault gives `E_INPUT`. An unsupported feature gives `E_UNSUPPORTED`. A size above a limit gives `E_LIMIT`.
The limits on source bytes, worker memory and time still apply. No reader makes a network request.

## Translate and save

The `json` output has `schema` and `source` equal to the input type, and `version` equal to 1.
Lean adds `imports` and `declarations`. YAML adds `value`. JSON preserves nulls and escaped characters in the YAML data.

| Input | Output | Result |
| --- | --- | --- |
| Lean | `lean` | Source after the common byte order mark check |
| YAML | `yaml` | Normalized data without comments or presentation details |
| Lean | `yaml` | A map with `sciengLean: 1`, `sourceText`, `imports` and `declarations` |
| YAML | `lean` | A Lean 4 definition of `sciengData` that passes a string literal to `Lean.Json.parse` |

Two inverse rules take precedence. The Lean writer reserves a YAML map with the key `sciengLean` for a module.
It reads the source again and checks the version, fields and outline before it returns that source.
Treat the result as untrusted code. Review the file before you open it in Lean.
The YAML writer recognizes the exact data definition that the Lean writer emits.
It reads the literal as data and checks the generated form. It never evaluates a Lean expression.

For either input, use `scng` for a binary `.scng` file or `model` for editable `.scng.json`.
Use the [model file codec](scng-files.md) and the document vocabulary.
The root `doc:document` has two `doc:code` children. The first holds the source with its language.
The second holds the structure JSON. Both representations must pass the same model checks. If the additional view exceeds the model budget,
store the [source alone](source-files.md) and give a warning. The JSON writer can build the view again.

## Show the structure

- SVG shows an outline with at most 200 rows. Each import and declaration has one row.
  YAML has a root row and one row per child. Indentation shows depth. A warning identifies shortened text.
  The raster stage makes PNG. The browser stage makes WebP, JPEG and PDF from the same SVG.
- HTML and Markdown include the source as inert text. [MDZ](mdz.md) stores this Markdown. MathML gives a presentation table of the outline.
- GLB, STL, 3MF, USDA, USDZ, U3D, PDF3D, PRC and DXF use a relief of the outline.
  Each row has one bar. Position shows order and depth. Width and height show the lengths of the label and value.
  Color indicates kind where the writer supports color. A warning identifies the loss of text and data.
  DXF takes a section at `z`. PDF3D takes `modelFormat`.

The row limit applies to drawings, tables and geometry. Data and model files can hold larger documents.
