kind: Fixed

The job `github-release` of the release workflow checks its list of release files before it calls `gh`. A fault of `node` while it reads the pin lists now stops the step. Before, the step could make a release with no files. The list must name one or more files, and each name must be a plain file name, once only. The step stops with a clear message when a checked file is missing, or when a download gives no file. On a run again, a warning names each file of the release that the pin lists do not name.
