kind: Fixed

The tex stage renders `\usepackage{fontenc}` and `\usepackage[OT1]{fontenc}`. Before, TeX stopped with "File `fontenc.sty' not found", because only the bundle `lmodern` held the file. The core bundle now holds `fontenc.sty`. The pins of the bundles `core` and `lmodern` change, and the six other pins stay.
