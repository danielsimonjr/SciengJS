kind: Fixed

On Windows, a browser helper that the tree kill did not reach no longer outlives a render. A tree kill reaches only the processes that are in the tree when it runs. A helper that the browser starts during the kill is not in the tree. The removal of the job folder does not find a helper that holds no file of the profile. The reap of a render that started a browser now lists the processes that name the job folder, on each system. It kills them and lists again until none runs. On Windows, the sweep adds one PowerShell listing of some seconds to each render that started a browser.
