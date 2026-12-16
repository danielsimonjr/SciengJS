kind: Fixed

A source that is not text and not bytes now rejects with `E_INPUT`. Before, a `null` or absent source for `step`, `iges` or `brep` rejected with `E_INTERNAL`. The message names the kind that the engine got. An environment value that is not a whole number now rejects with a message that names the key and its range.
