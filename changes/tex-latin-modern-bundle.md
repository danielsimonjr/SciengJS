kind: Added

The tex stage renders `\usepackage[T1]{fontenc}`, the TS1 encoding and `\usepackage{lmodern}`. The new bundle `lmodern` (7.6 MB, GUST Font License) holds the Latin Modern fonts, the font map `lm.map` and the encoding files. It loads only for a source that asks for one of these. The renderer reads the font map, and a T1 code draws the glyph that the encoding file names. An encoding other than OT1, T1 and TS1 still rejects with `E_UNSUPPORTED`.
