import type { ContainerRuntime, RuntimeFact } from "@shared/runsIn";
import { describe, expect, it } from "vitest";
import { CONTAINER_APP_STATES, containerAppsIn, runtimesOf } from "./containerApps";
import { WINDOWS_LINUX } from "./placedSpecs";

/**
 * Settings asks the project's chosen computer how its container apps are, and
 * shows no state for one that cannot say (the captain's answer to INF-19653's
 * review question, INF-18976). A PC's WSL and Hyper-V are asked for with an
 * order of their own, so a computer from before them still answers for its
 * container apps (INF-18979).
 */
const HOME_STATES: Record<ContainerRuntime, RuntimeFact["state"]> = {
  docker: "ready",
  podman: "missing",
  container: "stopped",
  wsl: "unsupported",
  hyperv: "unsupported",
};
const PC: RuntimeFact[] = [
  { runtime: "docker", state: "unsupported" },
  { runtime: "podman", state: "unsupported" },
  { runtime: "container", state: "unsupported" },
  { runtime: "wsl", state: "ready" },
  { runtime: "hyperv", state: "needs-access" },
];
const THERE: RuntimeFact[] = [
  { runtime: "docker", state: "missing" },
  { runtime: "podman", state: "ready" },
  { runtime: "container", state: "missing" },
];

function asked(
  deviceId: string | null,
  there: {
    guests?: boolean;
    inReach?: boolean;
    changes?: string[];
    answer?: () => Promise<unknown>;
  } = {},
) {
  const asks: unknown[][] = [];
  const answer = runtimesOf(deviceId, {
    fact: async (runtime) => ({ runtime, state: HOME_STATES[runtime] }),
    work: {
      inReach: () => there.inReach ?? true,
      version: () => ({ changes: there.changes ?? [CONTAINER_APP_STATES] }),
      ask: (...args: unknown[]) => {
        asks.push(args);
        return (there.answer ?? (async () => THERE))();
      },
    } as never,
    timeoutMs: 20,
  });
  return { answer, asks };
}

describe("a computer's container apps", () => {
  it("are the home's own for null, with no other computer asked", async () => {
    const { answer, asks } = asked(null);
    expect(await answer).toEqual([
      { runtime: "docker", state: "ready" },
      { runtime: "podman", state: "missing" },
      { runtime: "container", state: "stopped" },
      { runtime: "wsl", state: "unsupported" },
      { runtime: "hyperv", state: "unsupported" },
    ]);
    expect(asks).toEqual([]);
  });

  it("are what the named computer says, never the home's", async () => {
    const { answer, asks } = asked("mini");
    expect(await answer).toEqual(THERE);
    expect(asks).toEqual([["mini", "inf:computer:container-apps", []]]);
  });

  it("are asked with Windows' own of a computer that knows them", async () => {
    const changes = [CONTAINER_APP_STATES, WINDOWS_LINUX];
    const { answer, asks } = asked("pc", { changes, answer: async () => PC });
    expect(await answer).toEqual(PC);
    expect(asks).toEqual([["pc", "inf:computer:runtimes", []]]);
    // A side from before them hears of the rest alone.
    expect(containerAppsIn(PC)).toEqual(PC.slice(0, 3));
  });

  it("are not asked of a computer out of reach or from before the read", async () => {
    for (const there of [{ inReach: false }, { changes: [] }]) {
      const { answer, asks } = asked("mini", there);
      expect(await answer).toBeNull();
      expect(asks).toEqual([]);
    }
  });

  it("are unknown where the answer is late, refused or in a form this build does not know", async () => {
    for (const answer of [
      () => new Promise(() => {}),
      () => Promise.reject(new Error("the connection closed")),
      async () => [{ runtime: "docker", state: "asleep" }],
    ])
      expect(await asked("mini", { answer }).answer).toBeNull();
  });
});
