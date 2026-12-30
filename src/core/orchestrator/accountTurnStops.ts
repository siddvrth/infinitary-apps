import type { InboxStore } from "../storage/inboxStore";
import type { TaskRuntime } from "./crewRuntime";

/**
 * One crewmate's turn stops where nothing is lost, as for an update: the
 * calls it runs finish and keep their results, and a lane row carries it on
 * once what stopped it is over (`turn-resumed`). Its end is a pause, never a
 * failure (`turnComplete`). This Mac cannot ask a session on another
 * computer for its safe stop: its abort ends a call still waiting on this
 * Mac, as Interrupt does (docs/helper.md, "Lost contact").
 */
export function stopTurnSafely(
  inbox: Pick<InboxStore, "enqueue">,
  task: TaskRuntime,
  stopped: "cost-limit" | "account",
): void {
  const session = task.session;
  if (!session || !task.turn.running || task.turn.closing || task.turn.pause) return;
  const row = inbox.enqueue(task.id, { facts: { kind: "turn-resumed", stopped } });
  task.turn.hold({ row, held: stopped });
  const asked = session.stopSafely ? session.stopSafely() : session.abort();
  void Promise.resolve(asked).catch((caught: unknown) => {
    console.warn(`[crew] a turn held by its ${stopped} could not be stopped:`, caught);
  });
}

/**
 * The running turns on an account that takes none (docs/quota.md, "An
 * account that takes no turn"): each stops at its next safe point, and its
 * lane, held by the same rule, carries it on when the account serves again.
 */
export class AccountTurnStops {
  constructor(
    private readonly host: {
      inbox: Pick<InboxStore, "enqueue">;
      runtimes(): Iterable<TaskRuntime>;
      /** The task's account takes no turn on its model (`crewAccountStop`); a refusal alone ends its own turn. */
      stopped(taskId: string): boolean;
    },
  ) {}

  check(): void {
    for (const task of [...this.host.runtimes()]) this.checkTurn(task);
  }

  checkTurn(task: TaskRuntime): void {
    if (task.turn.running && this.host.stopped(task.id))
      stopTurnSafely(this.host.inbox, task, "account");
  }
}
