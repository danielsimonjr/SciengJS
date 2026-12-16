kind: Fixed

The drawing of a CAD document (`cad` to `pdf`) now gives a warning when the title or the model name holds a character that XML 1.0 forbids. The character was already shown as U+FFFD, but with no warning. A tab or a line end in the title is now text of the SVG and not a character reference.
