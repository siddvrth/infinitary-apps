# Worker environments

Infinitary drafts an open standard for the places an agent orchestrator's workers run: containers, virtual machines and cloud sandboxes.
The standard's own text is `worker-environments/README.md`, and it speaks to every orchestrator, not to this app.
This page owns how the app holds to it.
A project can keep its crew's commands in a local container, in a virtual machine on a Mac, or on a Windows PC in a Linux of WSL's or Hyper-V's (below, "In the app"); cloud sandboxes have no place in the app yet.

## What is where

- `worker-environments/schemas/`: one JSON schema for each part, which the drivers, the host and the kit all read through `lib/schema.ts`.
- `worker-environments/lib/`:
  the protocol's types and rules,
  both ends of the serve and exec faces,
  the outside half of carried services,
  and what an orchestrator does over the exec face alone:
  files inside (`files.ts`),
  git's address for a repository inside (`git.ts`) and a worker's journal (`journal.ts`).
- `worker-environments/helpers/`: the scripts an orchestrator copies inside, in shell and one in Perl, for the journal, for a carried service and for one connection to a port inside.
- `worker-environments/drivers/container/`: the driver for the `docker`, `podman` and Apple `container` command lines.
- `worker-environments/drivers/tart/`: Tart's virtual machines behind that same driver, which reaches a runtime only through the `Runtime` type in `container/runtimes.ts`.
- `worker-environments/drivers/windows/`: WSL and Hyper-V behind it too (below, "A Linux on Windows").
- `worker-environments/drivers/exec-face.sh`: what the exec faces of the container and Tart drivers share.
- `worker-environments/kit/`: the checks that run against any driver.
- `src/core/environments/driverHost.ts`: the one way the app's code reaches a driver.
- `src/core/environments/taskEnvironments.ts`: the containers and virtual machines of one computer's tasks.
- `src/core/environments/containerDriver.ts`: what each choice of Runs in starts: its program, driver, system and size.
- `src/core/workspace/insideCopy.ts`: a working copy that lives inside, and its mirror here.
- `src/core/environments/taskFiles.ts`: the task's folders that live inside.
- `src/core/pi/insideTools.ts`: a Pi session's file tools on files inside.
- `src/core/environments/insidePaths.ts`: a Windows PC's paths inside a task's Linux.
- `src/core/environments/enterScript.ts`: the file that stands in for `bash`.

Plain Node starts the driver and the kit from their TypeScript, so everything under `worker-environments/` imports with `.ts` endings and uses no package.
Nothing there imports the app.

## The driver host

A driver is a separate program that the person may not have from us, so the host holds the standard's six rules itself and trusts no answer:

- It adds the owner to every spec, and refuses to read, run in or destroy an environment of another owner.
- It asks a driver once for an id, however many callers ask at the same time, and refuses another spec under that id.
- It refuses what the driver's own capabilities say it cannot honor, before asking.
- It compares each new environment with its spec, field by field, and destroys one that is less than was asked.
- It destroys an environment again when its create was still on its way, and never starts that id after.
- It refuses a paid environment without a lease that outlives the driver.

Every rejection is an `EnvironmentError`, whose failure says whether it is the provider's, the request's or the task's.
A driver that ended is started again for the next call.
The host never repeats a request on its own, because a repeat is the caller's choice and create is safe to repeat.

## What the container driver remembers

A container that is gone cannot say that it was destroyed, so the driver keeps a small folder for each id:
a claim with the id's owner and spec digest, and marks that are written once and never change.
Destroy writes its mark before it looks for the container, and create looks for the mark after its container exists and before it starts it.
Whichever comes first, one of the two sees the other.

The container's first process keeps the lease, so it runs out with nothing alive outside.
A container whose lease ran out is not started again.

A runtime's client leaves its command running when the client ends, so the exec face marks each command's processes with a variable and ends every process that carries it.
A macOS guest shows no process another's variables, so there the face finds them by parent and by process group.
A process that left both there, as one that made itself a daemon does, outlives its command and ends only with the machine.

A runtime inside a virtual machine can mount an empty folder in place of one it was not given.
The driver puts a file with a random name in a shared workspace, looks for it inside, removes it, and refuses the workspace when it was not there.

## What the Tart driver remembers

Tart keeps no labels, so a machine's name is `workenv-<owner's digest>-<id's digest>`, and a list by owner reads the names.
The labels, size, system and network are in the driver's folder for the id, written before the machine is cloned.
A machine whose name has another owner's digest is never read, stopped or deleted.

