kind: Fixed

The browser stage works with Microsoft Edge on a host that sets the Windows variable `__COMPAT_LAYER`. Before, Edge started itself again outside the process tree of the engine. The render then failed with E_STAGE_MISSING ("the browser exited with 0 before it published its DevTools port"). A browser tree and a job folder could stay after the render. The engine now passes no `__COMPAT_LAYER` variable to the browser, in any letter case.
