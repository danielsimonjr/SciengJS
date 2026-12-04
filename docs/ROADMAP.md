# Roadmap

The status of each released input type is in the [README](../README.md#roadmap). See the [build plan](superpowers/plans/2026-11-01-scieng-engine-build.md) for the completed increments.

## Implemented

- Viewer reload for CAD, STEP, IGES and BREP. See the [viewer reload tool](../tools/viewer/README.md).
- Thin-wall correction for notches in turned CAD models with faces on three common orthogonal axes. See the [change log](../CHANGELOG.md#unreleased).
- Thin-wall correction for turned straight cylinders with upright box or cylinder cuts from the top. See the [design for manufacture report](superpowers/specs/2026-11-01-scieng-engine-design.md#cad).

Curved models with other cuts still use the section check. A section at a slant can show a false thin region.