- **Its process.**
  `tart run` holds a machine for as long as it runs, so the driver starts it apart from itself, and a driver's end leaves the machine running.
- **Pause** saves the machine's memory and ends that process.
  One caller at a time does it, under a lock that ends with the caller, because a second word to a machine being saved loses its memory.
  A machine's clock stands still while it is paused, so the driver sets it after each start and resume.
- **No network.**
  From Tart 2.42 the driver gives the guest a network whose other end nobody reads, which needs no administrator.
  Tart's own way, Softnet, does need one.
  An older Tart cannot do the driver's way, nor start a paused Linux guest again, so there the driver claims neither and refuses both by name.
- **Images.**
  A clone never deletes the person's other images to make room (`TART_NO_AUTO_PRUNE`).
- **Two macOS guests.** macOS runs at most two on one Mac, whichever program started them, so a third start fails as the provider's and may be tried again.
## A Linux on Windows

`drivers/windows/` gives the container driver two more runtimes, and `ContainerDriver` keeps every rule above for them.
Neither has an engine that runs an image, so the driver does that part itself:
it downloads the image from its registry (`registry.ts`), checks each part by its digest, and lays the layers over each other as the image specification says (`layers.ts`).

- **WSL** gives each environment a distribution of its own (`wsl.ts`).
  Every distribution shares one kernel and one network, so the image does not run as the distribution's own system.
  It is a folder in it, and `guest/start.pl` runs it with namespaces, a size and a range of users of its own.
  Its programs reach the network through `slirp4netns`, and nothing reaches them.
  The driver starts everything in a distribution by the id WSL keeps for it, never by its name:
  while WSL makes or removes one distribution, a look for another by its name, and a list of them, can fail.
  A list that failed is asked again, and whether an environment is still there is told by its own disk file.
- **Hyper-V** gives each a virtual machine of its own (`hyperv.ts`), with Debian's cloud image as its system, pinned by its digest, and the same `start.pl` inside it.
  The driver reaches a machine over the socket Hyper-V has between Windows and each machine, so one with no network has a way in and no other computer has.
  It does so with the `ssh.exe` of Git for Windows, never Windows' own:
  that one (9.5) can wait for good after a command's end, when input for the command arrives at that moment.
  Git's ssh hangs up its way there as it ends, which on Windows can end programs that have nothing to do with it, so a shell that ignores the hangup stands between.
  A machine that never got through its first start holds no work, and its files may be half written, so its next start gives it a new system disk.
  Its key is made for that machine alone and goes with it.
  Its network is Hyper-V's Default Switch, which a Windows Server does not have; there `WORKENV_HYPERV_SWITCH` names one, or `open` is refused by its field.
  A network that hands out no address holds a start up for 30 seconds, and the environment then starts without one.

`guest/exec.pl` runs each command, in both.
It is the outer Linux's root until the command itself runs, so it first closes itself (`PR_SET_DUMPABLE`): no program inside can look into it or take it over.
`guest/refuse.pl` keeps the environment's programs from Hyper-V's own sockets (`AF_VSOCK`), which no namespace covers and behind which WSL serves every drive of the PC.
It refuses io_uring too, through which a program could open one unseen.
A 32-bit Intel program that opens its sockets through the older `socketcall` opens none of any kind, since a filter cannot tell which kind it asks for.
Windows ends a program with no word to it, so what is inside notices that its stream is gone and ends the command itself.
A command has a session of its own inside, since WSL ends the rest of a session with its first process.
The lease of an environment starts when it is ready, and one that nobody finished getting ready ends by itself.

A program on Windows cannot run the driver's shell script, and ending a Node program leaves what it started.
So the exec face of these two is also called (`ExecFace`): it names the one program to start, `wsl.exe` or Git's `ssh.exe`, and whose failure its end was.
`wsl.exe` ends its own failures with -1, which no command in a Linux can, so such an end is always the provider's and the same command may be tried again.

## In the app

