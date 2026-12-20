// Reading the room's shared doc. Anyone in a room can write any value into it, so every field is checked here.
import type * as Y from "yjs";
import { messageFor } from "./run-api";
import type { TestResult, TestRunState } from "./test-results";

// A display name as everyone sees it, also inside cursor CSS (content: "..."): letters, digits, space and ' . _ - only.
// An allowlist, because a blocklist missed \r and \f, which end a CSS string and let a name inject rules.
export const cleanName = (value: unknown, fallback = "") =>
  String(value ?? "").replace(/[^\p{L}\p{N} '._-]/gu, "").slice(0, 24) || fallback;

export type LastRun = {
  stdout: string; stderr: string; status: string; runBy: string; finishedAt: number;
  exitCode: number | null; signal: number | null; time: string; memory: string; truncated: boolean; timeLimit: number | null; memoryLimit: number | null;
  errorCode: string | null; error: string; resetsAt: string | null; // a run the room couldn't do (busy, budget, ...)
  images: { name: string; src: string }[]; imagesCut: boolean; // charts (plt.show(), files in $OUTPUT_DIR)
};

// exitCode is null for runs saved before the status line existed; they show no status line. null when nothing ran yet.
export const readLastRun = (lr: Y.Map<unknown>): LastRun | null => {
  const stdout = lr.get("stdout"), stderr = lr.get("stderr"), status = lr.get("status"), finishedAt = lr.get("finishedAt");
  if (typeof stdout !== "string" || typeof stderr !== "string" || typeof status !== "string") return null;
  const num = (k: string) => (typeof lr.get(k) === "number" ? (lr.get(k) as number) : null);
  const str = (k: string, max: number) => (typeof lr.get(k) === "string" ? (lr.get(k) as string).slice(0, max) : "");
  const images = lr.get("images");
  return {
    stdout: stdout.slice(0, 50000),
    stderr: stderr.slice(0, 50000),
    status,
    runBy: cleanName(lr.get("runBy"), "Anonymous"),
    finishedAt: typeof finishedAt === "number" ? finishedAt : 0,
    exitCode: num("exitCode"),
    signal: num("signal"),
    time: str("time", 20),
    memory: str("memory", 20),
    truncated: lr.get("truncated") === true,
    timeLimit: num("timeLimit"),
    memoryLimit: num("memoryLimit"),
    errorCode: typeof lr.get("errorCode") === "string" ? (lr.get("errorCode") as string) : null,
    error: str("error", 500),
    resetsAt: typeof lr.get("resetsAt") === "string" ? (lr.get("resetsAt") as string) : null,
    // Only image data: URLs reach <img src>, whoever wrote the doc.
    images: (Array.isArray(images) ? images : [])
      .filter((i: any) => typeof i?.src === "string" && /^data:image\/(png|svg\+xml);base64,/.test(i.src))
      .slice(0, 4)
      .map((i: any) => ({ name: String(i.name ?? "").slice(0, 100), src: i.src })),
    imagesCut: lr.get("imagesCut") === true,
  };
};

// null when no test run has started yet.
export const readTestRun = (tr: Y.Map<unknown>): TestRunState | null => {
  const runId = tr.get("runId");
  if (typeof runId !== "string") return null;
  const num = (k: string) => (typeof tr.get(k) === "number" ? (tr.get(k) as number) : null);
  const str = (k: string) => (typeof tr.get(k) === "string" ? (tr.get(k) as string) : null);
  const results = new Map<string, TestResult>();
  const resultsMap = tr.get("results");
  if (resultsMap && typeof resultsMap === "object") {
    Object.entries(resultsMap).forEach(([id, data]: [string, any]) => {
      if (data && typeof data.status === "string") {
        results.set(id, {
          status: data.status,
          verdict: typeof data.verdict === "string" ? data.verdict : undefined,
          truncated: data.truncated === true,
          actual: typeof data.actual === "string" ? data.actual.slice(0, 20000) : undefined,
          stderr: typeof data.stderr === "string" ? data.stderr.slice(0, 20000) : undefined,
          durationMs: typeof data.durationMs === "number" ? data.durationMs : undefined,
        });
      }
    });
  }
  const error = str("error");
  return {
    runId,
    runBy: cleanName(tr.get("runBy"), "Anonymous"),
    startedAt: num("startedAt") ?? 0,
    finishedAt: num("finishedAt"),
    interrupted: tr.get("interrupted") === true,
    results,
    verdict: str("verdict"),
    compileError: str("compileError")?.slice(0, 20000) ?? null,
    error: error === null ? null : (() => {
      // Keep the room's "Batch 2 of 3: " prefix in front of the friendly message for the code.
      const raw = error.slice(0, 500);
      const batch = /^Batch \d+ of \d+: /.exec(raw)?.[0] ?? "";
      return batch + messageFor(str("errorCode") ?? "", { error: raw.slice(batch.length), resets_at: tr.get("resetsAt") }, 0);
    })(),
    timeLimit: num("timeLimit"),
    batchIndex: num("batchIndex") ?? 0,
    batchCount: num("batchCount") ?? 0,
  };
};
