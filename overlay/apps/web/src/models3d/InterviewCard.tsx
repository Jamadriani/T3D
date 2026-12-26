// Inline interview prompt so the user can answer the agent's questions right inside 3D Studio.
import {
  buildPendingUserInputAnswers,
  setPendingUserInputCustomAnswer,
  togglePendingUserInputOptionSelection,
  type PendingUserInputDraftAnswer,
} from "@t3tools/client-runtime/state/pending-user-input";
import {
  derivePendingThreadRequests,
  questionAnswerModel,
  seedUserInputDraftAnswers,
} from "@t3tools/client-runtime/state/thread-requests";
import type { ModelSelection, ThreadId } from "@t3tools/contracts";
import {
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  MessageSquareMoreIcon,
  SendIcon,
  XIcon,
} from "lucide-react";
import { useState } from "react";

import { Button } from "~/components/ui/button";
import { cn } from "~/lib/utils";
import { derivePendingUserInputProgress } from "~/pendingUserInput";
import { derivePendingUserInputs, type PendingUserInput } from "~/session-logic";
import { useThreadProjection } from "~/state/entities";
import type { Model } from "./library";
import {
  dismissUserInput,
  errorText,
  respondToUserInput,
  threadRefOf,
  type Workspace,
} from "./workspace";

