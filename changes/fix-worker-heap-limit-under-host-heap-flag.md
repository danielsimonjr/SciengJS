kind: Fixed

The heap limit `maxMemoryMb` now holds when the host process has the flag `--max-old-space-size` or `--max-heap-size`, on the command line or in `NODE_OPTIONS`. Before, V8 gave the limit of the flag to each render worker. A render that filled the heap then ended only at the time limit, with `E_TIMEOUT`. The engine now clears the flag while a worker starts and restores it when the worker is online. The heap limit of the host does not change.
