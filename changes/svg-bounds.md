kind: Fixed

The SVG output has limits on the number and depth of elements. It drops document type declarations and checks the size of each PNG and JPEG image. It rejects a reference from a `use` element to a tree with a `use` element.
