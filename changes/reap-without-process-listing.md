kind: Fixed

The reap of a render job no longer starts a process listing for a browser that the parent started. The parent holds the process of each browser. While the parent has not read the exit of that process, the system cannot give its id to another process. The reap therefore kills that browser by its id with no check through PowerShell. A loaded Windows host needs 3 s to 15 s for one such check, and the check blocks the event loop of the parent. Only an id that no child of the parent has goes to the listing.

The E_TIMEOUT of the wait for the DevTools port file now gives more facts. It gives the launch delay, the wait time and whether the port file existed. It also gives the last read error, the browser state and the entries of the profile folder.
