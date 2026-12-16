# Roadmap

The status of each released input type is in the [README](../README.md#roadmap). See the [build plan](superpowers/plans/2026-11-01-scieng-engine-build.md) for the completed increments.

## Planned features

The table ranks ten features by feasibility. Rank 1 is the most feasible: it needs the least new code and no new dependency. Each feature has a tracking issue with the problem statement, the plan and the gates. No feature has a release date.

| Rank | Feature | Formats | Feasibility | Issue |
|---|---|---|---|---|
| 1 | CAD drawing as SVG, and drawings for STEP, IGES and BREP | `cad` to `svg`; `step`, `iges`, `brep` to `svg` and `pdf` | High. The SVG writer is in the code. | [#195](https://github.com/danielsimonjr/sciengjs/issues/195) |
| 2 | Check mode: diagnostics for a source, with no render | a JSON list of diagnostics; SARIF 2.1.0 | High for the stages with an own parser. | [#196](https://github.com/danielsimonjr/sciengjs/issues/196) |
| 3 | CSV and TSV as an input of the plot stage | `csv`, `tsv` to `svg`, `png`, `pdf`, `html` | High. One new parser. | [#197](https://github.com/danielsimonjr/sciengjs/issues/197) |
| 4 | Structure output: the parsed source as JSON | `json` for `dot`, `mermaid`, `sysml`, `plot`, `cad` | Medium. Each stage needs a public shape for its model. | [#198](https://github.com/danielsimonjr/sciengjs/issues/198) |
| 5 | Mesh files as input | `stl`, `obj`, `glb`, `3mf` | Medium. Four new parsers of binary input. | [#199](https://github.com/danielsimonjr/sciengjs/issues/199) |
| 6 | WaveDrom timing diagrams | `wavedrom` to `svg`, `png`, `pdf` | Medium. An own renderer is necessary. | [#200](https://github.com/danielsimonjr/sciengjs/issues/200) |
| 7 | Markdown documents with diagrams | `markdown` to `html`, `pdf` | Medium to low. The feature joins each stage with the browser stage. | [#201](https://github.com/danielsimonjr/sciengjs/issues/201) |
| 8 | WebP and JPEG output, and a batch call | `webp`, `jpeg`; the call `renderAll` | Medium to low. The feature starts with a measure and can stop there. | [#202](https://github.com/danielsimonjr/sciengjs/issues/202) |
| 9 | BPMN 2.0 process diagrams | `bpmn` to `svg`, `png`, `pdf` | Low. XML from outside is a new attack surface. | [#203](https://github.com/danielsimonjr/sciengjs/issues/203) |
| 10 | Chemical structures | `smiles`, `mol` to `svg`, `png`, `pdf` | Low. The feature needs a new runtime dependency and its approval. | [#204](https://github.com/danielsimonjr/sciengjs/issues/204) |

The first work is ranks 1, 2 and 4. Ranks 2 and 4 use one type for a diagnostic, so that a model host and a developer learn one contract. Ranks 6, 9 and 10 each add an input type with no user request on record. Each of these issues starts with a record of the demand or a decision of the owner.

## Implemented

- Viewer reload for CAD, STEP, IGES and BREP. See the [viewer reload tool](../tools/viewer/README.md).
- Thin-wall correction for notches in turned CAD models with faces on three common orthogonal axes. See the [change log](../CHANGELOG.md).
- Thin-wall correction for turned straight cylinders with upright box or cylinder cuts from the top. See the [design for manufacture report](superpowers/specs/2026-11-01-scieng-engine-design.md#cad).

- The wall check and the gap check cut the sections in a frame that comes from the flat faces of the part. The verdict and the section counts do not change when the part is turned or moved. A face exactly at the overhang angle passes at each exact angle. A solid thinner than the minimum wall fails the wall check at each size. See the [change log](../CHANGELOG.md).

Limits that stay: the checks do not find a thin wall or a narrow gap between two sections. They also do not find a region shorter than 0.75 × the limit and narrower than a quarter of the limit. Two flat face groups of equal area that are not perpendicular can give two different frames for one part. A part with no flat face uses the model axes. Then a conical shell with a wall of 2 mm fails the wall check near its side. That gave 4 false results in 52 verdicts of 13 curved parts. A slot of 0.3 mm in a rim of 0.4 mm passes the gap check by the corner rule.
