# Roadmap

The status of each released input type is in the [README](../README.md#roadmap). See the [build plan](superpowers/plans/2026-11-01-scieng-engine-build.md) for the completed increments.

## Implemented

- Viewer reload for CAD, STEP, IGES and BREP. See the [viewer reload tool](../tools/viewer/README.md).
- Thin-wall correction for notches in turned CAD models with faces on three common orthogonal axes. See the [change log](../CHANGELOG.md#unreleased).
- Thin-wall correction for turned straight cylinders with upright box or cylinder cuts from the top. See the [design for manufacture report](superpowers/specs/2026-11-01-scieng-engine-design.md#cad).

- The wall check and the gap check cut the sections in a frame that comes from the flat faces of the part. The verdict and the section counts do not change when the part is turned or moved. A face exactly at the overhang angle passes at each exact angle. A solid thinner than the minimum wall fails the wall check at each size. See the [change log](../CHANGELOG.md#unreleased).

Limits that stay: the checks do not find a thin wall or a narrow gap between two sections. They also do not find a region shorter than 0.75 × the limit and narrower than a quarter of the limit. Two flat face groups of equal area that are not perpendicular can give two different frames for one part. A part with no flat face uses the model axes. Then a conical shell with a wall of 2 mm fails the wall check near its side: 4 false results in 52 verdicts of 13 curved parts. A slot of 0.3 mm in a rim of 0.4 mm passes the gap check by the corner rule.
