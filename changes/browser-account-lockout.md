kind: Fixed

A render that uses the browser on Windows no longer causes a failed logon. Before, each render started Chrome or Edge with a new profile. The browser then tested if the Windows password is blank, and each test was one failed logon. With a lockout limit of ten, ten renders in ten minutes locked the Windows account of the user. The engine now writes one preference into its temporary profile, so the browser makes no test. Users who render with a browser on Windows should update.