**Runs in**,
on a project's page in Settings → Projects (design skill `components/devices/RunsIn`) or set by the first mate on the captain's words (`app_change` `project-settings`),
is a working copy,
the default,
a local container on Docker,
Podman or Apple `container`,
a Linux or macOS virtual machine on Tart,
or on a Windows PC a Linux of WSL's or Hyper-V's.
What follows calls each of them a container, and says where another differs.
A repository's `.infinitary/settings.json` never sets it, and one that names it is refused (`docs/project-files.md`).
A task settles its own in the write that begins its start (`TaskStarts.claimForDispatch`),
and `runsInOf` in `src/core/tasks/taskRunsIn.ts` is the one reader,
so a later change of the setting moves no started task.
Each one not installed, not running, not allowed to the person's account or not for the project's chosen computer is marked in the list.
The window asks `inf:computers:container-apps`, the home answers for itself or asks that computer (`containerAppsOf`), and Automatic or a computer that cannot say marks nothing.
WSL and Hyper-V are listed except for a chosen computer that says it can have neither.
A mark refuses nothing: each start reads the app again.
The start of a quit ends a container app's program that is still answering, and what it started, and no question starts after it (`stopContainerAsks`).
On Linux, Podman tests its store in the person's home as it answers and,
ended by force there,
can leave a folder a plain delete cannot remove,
so the quit gives it up to ten seconds to finish and only then ends it (`Questions`).
The quit leaves `catatonit -P` running: any Podman command starts it, and the person's other Podman commands share it.
The personal workspace, a folder repair and a reader of unsafe data never have a container.

### What is inside and what stays out

Only the crew's commands run inside.
The conversation, the model, the file tools, the app's own commands and every key stay on the computer.
The files are the computer's own, in folders the container shares, unless the task's copy is inside (below, "The copy inside").

- **Every command enters one way.**
  `TaskEnvironments` writes `enter/<task>` in the app's own folder, which stands in for `bash`: `enter -c <command>` runs the command inside.
  Pi's bash tool, the Claude client's shell wrapper, a page start and the task's stops all run it.
  A session whose container cannot open does not open (`containedOpen`), so no command falls back to the computer.
- **Variables.**
  Only the names in `CROSSES` cross: the commit name, and git's own settings.
- **The Claude client's files.**
  Its wrapper records the working folder in a file in the task's temporary folder, which is shared, so `cd` carries to the next command.
  Its snapshot of the person's shell is in a folder that is not shared, so the wrapper goes on without it: aliases, functions and `PATH` inside are the image's own.
- **The app's commands** come through one tool, `app_command`, since no key or launcher is inside.
  A protected run with a secret starts inside too (`docs/secrets.md`, "In a task's environment").
  Those that start a program on the computer are refused by name there: a program script, a run in the line of heavy runs and a job kept after the task.
- **Git** reaches the code host over an exec stream.
  A relay listens on loopback inside,
  and `gitCarrier` on the computer adds the task's key and passes each connection to the app's git endpoint,
  so nothing inside reads a key and the computer opens no port.
  The relay needs `perl` or BusyBox's `nc` in the image; an image with neither is refused by name.
- **The browser** of the task reads loopback as the container's: a page started inside opens, and one on the computer's own loopback does not.
- **Antigravity** runs its commands itself, so such a project refuses its crewmates by name and routing leaves its models out.
  A project in WSL or Hyper-V does the same with Claude, since the tools that stand in for its own inside (`ClaudeInsideTools`) know no path of Windows.

### What it is made from

The image is Debian with Node, git and Python, or the `image` of the project's own `devcontainer.json`, whose `hostRequirements` give the size.
A virtual machine starts from Cirrus Labs' Ubuntu or macOS image, and the macOS one has Xcode.
A project names its own under `customizations.infinitary.tart`, as `linux` or `macos`, and only an image a registry serves is taken, never a machine on the person's Mac.
Its size is never less than its system needs.
Nothing else of that file is read, since a pull request can change it.
The network is open.

Its folders are the task's clone and the task's evidence, temporary, card body, hand-over and source card folders, each at its own path, and at its real path too where a link leads to it.
The task's own folder is never shared, and neither are its sessions.

The container's processors and memory are counted once in the computer's line of heavy runs, as it starts, so a full computer can make it wait.
The line marks that place as a container, so an open container never reads as a command its task still runs.
While it waits, its own computer takes the resource readings the line needs, whenever nothing else there asks for one.
No command inside waits in that line (`docs/heavy-runs.md`).

### The task's clone

A git worktree keeps its objects and settings in the project's folder, which a container would then need whole.
So the task gets a clone at the place its working copy would have (`src/core/workspace/taskClone.ts`),
with a note beside it,
`<folder>.clone.json`,
naming the task,
the project's folder and the branch.
`syncTaskClone` brings the clone's commits to the project's repository after each turn,
before each app command,
and before a merge,
a move or a cleanup reads them;
the app fetches,
and the container never writes to the project.

