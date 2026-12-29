import {
  CONTAINER_APPS_ORDER,
  CONTAINER_RUNTIMES,
  type ContainerAppFact,
  type ContainerRuntime,
  containerAppFactSchema,
  containerAppOrders,
  RUNTIMES_ORDER,
  type RuntimeFact,
} from "@shared/runsIn";
import { contractChange, listsChange } from "../connection/contractChanges";
import { FACT_MS } from "../environments/runtimeFacts";
import { WINDOWS_LINUX } from "./placedSpecs";
import type { WorkDevices } from "./workDevices";

/** A computer that says how its container apps are when asked (`container-app-states.md`). */
export const CONTAINER_APP_STATES = contractChange("container-app-states");

/** Longer than a computer gives its slowest app (`FACT_MS`), so one that hangs is still said to be stopped. */
const ANSWER_MS = FACT_MS + 5_000;

/** How each runtime of this computer is now. */
export function runtimesHere(
  fact: (runtime: ContainerRuntime) => Promise<RuntimeFact>,
  guests: boolean,
): Promise<RuntimeFact[]> {
  const asked = CONTAINER_RUNTIMES.filter((runtime) => guests || !isGuest(runtime));
  return Promise.all(asked.map((runtime) => fact(runtime)));
}

/** Those a side from before `windows-linux.md` knows. */
export function containerAppsIn(facts: readonly RuntimeFact[]): ContainerAppFact[];
export function containerAppsIn(facts: readonly RuntimeFact[] | null): ContainerAppFact[] | null;
export function containerAppsIn(facts: readonly RuntimeFact[] | null): ContainerAppFact[] | null {
  return (
    facts?.flatMap((fact) => {
      const known = containerAppFactSchema.safeParse(fact);
      return known.success ? [known.data] : [];
    }) ?? null
  );
}

/**
 * How the runtimes of one computer are now, for a project's Runs in: a null id
 * is the home. The answer is null where that computer cannot say: out of
 * reach, from before the change, or late. Settings then marks nothing, since
 * the start asks again and refuses by itself.
 */
export async function runtimesOf(
  deviceId: string | null,
  options: {
    /** Whether the asker knows the virtual machine apps. */
    guests: boolean;
    fact: (runtime: ContainerRuntime) => Promise<RuntimeFact>;
    work: Pick<WorkDevices, "ask" | "inReach" | "version">;
    timeoutMs?: number;
  },
): Promise<RuntimeFact[] | null> {
  const { fact, work, timeoutMs = ANSWER_MS } = options;
  if (deviceId === null) return runtimesHere(fact);
  if (!work.inReach(deviceId)) return null;
  const changes = work.version(deviceId)?.changes;
  const order = listsChange(changes, WINDOWS_LINUX)
    ? RUNTIMES_ORDER
    : listsChange(changes, CONTAINER_APP_STATES)
      ? CONTAINER_APPS_ORDER
      : undefined;
  if (!order) return null;
  let limit: NodeJS.Timeout | undefined;
  const answer = await Promise.race([
    work.ask(deviceId, order, []).catch(() => null),
    new Promise<null>((done) => {
      limit = setTimeout(() => done(null), timeoutMs);
    }),
  ]);
  clearTimeout(limit);
  return containerAppOrders[RUNTIMES_ORDER].response.nullable().catch(null).parse(answer);
}
