import { describe, it, expect } from "vitest";
import * as Y from "yjs";
import { cleanName, readLastRun, readTestRun } from "./room-doc";

describe("cleanName", () => {
  it("keeps ordinary names, drops anything that could end a CSS string", () => {
    expect(cleanName("Zoë O'Neil-2")).toBe("Zoë O'Neil-2");
    expect(cleanName("x\r} a{b:c}")).toBe("x abc");
    expect(cleanName("a\fb\\c\"d<e>")).toBe("abcde");
    expect(cleanName("", "Someone")).toBe("Someone");
    expect(cleanName("x".repeat(40))).toHaveLength(24);
  });
});

describe("readLastRun / readTestRun", () => {
  const map = (entries: Record<string, unknown>) => {
    const m = new Y.Doc().getMap<unknown>("m");
    for (const [k, v] of Object.entries(entries)) m.set(k, v);
    return m;
  };

  it("drops non-image srcs and bad types from a run anyone could have written", () => {
    const run = readLastRun(map({
      stdout: "hi", stderr: "", status: "ok", runBy: "Al\r}", exitCode: "0",
      images: [{ name: "a.png", src: "data:image/png;base64,AAAA" }, { name: "x", src: "javascript:alert(1)" }],
    }))!;
    expect(run.runBy).toBe("Al");
    expect(run.exitCode).toBeNull();
    expect(run.images).toEqual([{ name: "a.png", src: "data:image/png;base64,AAAA" }]);
    expect(readLastRun(map({ stdout: 1 }))).toBeNull();
  });

  it("keeps only well-formed results and the batch prefix on errors", () => {
    const run = readTestRun(map({
      runId: "r", runBy: "Bo", finishedAt: null,
      results: { a: { status: "pass", verdict: "accepted" }, b: { verdict: "x" } },
      error: "Batch 2 of 3: The code runner is having problems.", errorCode: "upstream_down",
    }))!;
    expect([...run.results.keys()]).toEqual(["a"]);
    expect(run.finishedAt).toBeNull();
    expect(run.error).toBe("Batch 2 of 3: The code runner is having problems. Check status.onlinecompiler.io.");
    expect(readTestRun(map({}))).toBeNull();
  });
});