- Git refuses to bring commits to a branch the person has checked out in the project's folder; the commits then wait in the clone.
- A person can commit to the task's branch in the project's folder, which a worktree's checkout would have kept from them.
  That branch is then left as it stands, the clone's own commits go on a ref of the task's (`refs/infinitary/clone/<task>/`), and the task's timeline names the branch.
  The clone gets the project's tip as `refs/infinitary/project-branch`, and the answer to each of the app's commands tells the crewmate to merge it (`containedOpen`).
  A merge, a move and a sync from another computer refuse until the clone's branch holds those commits (`bringTaskBranch`).
  The app replaces the project's branch only where its tip is one the clone brought before, by a list kept beside its settings (`broughtTips`), or one the clone's branch holds.
- Of the project's remotes the clone has only their addresses, and what they fetch and push, and of its branches what they follow.
  A sign-in in any of them, a remote's name included, stays out.
- The project's own git hooks are not copied, and the person's Git configuration, with the hooks it sets, stays outside the container.
- The app reads a clone by git settings of its own (`src/core/workspace/cloneSettings.ts`).
  A command inside can write the clone's `.git/config`, and git starts the filters, text converters, external diffs, file watchers and SSH commands such a file names.
  So the settings the clone was made with stay in `.clone-settings/<task>` beside the working copies,
  which no container is given,
  and every git the app starts in the clone names that folder as its common one,
  the Claude client's own reads included.
  A setting a crewmate saves in its clone is read by its own git inside and never by the app's.
  A repository checked out inside the clone, such as a submodule, is asked by itself with plain settings, since the outer git would start one that reads the inner settings (`cloneCommands.ts`).
- Git writes an index, a ref and a ref's log through a link, and a command inside can leave one.
  So the app reads and writes nothing in a clone whose git folder has a link where git writes (`ownGitDir`, `refuseLinksWithin`),
  and its own indexes are in the kept settings' folder (`withScratchIndex`).
  It looks before each command, so a link made while a command runs is not caught.
- Dependencies are not installed ahead: what the computer installs can be wrong for the container's system, so the crewmate installs them inside.

### The copy inside

A task's working copy is in one of the standard's two places.
`shared` is the one above: the clone's folder appears inside, and it is what a task gets wherever its driver can share a folder.
`inside` shares no folder at all, for an environment that is not on this computer's disk.
`TaskEnvironments` takes it where the driver cannot share, which is every virtual machine, and WSL.
The stand-in `INFINITARY_WORKSPACE_INSIDE=1` of a development build puts a container's task there too.

A session on Claude or Pi works in either place; Antigravity runs on the computer alone.
A task that was inside and opens again where its driver shares a folder has its work brought out first.

- **The copy and its mirror.**
  The copy inside is at the same path as the clone here, so one path means one file to the crewmate, the app and git.
  The clone becomes a mirror in which no command runs, and everything the app reads of a task's work it reads there, as it does any clone's.
  `enterInside` lays the clone down inside with its commits, branches, saved work and uncommitted edits.
  `environment.json` says so with `entered` only once that has ended, and until then the clone is the copy that counts, so an entry cut short starts over.
- **Git carries the work both ways**, over the driver's exec stream (`gitAddress`).
  `syncTaskClone` first makes the mirror what the copy is (`bringOut`), then brings its commits to the project as it does any clone's.
  The app fetches and nothing inside pushes, so the inside names no ref the app did not ask for, and no hook or setting of the copy is read here.
- **A Pi session's file tools** read, write, list and search inside through the exec face.
  Only the folders of the skills the session was given are read on the computer, and none of them can be written.
- **A Claude session's client** stays on the computer with its conversation and its sign-in.
  It serves Claude its own Read, Edit, Write and Bash, and sends each call of one to a tool of the app's that works inside (`docs/claude-client.md`, "A working copy inside its environment").
- **The task's folders** are inside too, at the same paths, and `TaskFiles` keeps the two sides alike around each of the app's commands.
  Evidence, card bodies, the hand-over and the source cards come here whole.
  Of the temporary folder, and of files git ignores in the copy, only what a command names comes, since they can be large.
  What the command wrote goes inside after it.
  A crossing that fails is said in the command's answer, with why.
  Left out with no word are links and what lies behind them, files in a git folder, names with a line break, and the names past 2,000 in one command.
