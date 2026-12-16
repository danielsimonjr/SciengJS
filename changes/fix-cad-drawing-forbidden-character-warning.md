kind: Fixed

A character that XML 1.0 forbids, in the title or the model name of a CAD drawing (`cad` to `pdf`), now gives a warning. The character was already shown as U+FFFD, but with no warning. A tab or a line end in the title is now text of the SVG and not a character reference.
