kind: Fixed

A math formula with a tag now gives a picture in `svg`, `png`, `webp`, `jpeg` and `pdf`. The tag can be a `\tag`, a `\tag*`, or a tag in an `align`, a `gather` or a `multline`. Before, such a formula rejected with `E_INTERNAL`. The stage draws the formula at the smallest width that MathJax states. The formula is at the center and each tag is at the right edge. A tag layout that the stage does not know rejects with `E_UNSUPPORTED` (#237).
