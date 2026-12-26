import {
  threadFollowsConnection,
  threadRuntimeIsActive,
  type EnvironmentThreadShell,
} from "@t3tools/client-runtime/state/shell";
import { useEffect, useEffectEvent, useState } from "react";

import { useThreadShell } from "~/state/entities";
import {
  DELIVERY_REPORT,
  outcomeOf,
  parseAssetId,
  parseBuild,
  parseReport,
  runningVersion,
  versionFolder,
  type Model,
  type RunState,
} from "./library";
import { failVersion, finishVersion, isLaunching, settleDelivery } from "./store";
import { errorText, fileSizes, readText, threadRefOf, type Workspace } from "./workspace";

const POLL_MS = 2_000;

export interface RunProgress {
  readonly script: boolean;
  /** How many builds the agent has made of the running version. */
  readonly build: number;
  readonly needsUser: boolean;
}

const NOTHING: RunProgress = { script: false, build: 0, needsUser: false };

const runStateOf = (shell: EnvironmentThreadShell | null): RunState | null =>
  shell && {
    requestedAt: shell.latestRun?.requestedAt ?? null,
    status: shell.latestRun?.status ?? shell.runtime?.status ?? "idle",
    active:
      threadRuntimeIsActive(shell.runtime) ||
      threadFollowsConnection(shell) ||
      (shell.runningSubagentCount ?? 0) > 0,
    needsUser:
      shell.hasPendingApprovals ||
      shell.hasPendingUserInput ||
      shell.pendingSubagentRequest != null,
    error: shell.runtime?.lastError ?? null,
  };

interface Rest {
  /** When this panel first saw the thread at rest. */
  since: number | null;
}

function usePolling(key: string | null, poll: (rest: Rest) => Promise<void>) {
  const latest = useEffectEvent(poll);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- the server has no feed for files an agent writes, so its work is polled
  useEffect(() => {
    if (key === null) return;
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    const rest: Rest = { since: null };
    const tick = async () => {
      // A dropped connection fails a read; the next tick asks again.
      await latest(rest).catch(() => undefined);
      if (!stopped) timer = setTimeout(() => void tick(), POLL_MS);
    };
    void tick();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [key]);
}

function restingMs(rest: Rest, run: RunState | null, now: number): number {
  rest.since = !run || run.active || run.needsUser ? null : (rest.since ?? now);
  return rest.since === null ? 0 : now - rest.since;
}

/** Follows a model's running version through its thread and files, and settles it at the end. */
export function useRun(at: Workspace, model: Model): RunProgress {
  const version = runningVersion(model);
  const run = runStateOf(useThreadShell(version ? threadRefOf(at, model.threadId) : null));
  const key = version ? `${model.id}/v${version.number}` : null;
  const [seen, setSeen] = useState<RunProgress & { readonly key: string | null }>({
    ...NOTHING,
    key: null,
  });

  const poll = async (rest: Rest) => {
    if (!version || isLaunching(at, model.id)) return;
    const folder = versionFolder(model.id, version.number);
    const files = await fileSizes(at, folder, [
      "model.py",
      "model.mjs",
      "build.json",
      "status.json",
    ]);
    const read = (name: "build.json" | "status.json") =>
      files.has(name) ? readText(at, `${folder}/${name}`) : null;
    const [build, report] = await Promise.all([read("build.json"), read("status.json")]).then(
      ([buildText, reportText]) => [parseBuild(buildText), parseReport(reportText)] as const,
    );
    const now = Date.now();
    const outcome = outcomeOf({
      version,
      build,
      report,
      run,
      restingMs: restingMs(rest, run, now),
      now,
    });
    setSeen({
      key,
      script: files.has("model.py") || files.has("model.mjs"),
      build: build?.number ?? 0,
      needsUser: outcome.type === "needs-user",
    });
    if (outcome.type === "failed") await failVersion(at, model.id, version, outcome.error);
    if (outcome.type === "ready")
      await finishVersion(at, model.id, version, outcome.title).catch((error: unknown) =>
        failVersion(
          at,
          model.id,
          version,
          `The finished model could not be opened. ${errorText(error)}`,
        ),
      );
  };
  usePolling(key, poll);

  return seen.key === key ? seen : NOTHING;
}

/** Follows a version into Roblox Studio. Says whether the agent waits for an answer. */
export function useDelivery(at: Workspace, model: Model): boolean {
  const delivery = model.delivery?.status === "sending" ? model.delivery : null;
  const run = runStateOf(useThreadShell(delivery ? threadRefOf(at, model.threadId) : null));
  usePolling(delivery ? `${model.id}/${delivery.createdAt}` : null, async (rest) => {
    if (!delivery || isLaunching(at, model.id)) return;
    const text = await readText(
      at,
      `${versionFolder(model.id, delivery.version)}/${DELIVERY_REPORT}`,
    );
    const report = parseReport(text);
    const now = Date.now();
    const outcome = outcomeOf({
      version: delivery,
      build: { number: 1 },
      report,
      run,
      restingMs: restingMs(rest, run, now),
      now,
    });
    if (outcome.type !== "ready" && outcome.type !== "failed") return;
    const asset = parseAssetId(text);
    await settleDelivery(at, model.id, delivery.createdAt, {
      // Without a report nobody knows whether it arrived.
      status: outcome.type === "ready" && report ? "done" : "failed",
      note:
        report?.note ??
        (outcome.type === "failed"
          ? outcome.error
          : report
            ? "It is in your open place."
            : "The agent stopped without saying whether the model arrived. Its thread says more."),
      ...(asset ? { asset } : {}),
    });
  });
  return delivery !== null && run?.needsUser === true;
}