- **A close** runs the stops, brings the work and the folders out, and then destroys the container.
  Work that cannot be read keeps both the container and its record, and the next sweep tries again.
  So does a single file or folder that git inside has no right to read, and the close's failure names it.
  What git can read is saved as at any close, but the clone stays with the container, a move to another computer waits, and only a discard lets that file go.
- **A container that stopped** holds the only copy, so it is started again (`environment/start`), never replaced.
  One that is gone is made again from the mirror, which is as new as the last app command or turn.
  Only the driver's own word that there is no such environment counts as gone; a runtime that does not answer does not.

What does not come back with the work:

- A git repository made inside the copy, such as a submodule's checkout, comes as the commit it is at, not its files.
- Staging, hooks, settings and a half-finished merge or rebase stay in the copy, and are lost if it is made again.
- An edit a person makes in the mirror's folder is replaced at the next reading.

A conversation stays on the computer, so nothing of the app's speaks through the journal yet: the standard's kit and its bounded check do.

### Paths on a Windows PC

A folder of Windows has no such path in Linux, so WSL and Hyper-V share none and `shared` is refused by the field's name, `workspace.mode`.
The copy inside is at the path Git Bash gives the same folder: `C:\Users\me\x` is `/c/Users/me/x`.
So a crewmate reads one form whether its commands run in Git Bash or inside, and its session's instructions on a Windows computer say so (`WINDOWS_PATHS` in `crewCommandTool.ts`).

`insidePaths.ts` is the one place that turns one form into the other, for the file tools, the files that cross and the words of the app's commands.
It finds a task's folders in a text, in any form Windows writes them, and leaves every other path as its writer meant it.
Linux allows names that Windows refuses, such as `10:30.png` or `nul`.
Such a file crosses under the name WSL and Cygwin give it on a Windows drive, with each refused letter 0xF000 higher, and goes back as it was.

- Of two names that differ only in their letters' case, Windows keeps one file, so only the first crosses.
- Git on Windows checks out no such name, so work that holds one stays in the task's Linux as any file git cannot bring does, and its close says so.
- The file that stands in for `bash` runs in Git Bash.
  The command and its folder reach the program it starts as variables, since a command line of Windows has marks and a length limit of its own.

### Where it ends

A container is not a promise of safety from hostile code.
The app reads the clone with the computer's own git, but by the settings it kept,
so a program the clone's settings name is never started on the computer.
Files written inside are also the ones a person opens, builds or merges later.

### Its life

One task has one container, made as its conversation opens and found again after a restart from `environment.json` in the task's folder.
One that stopped, as with its computer, is replaced, unless the copy is inside it: the clone and the folders stay, and only what a command installed is lost.
A close runs the stops registered inside there,
then destroys that container and no other;
a runtime that does not answer keeps the record,
and `sweep` destroys what a closed task left once it answers.
The owner in each container's labels is a hash of the profile's folder, so two profiles on one computer never touch each other's.

A computer whose runtime is missing or stopped refuses the start in words that say what to do, before anything is made.
Where WSL or Hyper-V is not installed, or the account is not one of the Hyper-V Administrators, those words hold the exact PowerShell command, since each needs an administrator.
Only the person runs it: the first mate declares it as a step for their terminal (`docs/required-actions.md`, "A step that runs in your terminal"), and no crewmate raises that prompt.
Automatic asks each computer for the runtime as a required program (`runtimeTool`), and an older Infinitary answers that it has none.
Docker and Podman are refused on Windows, since its folders have no such path inside, and WSL and Hyper-V everywhere else.
Only a Mac with Apple silicon has a virtual machine of Tart's.
A computer whose Infinitary does not list the change of its choice is not sent a task for one (`runsInChange`).
A task that moves to another computer runs the stops registered inside, destroys its container and opens a new one there.
When the home itself moves onto a computer that already ran its tasks,
those tasks open new containers,
and the first mate's next start destroys the ones that computer's service had opened (`endJoinedContainers`).
A computer its home removed, and a first mate that steps down for one that took over, destroy every container they made (`endEveryContainer`),
since no task closes them there any more.
A runtime that does not answer leaves the removal unfinished, and its next try asks again;
so does a WSL or Hyper-V that Windows no longer lets the app use while the driver's record still names an environment there;
a step-down goes on without it, and logs that they stay.
A command the app starts for a task, such as a page's saved start, fails while the task's container is not open, and never runs on the computer instead.

## The kit on every change

