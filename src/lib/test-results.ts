// Test-run results as the room stores them in the shared document (written by party/run/jobs.ts, shown by tests-tab.tsx).

// One test's outcome. verdict is the API's (docs/run-tests); status drives the card colours.
export type TestResult = { status: string; verdict?: string; actual?: string; stderr?: string; durationMs?: number; truncated?: boolean };

export const statusFromVerdict = (verdict: string) =>
  verdict === "accepted" ? "pass" : verdict === "wrong_answer" ? "fail" : verdict === "skipped" ? "skipped" : "error";

// The API's rule, applied across batches: the first test (in order) that failed decides; skipped only makes it incomplete.
export const overallVerdict = (verdicts: string[]) =>
  verdicts.find(v => v !== "accepted" && v !== "skipped") ?? (verdicts.includes("skipped") ? "incomplete" : "accepted");

// The room's last test run, written by the room (party/run/jobs.ts) and shared through Yjs.
export type TestRunState = {
  runId: string; runBy: string; startedAt: number; finishedAt: number | null; interrupted: boolean;
  results: Map<string, TestResult>;
  verdict: string | null; compileError: string | null; error: string | null;
  timeLimit: number | null; // seconds per test the server chose; fewer tests get more time
  batchIndex: number; batchCount: number; // progress: tests go in batches small enough to keep the full time limit
};
