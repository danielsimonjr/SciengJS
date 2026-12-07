kind: None

A change of the tests only. The browser lifetime gate now renders TeX from the bundle folder of the build. Before, it took the bundles from the release of the engine version, and a release pull request failed because that release did not exist yet. A new test checks that each TeX gate gives its bundle folder to the engine.