`worker-environments.yml` runs the kit on Docker and Podman for each change to the standard, the host, a driver or the app's use of them (`docs/testing/own-files-checks.md`).
It runs it on WSL and Hyper-V too, on GitHub's hosted Windows Server, whose Hyper-V gets a switch of its own first.
Beside them `src/core/environments/windowsLinux.integration.test.ts` takes a task through each by the app's own code, from its opening to its close.
GitHub's Macs cannot start a virtual machine, so a change to the container driver or the kit also runs it on Apple `container`, on a Mac whose `container` service is running:

```sh
node worker-environments/kit/run.ts -- node "$PWD/worker-environments/drivers/container/main.ts" --runtime container
```

Nor can GitHub's Macs start Tart's machines, so a change to the Tart driver or the kit runs it by hand on a Mac with Apple silicon, once with each system:

```sh
node worker-environments/kit/run.ts --vm-image ghcr.io/cirruslabs/ubuntu:24.04 -- node "$PWD/worker-environments/drivers/tart/main.ts"
node worker-environments/kit/run.ts --vm-image ghcr.io/cirruslabs/macos-tahoe-xcode:latest --os macos --beside-vm-image ghcr.io/cirruslabs/ubuntu:24.04 --open-network -- node "$PWD/worker-environments/drivers/tart/main.ts"
```

The second keeps to one macOS guest at a time, since macOS allows two and other work can hold one.
`tests/worker-environments/tart.integration.test.ts` runs the real driver over a stand-in `tart` on every change.

The kit makes its environments under an owner of its own, and destroys them when it ends.

### The container journey

The same workflow runs `tests/containers/task-container.spec.ts` on Docker and on Podman:
the real app opens a crewmate's container, its command, commit, push, page and stop run inside, and closing its task removes that container and no other.
`tests/containers/placed-container.spec.ts` does the same with the app as another computer that runs work:
Claude's client works in a container there, the task's commit comes home as it closes, and a runtime that does not answer there refuses the task by that computer's name.
`tests/containers/secret-run.spec.ts` asks Secrets for a run that starts inside:
the program there receives a stand-in value, and nothing the crewmate or the saved data reads holds it.
`tests/containers/moved-container.spec.ts` moves a task's work from one such app to another and back,
then closes it:
each stop runs in the container it was registered in,
and no container stays behind.
`tests/containers/inside-container.spec.ts` has the copy inside a container that shares no folder:
an edit the crewmate's file tools make there comes back as a commit on the task's base, and its evidence as the task closes.
`tests/containers/claude-inside-container.spec.ts` does the same with a Claude crewmate:
the client's own Read, Edit and Bash calls work in there, and the copy on the computer holds none of it until the app fetches the commit.
The client is the Claude Agent SDK's, whose version `package.json` pins, so an update of it runs these journeys (`docs/testing/own-files-checks.md`).
The journey suite's machines have no container runtime, so it has a configuration of its own, and `INFINITARY_CONTAINER_RUNTIME` names the runtime.
A change to the container driver also runs it on Apple `container`, after `pnpm build`:

```sh
INFINITARY_CONTAINER_RUNTIME=container pnpm exec playwright test -c playwright.containers.config.ts
```

A change to the Tart driver, or to the app's use of it, runs the two journeys whose copy is inside the same way with `tart-linux`, on a Mac with Apple silicon that has Tart:

```sh
INFINITARY_CONTAINER_RUNTIME=tart-linux pnpm exec playwright test -c playwright.containers.config.ts inside-container
```

### Every order

The rules that must hold in every order of events are bounded checks:
`tests/worker-environments/` drives the real container driver over a runtime kept in memory,
and `src/core/environments/driverHost.bounded.test.ts` the real host over a careless driver.
`tests/helpers/everyOrder.ts` lets one waiting step through at a time and tries every choice.
The driver's checks let the actors run between choices only until their promise jobs are done (`settle: "microtasks"`), since the memory runtime answers through promises alone.

Rules over values with no useful limit are property tests with a fixed seed:

- an image's layers give the folder the specification describes (`windowsImage.bounded.test.ts`);
- a command's words and variables arrive as they were given, whichever program carries them (`launchWords.integration.test.ts`; on Windows `windowsLinux.integration.test.ts`);
- a path inside names one file on Windows and that file names it back,
  and a file tool reaches the file Linux would find by the words it was given (`src/core/environments/insidePaths.bounded.test.ts`).

Two rules of the exec stream are bounded checks on real shells in the same folder:
bytes written inside read back the same (`files.bounded.test.ts`),
and a journal replays in order with no gap and no duplicate, wherever the stream drops (`journal.bounded.test.ts`).
