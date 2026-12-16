kind: Added

The output formats `webp` and `jpeg` exist for each input type that has `png`. The 32 new pairs take a screenshot of the browser stage, so each pair needs `SCIENG_BROWSER`. The new option `quality` is a whole number from 1 to 100, and its default is 90. The new call `renderAll` renders a list of requests and gives one result or one error for each request, in order. The configuration keys `maxBatchRequests` and `batchConcurrency` limit the batch.
