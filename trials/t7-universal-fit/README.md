# R0 fit check

This folder holds the evidence of the R0 trial. Run `bun test test/fit` for the CI check of the 177 samples. The tests read the inputs again and check each output in memory. The two JSON files for the negative tests come from the trial outputs for clusters.dot and infrared-affn.jdx.

Use `bash trials/t7-universal-fit/run-all.sh` for the full report. The trial validator is for test data only.

The additional tests in `test/fit/options.test.ts` check requests with options of CSV, TSV, Touchstone, GraphML, GEXF, plot, Mermaid and SysML. They check both the structure schema and the return of the trial mapping. The original set of 177 samples stays the same.
