# A Linux for each task on a Windows PC

- A project's `runsIn` takes two more names, `wsl` and `hyperv`: each task's commands run in a Linux of its own on a Windows PC, a WSL distribution or a Hyper-V virtual machine, with the working copy inside.
- An older home refuses those names in `inf:repos:configure`, so a window lists them only once the home answers `inf:computers:runtimes`.
- `inf:computers:runtimes` answers as `inf:computers:container-apps` does, for those two as well, and with two more states: `needs-access`, where Windows does not let the account use Hyper-V, and `needs-git`, where the ssh of Git for Windows that reaches Hyper-V is missing.
- The home asks a computer with the new order `inf:computer:runtimes`, and one from before this change with `inf:computer:container-apps`, whose answer names only the container apps.
- `inf:session:open`, `inf:working-copy:prepare` and `inf:working-copy:move-in` may take the two names in `runsIn`; the home sends them only to a computer with this change, and says that an older one must be updated.
