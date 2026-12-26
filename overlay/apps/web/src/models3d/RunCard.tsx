import { useNavigate } from "@tanstack/react-router";
import { CheckIcon, CircleIcon, ExternalLinkIcon, SquareIcon } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "~/components/ui/button";
import { Spinner } from "~/components/ui/spinner";
import { cn } from "~/lib/utils";
import { buildThreadRouteParams } from "~/threadRoutes";
import { InterviewCard } from "./InterviewCard";
import type { Model, Step, Version } from "./library";
import { stopRun } from "./store";
import type { RunProgress } from "./useRun";
import { errorText, threadRefOf, type Workspace } from "./workspace";

export function ThreadButton(props: {
  readonly at: Workspace;
  readonly model: Model;
  readonly label?: string;
}) {
  const navigate = useNavigate();
  const ref = threadRefOf(props.at, props.model.threadId);
  if (!ref) return null;
  return (
    <Button
      variant="ghost"
      size="xs"
      onClick={() =>
        void navigate({ to: "/$environmentId/$threadId", params: buildThreadRouteParams(ref) })
      }
    >
      <ExternalLinkIcon />
      {props.label ?? "Open thread"}
    </Button>
  );
}

export function Elapsed(props: { readonly since: string }) {
  const [now, setNow] = useState(() => Date.now());
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- a clock
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1_000);
    return () => clearInterval(timer);
  }, []);
  const seconds = Math.max(0, Math.floor((now - Date.parse(props.since)) / 1_000));
  return (
    <span className="ms-auto font-mono text-xs text-muted-foreground tabular-nums">
      {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
    </span>
  );
}

export function RunCard(props: {
  readonly at: Workspace;
  readonly model: Model;
  readonly version: Version;
  readonly progress: RunProgress;
  readonly steps: ReadonlyArray<Step>;
  readonly onInterviewDone?: () => void;
}) {
  const { at, model, version, progress, steps, onInterviewDone } = props;
  const [stopping, setStopping] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const stop = async () => {
    setStopping(true);
    setProblem(null);
    try {
      await stopRun(at, model);
    } catch (error) {
      setProblem(errorText(error));
    }
    setStopping(false);
  };
  return (
    <section
      aria-label="Progress"
      className="rounded-xl border border-border bg-card p-3 text-sm text-card-foreground"
    >
      <ol className="flex flex-col gap-2">
        {steps.map((step) => (
          <li
            key={step.label}
            aria-current={step.state === "active" ? "step" : undefined}
            className={cn(
              "flex h-5 items-center gap-2",
              step.state === "active" ? "text-foreground" : "text-muted-foreground",
            )}
          >
            {step.state === "done" ? (
              <CheckIcon className="size-3.5" />
            ) : step.state === "active" ? (
              <Spinner size="sm" aria-hidden="true" />
            ) : (
              <CircleIcon className="size-3.5 opacity-40" />
            )}
            {step.label}
            {step.state === "active" ? <Elapsed since={version.createdAt} /> : null}
          </li>
        ))}
      </ol>
      {progress.needsUser ? (
        <InterviewCard
          at={at}
          model={model}
          {...(onInterviewDone ? { onDone: onInterviewDone } : {})}
        />
      ) : null}
      {problem ? (
        <p role="alert" className="mt-2 text-xs text-destructive-foreground">
          {problem}
        </p>
      ) : null}
      <div className="-mx-1 mt-2 flex items-center gap-1">
        <Button variant="ghost" size="xs" disabled={stopping} onClick={() => void stop()}>
          <SquareIcon />
          {stopping ? "Stopping" : "Stop"}
        </Button>
        <ThreadButton
          at={at}
          model={model}
          {...(progress.needsUser ? { label: "Answer in thread" } : {})}
        />
        {progress.build > 0 ? (
          <span className="ms-auto text-xs text-muted-foreground tabular-nums">
            Showing try {progress.build}
          </span>
        ) : null}
      </div>
    </section>
  );
}
