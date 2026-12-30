Whether a project's crew runs its commands in a working copy, in a local container, in a virtual machine, or on a Windows PC in a Linux of its own.

**Runs in** stands right under Runs on (`RunsOn.prompt.md`) in the Tasks group of a project's page in Settings → Projects.
Runs on names the computer; Runs in names the place on that computer.
The personal workspace has no such row.

The title "Runs in", the description "Where its crewmates run their commands.
In a container, a virtual machine or WSL, commands reach the network and the task’s own copy and folders, not the computer’s other files.
What you choose must be installed and running on each computer that runs its tasks, or they do not start.
A computer’s first Tart virtual machine downloads its system, often tens of gigabytes.
Antigravity models cannot work in any of these, nor Claude models in WSL or Hyper-V.
Tasks already started keep what they have.", and one native select, the same as Runs on.
It lists "Working copy", the default, then the group "Local container" with "Docker", "Podman" and "Apple container", then the group "Virtual machine" with "Tart (Linux)" and "Tart (macOS)", then the group "Linux on a Windows PC" with "WSL" and "Hyper-V".
The last group is left out only when the computer named in Runs on says it can have neither, as a Mac or a Linux computer does, and neither is chosen.
So it is also there with Automatic, for a computer that is out of reach, and until a computer answers, even for a person with no Windows PC.
A value this build does not know stays shown as a disabled option, never as a working copy.

When Runs on names one computer, each choice that cannot hold a task there carries why after a middle dot, the way Runs on marks a computer: "Docker · not installed", "Podman · not running", "Docker · not on Windows yet", "Tart (macOS) · needs a Mac with Apple silicon", "WSL · only on Windows", "WSL · no answer from Windows", "Hyper-V · needs Git for Windows", or "Hyper-V · not allowed for your account", where Windows does not let the person's account use it.
A ready one carries nothing, and a marked one can still be chosen, since it may be installed, started or allowed later.
With Automatic, or a computer that is out of reach, gone or older than the read, nothing is marked.
The marks are what the computer said when the page opened or Runs on changed, so one can be a moment old; each start checks again.
A start that finds none says which one, on which computer, and what to do; for WSL and Hyper-V that is mostly a command to run in PowerShell.

Collapsed, a project in one adds "commands in Docker" or "commands in Tart (Linux)" after its other words.
A working copy adds nothing.

Never sandbox, secure or isolated: the row says what commands reach, and promises no more.
