import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { type ContainerRuntime, isWindowsRuntime } from "@shared/runsIn";
import { ContainerDriver } from "../../../worker-environments/drivers/container/driver.ts";
import { FileLedger, ledgerFolder } from "../../../worker-environments/drivers/container/ledger.ts";
import {
  type EngineName,
  type Questions,
  RUNTIMES,
  type Runtime,
} from "../../../worker-environments/drivers/container/runtimes.ts";
import { WindowsExec } from "../../../worker-environments/drivers/windows/exec.ts";
import { KeptFolders } from "../../../worker-environments/drivers/windows/kept.ts";
import {
  WINDOWS_RUNTIMES,
  type WindowsRuntimeName,
} from "../../../worker-environments/drivers/windows/runtimes.ts";
import { hostEnv } from "../hostEnv";
import { type Connection, DriverHost, type DriverHostOptions } from "./driverHost";
import { enterScript, windowsEnterScript } from "./enterScript";

type Program = {
  /** The command on the search path, and the name of its driver's folder of records. */
  command: string;
  /** The folder of the exec face's script, under `worker-environments/drivers`. */
  driver: string;
  /** The guest's system, for a virtual machine. */
  os?: Platform["os"];
  /** What one gets that asks for no size, and the least it starts with. */
  size: { usual: Size; least?: Size };
  runtime: (records: string, questions?: Questions) => Runtime;
};

const inContainers = (command: keyof typeof RUNTIMES): Program => ({
  command,
  driver: "container",
  size: { usual: { cpus: DEFAULT_CPUS, memoryMiB: DEFAULT_MEMORY_MIB } },
  runtime: (_records, questions) => RUNTIMES[command](() => hostEnv(), questions),
});

const inGuests = (os: "linux" | "macos"): Program => ({
  command: "tart",
  driver: "tart",
  os,
  size: SIZES[os],
  runtime: (records, questions) => new Tart(records, OWNER, () => hostEnv(), questions),
});

/** The program and the driver behind each choice of Runs in. Both kinds of guest share Tart's. */
export const PROGRAMS: Readonly<Record<ContainerRuntime, Program>> = {
  docker: inContainers("docker"),
  podman: inContainers("podman"),
  container: inContainers("container"),
  "tart-linux": inGuests("linux"),
  "tart-macos": inGuests("macos"),
};

export type ContainerHostOptions = {
  runtime: ContainerRuntime;
  /** Where the driver keeps its record of each id, shared by its two faces. */
  stateDir: string;
  /** The `drivers` folder of the standard, outside the app's archive so that a shell can read it. */
  driversDir: string;
  owner: string;
  log?: (line: string) => void;
  /** Holds the runtime's questions, which end together (`RUNTIMES`). */
  questions?: Questions;
};

/** A driver's serve face without its process: the same methods, called here. */
export function inProcess(driver: ContainerDriver): Connection {
  const handlers = driver.handlers();
  return {
    lost: false,
    request: (method, params) => {
      const handler = handlers[method] as (given: typeof params) => Promise<never>;
      return handler(params);
    },
    close: async () => undefined,
  };
}

/** The runtime itself, for a question of how it is that makes and keeps nothing. What Windows is asked ends by itself. */
export const runtimeOf = (runtime: ContainerRuntime, questions?: Questions): Runtime =>
  isWindowsRuntime(runtime)
    ? WINDOWS_RUNTIMES[runtime]("", () => hostEnv())
    : RUNTIMES[runtime as EngineName](() => hostEnv(), questions);

/** The exec face's script for a container engine. */
const engineExecScript = (driversDir: string) => join(driversDir, "container", "exec.sh");

type Recorded = Pick<ContainerHostOptions, "runtime" | "stateDir">;
type Kept = Recorded & Pick<ContainerHostOptions, "driversDir">;

const recordIn = ({ runtime, stateDir }: Recorded) =>
  ledgerFolder(runtime, { WORKENV_DRIVER_STATE: stateDir });

function windowsRuntime(kept: Kept & { runtime: WindowsRuntimeName }) {
  const guest = pathToFileURL(join(kept.driversDir, "windows", "guest/"));
  return WINDOWS_RUNTIMES[kept.runtime](recordIn(kept), () => hostEnv(), guest);
}

/** Whether a runtime of Windows still holds an environment, by the driver's own record. */
export const holdsAny = (kept: Recorded): Promise<boolean> =>
  new KeptFolders(recordIn(kept)).holdsAny();

const isWindows = (kept: Kept): kept is Kept & { runtime: WindowsRuntimeName } =>
  isWindowsRuntime(kept.runtime);

/** The text of the file that runs a command in one environment, in place of `bash` (`enterScript.ts`). */
export async function enterText(
  kept: Kept,
  id: string,
  parameters: readonly string[],
): Promise<string> {
  const ledger = recordIn(kept);
  if (isWindows(kept)) {
    const face = new WindowsExec(windowsRuntime(kept), new FileLedger(ledger));
    return windowsEnterScript(await face.open(id), parameters);
  }
  const execScript = engineExecScript(kept.driversDir);
  return enterScript({ execScript, runtime: kept.runtime, ledger, id, parameters });
}

/**
 * The container driver behind the same host as any other. Its serve face runs
 * in this process, since the packaged app can start no Node program. Its exec
 * face is the shell script the driver itself uses, or for a runtime of Windows,
 * which has no such shell, the face that is called.
 */
export function containerHost(options: ContainerHostOptions): DriverHost {
  const folder = recordIn(options);
  const ledger = new FileLedger(folder);
  let made: Runtime;
  let face: DriverHostOptions["driver"];
  if (isWindows(options)) {
    const windows = windowsRuntime(options);
    made = windows;
    face = new WindowsExec(windows, ledger);
  } else {
    const { runtime, driversDir } = options;
    made = runtimeOf(runtime, options.questions);
    face = { command: "/bin/sh", args: [engineExecScript(driversDir), runtime, folder] };
  }
  const driver = new ContainerDriver(made, ledger);
  return new DriverHost({
    driver: face,
    owner: options.owner,
    ...(options.log ? { log: options.log } : {}),
    connect: () => inProcess(driver),
  });
}
