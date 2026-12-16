kind: Fixed

The package now declares `@mathjax/mathjax-newcm-font` as a dependency, at the version that `@mathjax/src` pins. The math stage imports this package directly. Before, the import resolved only through the dependency of `@mathjax/src`, and an installer that gives a package only its own dependencies could refuse it.
