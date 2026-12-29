import { AUTOMATIC_COMPUTER } from "@shared/placement";
import type { RepoView } from "@shared/repos";
import type { DeviceSignIns } from "@shared/signIns";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { markedComputer, RunsInControl } from "./RunsIn";

/**
 * Runs in marks each container app not installed or not running on the
 * project's chosen computer, and none for Automatic or a computer out of
 * reach (the captain's answer to INF-19653's review question, INF-18976). WSL
 * and Hyper-V are for "a project on a Windows PC" (INF-18979), so a computer
 * that says it is none does not show them.
 */
const project = (runsOn: string | null) =>
  ({ id: "r", name: "website", kind: "project", runsIn: null, runsOn }) as unknown as RepoView;
const mini: DeviceSignIns = {
  deviceId: "mini",
  name: "Mac mini",
  onThisMac: false,
  reach: "in-reach",
  signIns: null,
};

describe("Runs in's options", () => {
  const labels = (apps: Parameters<typeof RunsInControl>[0]["apps"]) =>
    [
      ...renderToStaticMarkup(
        <RunsInControl repo={project(null)} apps={apps} onChoose={() => {}} />,
      ).matchAll(/<option[^>]*>([^<]*)</g),
    ].map((match) => match[1]);

  it("mark an app that cannot hold a task there, and leave a ready one alone", () => {
    expect(
      labels([
        { runtime: "docker", state: "stopped" },
        { runtime: "podman", state: "missing" },
        { runtime: "container", state: "ready" },
        { runtime: "wsl", state: "unsupported" },
        { runtime: "hyperv", state: "unsupported" },
      ]),
    ).toEqual([
      "Working copy",
      "Docker · not running",
      "Podman · not installed",
      "Apple container",
      "Tart (Linux)",
      "Tart (macOS) · needs a Mac with Apple silicon",
    ]);
  });

  it("offer WSL and Hyper-V on a Windows PC, and say which Windows keeps from the person's account", () => {
    const shown = labels([
      { runtime: "docker", state: "unsupported" },
      { runtime: "podman", state: "unsupported" },
      { runtime: "container", state: "unsupported" },
      { runtime: "wsl", state: "ready" },
      { runtime: "hyperv", state: "needs-access" },
    ]);
    expect(shown).toContain("WSL");
    expect(shown).toContain("Hyper-V · not allowed for your account");
  });

  it("carry no mark while the computer has not said", () => {
    expect(labels(null)).toEqual([
      "Working copy",
      "Docker",
      "Podman",
      "Apple container",
      "WSL",
      "Hyper-V",
    ]);
  });
});

describe("the computer Runs in marks", () => {
  it("is the first mate's or the one named, and none for Automatic, out of reach or removed", () => {
    expect(markedComputer(project(null), null)).toBeNull();
    expect(markedComputer(project("mini"), [mini])).toBe("mini");
    expect(markedComputer(project(AUTOMATIC_COMPUTER), [mini])).toBeUndefined();
    expect(markedComputer(project("mini"), [{ ...mini, reach: "out-of-reach" }])).toBeUndefined();
    expect(markedComputer(project("mini"), [])).toBeUndefined();
  });
});
