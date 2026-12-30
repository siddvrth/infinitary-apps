import { expect, it } from "vitest";
import type { AccountChange } from "../computers/computers";
import type { CoreServices } from "../coreServices";
import { accountHandlers } from "./accountHandlers";

// Outside issue #2408, and the captain's answer on the row's two buttons: Try
// again ends the refusal where the account lives, and starts no sign-in.
it("ends a refusal on the computer the row's Try again names", async () => {
  const asked: [string | null, AccountChange][] = [];
  const services = {
    computerPort: {
      at: (deviceId: string | null) => ({
        signIns: { set: async (change: AccountChange) => void asked.push([deviceId, change]) },
      }),
    },
  } as unknown as CoreServices;
  const tryAgain = accountHandlers(services)["inf:accounts:try-again"];
  await tryAgain("max");
  await tryAgain("max", "mini");
  const ended = { kind: "refusal", accountId: "max", refused: false };
  expect(asked).toEqual([
    [null, ended],
    ["mini", ended],
  ]);
});
