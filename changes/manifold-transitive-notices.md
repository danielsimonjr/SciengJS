kind: Fixed

The test of `THIRD_PARTY_NOTICES.md` skips an optional dependency that the platform did not install. Before, it stopped on a native package of `sharp` for another platform, and the test failed since the bump of `manifold-3d` to 3.4.1. The notices now name each package that `manifold-3d` installs, with its version and its licence, and the native package of `sharp` for each platform.
