# Tests of the internal validator routes

The [route table](../../../test/model/routes.ts) covers the text reader, the text reader with a digest and the container reader.
These are the only entry points into the model in the current phase.
A scan checks the list of exports and imports. A new entry needs a test.
The [worker tests](../../../test/model/safety/routes.test.ts) check that the URL, script marker and media stay data.
Each worker denies network access and dynamic evaluation.
The caller receives the code and limit ID of each rejection.

The [limit tests](../../../test/model/safety/limits.test.ts) check the registry.
The container route also has checks for chunks and array bytes.
A warning limit gives an omission count.
The report limit has no producer in this phase.

The current validator has no public output format.
Each later route needs its own input pairs, hostile cases, output checks and tests of limit parity.
This test does not approve a snapshot or a pilot.