function InterviewPromptBody(props: {
  readonly at: Workspace;
  readonly threadId: ThreadId;
  readonly prompt: PendingUserInput;
  readonly savedModelSelection: ModelSelection | undefined;
  readonly onDone?: () => void;
}) {
  const { at, threadId, prompt, savedModelSelection, onDone } = props;
  const [draftAnswers, setDraftAnswers] = useState<Record<string, PendingUserInputDraftAnswer>>(
    () => seedUserInputDraftAnswers(prompt.questions, {}),
  );
  const [questionIndex, setQuestionIndex] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const canRespond = prompt.responseCapability !== "not_resumable";
  const progress = derivePendingUserInputProgress(prompt.questions, draftAnswers, questionIndex);
  const activeQuestion = progress.activeQuestion;
  const resolvedAnswers = buildPendingUserInputAnswers(prompt.questions, draftAnswers);

  if (!activeQuestion) return null;

  const submit = async (nextDrafts = draftAnswers) => {
    if (!canRespond || submitting) return;
    const answers = buildPendingUserInputAnswers(prompt.questions, nextDrafts);
    if (!answers) return;
    setSubmitting(true);
    setProblem(null);
    try {
      await respondToUserInput(at, {
        threadId,
        requestId: prompt.requestId,
        answers,
        ...questionAnswerModel(prompt, savedModelSelection, undefined),
      });
      onDone?.();
    } catch (error) {
      setProblem(errorText(error));
    } finally {
      setSubmitting(false);
    }
  };

  const dismiss = async () => {
    if (submitting) return;
    setSubmitting(true);
    setProblem(null);
    try {
      await dismissUserInput(at, { threadId, requestId: prompt.requestId });
      onDone?.();
    } catch (error) {
      setProblem(errorText(error));
    } finally {
      setSubmitting(false);
    }
  };

  const toggleOption = (optionValue: string) => {
    if (!canRespond || submitting) return;
    const nextDraft = togglePendingUserInputOptionSelection(
      activeQuestion,
      draftAnswers[activeQuestion.id],
      optionValue,
    );
    const nextDrafts = { ...draftAnswers, [activeQuestion.id]: nextDraft };
    setDraftAnswers(nextDrafts);
    if (!activeQuestion.multiSelect && !progress.isLastQuestion) {
      setQuestionIndex((index) => Math.min(prompt.questions.length - 1, index + 1));
    }
  };

  const updateCustomAnswer = (value: string) => {
    if (!canRespond || submitting) return;
    setDraftAnswers((current) => ({
      ...current,
      [activeQuestion.id]: setPendingUserInputCustomAnswer(
        activeQuestion,
        current[activeQuestion.id],
        value,
      ),
    }));
  };

  const advance = () => {
    if (!progress.canAdvance) return;
    if (progress.isLastQuestion) {
      void submit();
    } else {
      setQuestionIndex((index) => Math.min(prompt.questions.length - 1, index + 1));
    }
  };

  const customActive = progress.customAnswer.trim().length > 0;

  return (
    <div
      aria-label="Model interview"
      className="mt-2.5 rounded-lg border border-border bg-background/70 p-2.5"
    >
      <div className="flex items-center gap-1.5">
        <MessageSquareMoreIcon className="size-3.5 shrink-0 text-primary" />
        <span className="truncate text-xs font-medium text-foreground">
          {activeQuestion.header || "Interview"}
        </span>
        <span className="ms-auto font-mono text-2xs text-muted-foreground tabular-nums">
          {progress.questionIndex + 1}/{prompt.questions.length}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label="Dismiss interview"
          disabled={submitting}
          onClick={() => void dismiss()}
        >
          <XIcon className="size-3" />
        </Button>
      </div>

      <p className="mt-1.5 text-xs leading-snug font-medium text-foreground">
        {activeQuestion.question}
      </p>
      {activeQuestion.multiSelect ? (
        <p className="mt-0.5 text-2xs text-muted-foreground">Select all that apply</p>
      ) : null}

      {activeQuestion.options.length > 0 ? (
        <ul className="mt-2 flex flex-col gap-1">
          {activeQuestion.options.map((option) => {
            const value = option.value ?? option.label;
            const selected = !customActive && progress.selectedOptionValues.includes(value);
            return (
              <li key={value}>
                <button
                  type="button"
                  disabled={!canRespond || submitting}
                  aria-pressed={selected}
                  onClick={() => toggleOption(value)}
                  className={cn(
                    "flex w-full cursor-pointer items-start gap-2 rounded-md border px-2 py-1.5 text-start transition-colors outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                    selected
                      ? "border-primary/60 bg-primary/10 text-foreground"
                      : "border-border/70 bg-card/50 text-foreground hover:border-foreground/25 hover:bg-accent/60",
                  )}
                >
                  <span
                    className={cn(
                      "mt-0.5 flex size-3.5 shrink-0 items-center justify-center border",
                      activeQuestion.multiSelect ? "rounded-xs" : "rounded-full",
                      selected
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-muted-foreground/40",
                    )}
                  >
                    {selected ? <CheckIcon className="size-2.5" strokeWidth={2.5} /> : null}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-medium">{option.label}</span>
                    {option.description ? (
                      <span className="block text-2xs text-muted-foreground">
                        {option.description}
                      </span>
                    ) : null}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}

      {activeQuestion.allowCustomAnswer !== false ? (
        <input
          type="text"
          value={progress.customAnswer}
          disabled={!canRespond || submitting}
          placeholder="Or type your own answer..."
          aria-label="Custom answer"
          onChange={(event) => updateCustomAnswer(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              advance();
            }
          }}
          className="mt-2 h-7 w-full rounded-md border border-border bg-background px-2 text-xs text-foreground placeholder:text-muted-foreground outline-none focus:border-primary/60"
        />
      ) : null}

      {problem ? (
        <p role="alert" className="mt-1.5 text-2xs text-destructive-foreground">
          {problem}
        </p>
      ) : null}

      <div className="mt-2 flex items-center gap-1.5">
        {progress.questionIndex > 0 ? (
          <Button
            type="button"
            variant="ghost"
            size="xs"
            disabled={submitting}
            onClick={() => setQuestionIndex((index) => Math.max(0, index - 1))}
          >
            <ChevronLeftIcon />
            Back
          </Button>
        ) : null}
        <span className="ms-auto text-2xs text-muted-foreground tabular-nums">
          {progress.answeredQuestionCount}/{prompt.questions.length} answered
        </span>
        {progress.isLastQuestion ? (
          <Button
            type="button"
            variant="default"
            size="xs"
            disabled={!canRespond || submitting || !resolvedAnswers}
            onClick={() => void submit()}
          >
            <SendIcon />
            {submitting ? "Sending" : "Send answers"}
          </Button>
        ) : (
          <Button
            type="button"
            variant="secondary"
            size="xs"
            disabled={!canRespond || submitting || !progress.canAdvance}
            onClick={advance}
          >
            Next
            <ChevronRightIcon />
          </Button>
        )}
      </div>
    </div>
  );
}

/** Shows the agent's live multiple-choice interview inline inside 3D Studio, or falls back to a thread hint. */
export function InterviewCard(props: {
  readonly at: Workspace;
  readonly model: Model;
  readonly onDone?: () => void;
}) {
  const ref = threadRefOf(props.at, props.model.threadId);
  const thread = useThreadProjection(ref);
  const pendingRequests = thread?.projection
    ? derivePendingThreadRequests(thread.projection)
    : null;
  const pendingUserInputs =
    pendingRequests && pendingRequests.userInputs.length > 0
      ? derivePendingUserInputs(pendingRequests.userInputs)
      : [];
  const activePrompt = pendingUserInputs[0] ?? null;

  if (ref && activePrompt) {
    return (
      <InterviewPromptBody
        key={activePrompt.requestId}
        at={props.at}
        threadId={ref.threadId}
        prompt={activePrompt}
        savedModelSelection={thread?.projection.thread.modelSelection}
        {...(props.onDone ? { onDone: props.onDone } : {})}
      />
    );
  }

  return (
    <p role="alert" className="mt-2 text-xs text-warning-foreground">
      The agent is waiting for your answer in its thread.
    </p>
  );
}
