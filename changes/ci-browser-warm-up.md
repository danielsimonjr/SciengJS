kind: Fixed

The CI jobs that start a browser now start it one time before the first timed test. The command is `scripts/browser-soak.mjs --starts=1`. The first browser start of a fresh Windows runner can use most of the time budget of a test. The tex run of the tag v1.3.1 failed in this way: the browser start stopped for 48.1 s before the browser wrote its profile. The warm-up start pays this cost outside the tests. The job summary gives the times of the warm-up start. No time limit changes. The jobs are `bun test` and `browser gates` of `ci.yml`, and the special markup step of `tex.yml`.
