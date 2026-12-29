import { z } from "zod";

/** The container apps of a Mac and of Linux: what a side from before `windows-linux.md` knows. */
const containerAppSchema = z.enum(["docker", "podman", "container"]);
/** What gives a Windows PC a Linux for each task: a WSL distribution, or a virtual machine of Hyper-V. */
const windowsRuntimeSchema = z.enum(["wsl", "hyperv"]);

/**
 * Where a project's crewmates run their commands (docs/worker-environments.md):
 * `null` is a working copy on the computer, the default, and each name is the
 * local runtime that holds a container, or on a Windows PC a Linux, for each task.
 */
export const containerRuntimeSchema = z.enum([
  ...containerAppSchema.options,
  ...windowsRuntimeSchema.options,
]);
export type ContainerRuntime = z.infer<typeof containerRuntimeSchema>;
export type WindowsRuntime = z.infer<typeof windowsRuntimeSchema>;

export const runsInSchema = containerRuntimeSchema.nullable();
export type RunsIn = z.infer<typeof runsInSchema>;

export const CONTAINER_APPS = containerAppSchema.options;
export const WINDOWS_RUNTIMES = windowsRuntimeSchema.options;
export const CONTAINER_RUNTIMES = containerRuntimeSchema.options;

export const isWindowsRuntime = (runtime: ContainerRuntime): runtime is WindowsRuntime =>
  windowsRuntimeSchema.safeParse(runtime).success;

/** The runtimes' own names. */
// i18n-exempt: product names, the same in every language
export const RUNTIME_NAMES: Readonly<Record<ContainerRuntime, string>> = {
  docker: "Docker",
  podman: "Podman",
  container: "Apple container",
  wsl: "WSL",
  hyperv: "Hyper-V",
};

/**
 * A saved value as read back. One this build does not know throws: read as a
 * working copy, it would run on the computer what its project keeps off it.
 * A row keeps the value as saved and this is asked where a command would run,
 * so one such task stops itself alone and never the whole list.
 */
export function savedRunsIn(value: unknown): RunsIn {
  return runsInSchema.parse(value ?? null);
}

/** What a computer says of one runtime it could hold a task in. */
export const runtimeFactSchema = z.object({
  runtime: containerRuntimeSchema,
  /**
   * `stopped`: installed, and its engine or service does not answer; for WSL and Hyper-V, Windows did not answer.
   * `needs-access`: Windows lets only a member of its Hyper-V Administrators use it.
   * `needs-git`: Hyper-V is reached with the ssh of Git for Windows, which is not there.
   * `unsupported`: this system cannot have it.
   */
  state: z.enum(["ready", "stopped", "missing", "needs-access", "needs-git", "unsupported"]),
});
export type RuntimeFact = z.infer<typeof runtimeFactSchema>;

/** The same of a container app alone, as a side from before `windows-linux.md` reads it. */
export const containerAppFactSchema = z.object({
  runtime: containerAppSchema,
  state: z.enum(["ready", "stopped", "missing", "unsupported"]),
});
export type ContainerAppFact = z.infer<typeof containerAppFactSchema>;

/** The orders that ask a computer that runs work how its runtimes are now (`container-app-states.md`, `windows-linux.md`). */
export const CONTAINER_APPS_ORDER = "inf:computer:container-apps";
export const RUNTIMES_ORDER = "inf:computer:runtimes";
export const containerAppOrders = {
  [CONTAINER_APPS_ORDER]: {
    effect: "read",
    request: z.tuple([]),
    response: z.array(containerAppFactSchema),
  },
  [RUNTIMES_ORDER]: {
    effect: "read",
    request: z.tuple([]),
    response: z.array(runtimeFactSchema),
  },
} as const;

const TOOL_PREFIX = "container-runtime.";

/**
 * The required program that stands for a runtime ready to hold a task,
 * when a home compares computers (`PlacementFacts.tools`). A computer from
 * before that runtime finds no program of this name, so it answers that it has
 * none, which is right of it.
 */
export function runtimeTool(runtime: ContainerRuntime): string {
  return `${TOOL_PREFIX}${runtime}`;
}

export function runtimeOfTool(tool: string): ContainerRuntime | undefined {
  if (!tool.startsWith(TOOL_PREFIX)) return undefined;
  return containerRuntimeSchema.safeParse(tool.slice(TOOL_PREFIX.length)).data;
}

/** A required program as a person reads it. */
export function toolName(tool: string): string {
  const runtime = runtimeOfTool(tool);
  return runtime ? RUNTIME_NAMES[runtime] : tool;
}
