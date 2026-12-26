import {
  isProviderSendTurnSupportedImageMimeType,
  PROVIDER_SEND_TURN_MAX_IMAGE_BYTES,
  type UploadChatAttachment,
} from "@t3tools/contracts";
import { ArrowUpIcon, ImagePlusIcon, XIcon } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";

import { ComposerSurface, composerMainSurfaceClassName } from "~/components/chat/ComposerSurface";
import { Button } from "~/components/ui/button";
import { Spinner } from "~/components/ui/spinner";
import { cn } from "~/lib/utils";
import { partLabel } from "./library";
import { IconButton } from "./parts";
import { errorText } from "./workspace";

const MOST_IMAGES = 6;

const readImage = (file: File) =>
  new Promise<UploadChatAttachment>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`${file.name} could not be read.`));
    reader.onload = () =>
      resolve({
        type: "image",
        name: file.name || "picture.png",
        mimeType: file.type,
        sizeBytes: file.size,
        dataUrl: String(reader.result),
      });
    reader.readAsDataURL(file);
  });

export function Composer(props: {
  readonly placeholder: string;
  /** Why nothing can be sent now, or null. */
  readonly blocked: string | null;
  readonly parts: ReadonlyArray<string>;
  /** Beside the picture button. */
  readonly tools?: ReactNode;
  /** Beside the send button. */
  readonly agent: ReactNode;
  readonly onDropPart?: (part: string) => void;
  readonly onSend: (prompt: string, images: ReadonlyArray<UploadChatAttachment>) => Promise<void>;
}) {
  const [draft, setDraft] = useState("");
  const [images, setImages] = useState<ReadonlyArray<UploadChatAttachment>>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [reading, setReading] = useState(0);
  const [dragging, setDragging] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const prompt = draft.trim();
  const ready = prompt !== "" && !sending && reading === 0 && props.blocked === null;

  const addFiles = async (files: ReadonlyArray<File>) => {
    if (sending) return;
    const usable = files.filter(
      (file) =>
        isProviderSendTurnSupportedImageMimeType(file.type) &&
        file.size <= PROVIDER_SEND_TURN_MAX_IMAGE_BYTES,
    );
    setProblem(usable.length < files.length ? "Use PNG, JPEG, WebP or GIF up to 10 MB" : null);
    setReading((count) => count + 1);
    try {
      const added = await Promise.all(usable.slice(0, MOST_IMAGES).map(readImage));
      setImages((current) => {
        const unique = new Map([...current, ...added].map((image) => [image.dataUrl, image]));
        return [...unique.values()].slice(0, MOST_IMAGES);
      });
    } catch (error) {
      setProblem(errorText(error));
    } finally {
      setReading((count) => count - 1);
    }
  };

  const send = async () => {
    if (!ready) return;
    setSending(true);
    setProblem(null);
    try {
      await props.onSend(prompt, images);
      setDraft("");
      setImages([]);
    } catch (error) {
      setProblem(errorText(error));
    }
    setSending(false);
  };

  return (
    <ComposerSurface.Shell>
      <ComposerSurface.Host>
        <form
          className={composerMainSurfaceClassName(cn(dragging && "bg-primary/5"))}
          onSubmit={(event) => {
            event.preventDefault();
            void send();
          }}
          onDragOver={(event) => {
            if (!event.dataTransfer.types.includes("Files")) return;
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            setDragging(false);
            if (event.dataTransfer.files.length === 0) return;
            event.preventDefault();
            void addFiles([...event.dataTransfer.files]);
          }}
        >
          <div className="px-4 pt-3 pb-1">
            {images.length > 0 ? (
              <ul className="mb-2 flex flex-wrap items-center gap-2">
                {images.map((image) => (
                  <li key={image.dataUrl} className="relative">
                    <img
                      src={image.dataUrl}
                      alt={image.name}
                      className="size-12 rounded-md border border-border object-cover"
                    />
                    <Button
                      variant="overlay"
                      size="icon-micro"
                      className="absolute top-0.5 right-0.5"
                      aria-label={`Remove ${image.name}`}
                      onClick={() => setImages(images.filter((other) => other !== image))}
                    >
                      <XIcon />
                    </Button>
                  </li>
                ))}
              </ul>
            ) : null}
            <textarea
              readOnly={sending}
              rows={1}
              value={draft}
              placeholder={props.placeholder}
              aria-label={props.placeholder}
              className="field-sizing-content block max-h-40 min-h-11 w-full resize-none bg-transparent text-base leading-relaxed text-foreground outline-none placeholder:text-placeholder sm:text-sm"
              onChange={(event) => setDraft(event.target.value)}
              onPaste={(event) => {
                const files = [...event.clipboardData.files];
                if (files.length === 0) return;
                event.preventDefault();
                void addFiles(files);
              }}
              onKeyDown={(event) => {
                if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing)
                  return;
                event.preventDefault();
                void send();
              }}
            />
          </div>
          <div className="flex items-center gap-2 px-2 pb-2">
            <input
              ref={picker}
              type="file"
              multiple
              hidden
              accept="image/*"
              onChange={(event) => {
                void addFiles([...(event.target.files ?? [])]);
                event.target.value = "";
              }}
            />
            <IconButton label="Add pictures" onClick={() => picker.current?.click()}>
              <ImagePlusIcon />
            </IconButton>
            {props.tools}
            {/* Beside the buttons, so picking parts never resizes the turntable under the pointer. */}
            {props.parts.length > 0 ? (
              <ul className="flex min-w-0 flex-1 [scrollbar-width:none] items-center gap-1 overflow-x-auto">
                {props.parts.map((part) => (
                  <li
                    key={part}
                    className="flex h-6 shrink-0 items-center gap-1 rounded-md border border-border bg-muted ps-2 pe-0.5 text-xs text-foreground"
                  >
                    {partLabel(part)}
                    <Button
                      variant="ghost-muted"
                      size="icon-micro"
                      aria-label={`Let go of ${partLabel(part)}`}
                      onClick={() => props.onDropPart?.(part)}
                    >
                      <XIcon />
                    </Button>
                  </li>
                ))}
              </ul>
            ) : null}
            <p
              role={problem ? "alert" : undefined}
              className={cn(
                "min-w-0 truncate text-xs",
                props.parts.length === 0 && "flex-1",
                problem ? "text-destructive-foreground" : "text-muted-foreground",
              )}
            >
              {problem ?? props.blocked}
            </p>
            {props.agent}
            <button
              type="submit"
              disabled={!ready}
              aria-label="Send"
              aria-busy={sending || undefined}
              className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-message-action text-message-action-foreground transition-colors outline-none hover:bg-message-action-hover focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-inset disabled:pointer-events-none disabled:bg-foreground/12 disabled:text-muted-foreground"
            >
              {sending ? <Spinner size="sm" /> : <ArrowUpIcon className="size-4" />}
            </button>
          </div>
        </form>
      </ComposerSurface.Host>
    </ComposerSurface.Shell>
  );
}
