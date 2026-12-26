import { CheckIcon, SquareIcon, XIcon } from "lucide-react";
import { useState } from "react";

import { requestConfirmDialog } from "~/confirmDialog";
import { Button } from "~/components/ui/button";
import { Spinner } from "~/components/ui/spinner";
import { findVersion, type Delivery, type Model, type Version } from "./library";
import { IconButton, Notice } from "./parts";
import { Elapsed, ThreadButton } from "./RunCard";
import { readPanelSettings } from "./settings";
import { dismissDelivery, sendToRoblox, stopDelivery } from "./store";
import { errorText, type Workspace } from "./workspace";

/** Asks by default, since an upload cannot be taken back (configurable in 3D Models settings). */
export async function askAndSend(at: Workspace, model: Model, version: Version): Promise<void> {
  if (!readPanelSettings().confirmRobloxSend) {
    await sendToRoblox(at, model.id, version);
    return;
  }
  const agreed = await requestConfirmDialog(
    version.robloxAsset
      ? `Put “${model.name}” into Roblox Studio again?\nYour agent adds it to the place you have open. This version is already on your account, so nothing is uploaded.`
      : `Upload “${model.name}” to Roblox?\nYour agent uploads this version to your Roblox account and adds it to the place you have open in Studio. An uploaded asset stays on your account for good.`,
  );
  if (agreed) await sendToRoblox(at, model.id, version);
}

export function DeliveryCard(props: {
  readonly at: Workspace;
  readonly model: Model;
  readonly delivery: Delivery;
  readonly needsUser: boolean;
  readonly onError: (error: string) => void;
}) {
  const { at, model, delivery } = props;
  const [stopping, setStopping] = useState(false);
  const guard = (work: Promise<void>) =>
    work.catch((error: unknown) => props.onError(errorText(error)));
  const dismiss = () => void guard(dismissDelivery(at, model.id, delivery.createdAt));
  const version = findVersion(model, delivery.version);

  if (delivery.status === "failed")
    return (
      <Notice
        onClose={dismiss}
        actions={
          <>
            {version ? (
              <Button
                variant="ghost"
                size="xs"
                onClick={() => void guard(askAndSend(at, model, version))}
              >
                Try again
              </Button>
            ) : null}
            <ThreadButton at={at} model={model} />
          </>
        }
      >
        Not in Roblox Studio yet. {delivery.note}
      </Notice>
    );
  const sending = delivery.status === "sending";
  return (
    <section
      aria-label="Roblox Studio"
      className="rounded-xl border border-border bg-card p-3 text-sm text-card-foreground"
    >
      <div className="flex min-h-6 items-center gap-2">
        {sending ? (
          <Spinner size="sm" aria-hidden="true" />
        ) : (
          <CheckIcon className="size-3.5 text-muted-foreground" />
        )}
        <p role="status" className="min-w-0 flex-1">
          {sending
            ? `Putting v${delivery.version} into Roblox Studio`
            : `v${delivery.version} is in Roblox Studio`}
        </p>
        {sending ? (
          <Elapsed since={delivery.createdAt} />
        ) : (
          <IconButton label="Dismiss" onClick={dismiss}>
            <XIcon />
          </IconButton>
        )}
      </div>
      {sending ? null : (
        <p className="ps-5.5 text-xs wrap-anywhere text-muted-foreground">{delivery.note}</p>
      )}
      {props.needsUser ? (
        <p role="alert" className="mt-2 text-xs text-warning-foreground">
          The agent is waiting for your answer in its thread.
        </p>
      ) : null}
      <div className="-mx-1 mt-2 flex items-center gap-1">
        {sending ? (
          <Button
            variant="ghost"
            size="xs"
            disabled={stopping}
            onClick={() => {
              setStopping(true);
              void guard(stopDelivery(at, model)).finally(() => setStopping(false));
            }}
          >
            <SquareIcon />
            {stopping ? "Stopping" : "Stop"}
          </Button>
        ) : null}
        <ThreadButton
          at={at}
          model={model}
          {...(props.needsUser ? { label: "Answer in thread" } : {})}
        />
      </div>
    </section>
  );
}
