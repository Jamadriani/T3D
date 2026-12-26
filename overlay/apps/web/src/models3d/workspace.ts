// Files and agent runs through T3 Code's own server. The panel has no service of its own.
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { resolveAssetUrl } from "@t3tools/client-runtime/state/assets";
import type { EnvironmentProject } from "@t3tools/client-runtime/state/models";
import {
  executeAtomQuery,
  runAtomCommand,
  squashAtomCommandFailure,
  type AtomCommandResult,
} from "@t3tools/client-runtime/state/runtime";
import {
  DEFAULT_SERVER_SETTINGS,
  type EnvironmentId,
  type ModelSelection,
  type ProjectId,
  type RuntimeRequestId,
  type ScopedThreadRef,
  type ThreadId,
  type UploadChatAttachment,
} from "@t3tools/contracts";

import { newMessageId, newProjectId, newThreadId } from "~/lib/utils";
import { appAtomRegistry } from "~/rpc/atomRegistry";
import { assetEnvironment } from "~/state/assets";
import { readThreadShell, waitForThreadShell } from "~/state/entities";
import { readEnvironmentProviders } from "~/state/environments";
import { filesystemEnvironment } from "~/state/filesystem";
import { environmentProjects, projectEnvironment } from "~/state/projects";
import { serverEnvironment } from "~/state/server";
import { readPreparedConnection } from "~/state/session";
import { threadEnvironment } from "~/state/threads";
import { chooseAgent, readAgent } from "./agent";
import { LIBRARY_FOLDER, LIBRARY_TITLE } from "./library";

export interface Workspace {
  readonly environmentId: EnvironmentId;
  readonly projectId: ProjectId;
  readonly root: string;
}

// Failures are shown in the panel, not as toasts.
const quiet = { reportFailure: false, reportDefect: true } as const;
const fresh = { ...quiet, refresh: true } as const;

export const errorText = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

function unwrap<A, E>(result: AtomCommandResult<A, E>): A {
  if (result._tag !== "Failure") return result.value;
  const error = squashAtomCommandFailure(result);
  throw error instanceof Error ? error : new Error(String(error));
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export const isLibraryProject = (project: EnvironmentProject): boolean =>
  project.workspaceRoot.split(/[\\/]/).findLast(Boolean) === LIBRARY_FOLDER;

export const workspaceOf = (project: EnvironmentProject): Workspace => ({
  environmentId: project.environmentId,
  projectId: project.id,
  root: project.workspaceRoot,
});

/** The project behind the library, made on first use. */
export async function openWorkspace(environmentId: EnvironmentId): Promise<Workspace> {
  const find = () =>
    appAtomRegistry
      .get(environmentProjects.projectsAtom)
      .find((project) => project.environmentId === environmentId && isLibraryProject(project));
  if (!find())
    unwrap(
      await runAtomCommand(
        appAtomRegistry,
        projectEnvironment.create,
        {
          environmentId,
          input: {
            projectId: newProjectId(),
            title: LIBRARY_TITLE,
            workspaceRoot: `~/${LIBRARY_FOLDER}`,
            createWorkspaceRootIfMissing: true,
            defaultModelSelection: null,
          },
        },
        quiet,
      ),
    );
  // A new project reaches this window with the server's next update.
  for (let waited = 0; waited < 10_000; waited += 100) {
    const project = find();
    if (project) return workspaceOf(project);
    await pause(100);
  }
  throw new Error("T3 Code did not add the 3D Models project. Try again.");
}

/** The file's text, or null when it is missing. */
export async function readText(at: Workspace, path: string): Promise<string | null> {
  const result = unwrap(
    await executeAtomQuery(
      appAtomRegistry,
      projectEnvironment.readFile({
        environmentId: at.environmentId,
        input: { cwd: at.root, relativePath: path, allowMissing: true },
      }),
      fresh,
    ),
  );
  return result.exists === false || result.truncated ? null : result.contents;
}

export async function writeText(at: Workspace, path: string, contents: string): Promise<void> {
  unwrap(
    await runAtomCommand(
      appAtomRegistry,
      projectEnvironment.writeFile,
      { environmentId: at.environmentId, input: { cwd: at.root, relativePath: path, contents } },
      quiet,
    ),
  );
}

export async function listFolders(at: Workspace, path: string): Promise<ReadonlyArray<string>> {
  const { entries } = unwrap(
    await executeAtomQuery(
      appAtomRegistry,
      projectEnvironment.listEntries({
        environmentId: at.environmentId,
        input: { cwd: at.root, directoryPath: path },
      }),
      fresh,
    ),
  );
  return entries.filter((entry) => entry.kind === "directory").map((entry) => entry.path);
}

/** The size of each file in bytes. Missing and empty files are left out. */
export async function fileSizes<Name extends string>(
  at: Workspace,
  folder: string,
  names: ReadonlyArray<Name>,
): Promise<ReadonlyMap<Name, number>> {
  const { entries } = unwrap(
    await executeAtomQuery(
      appAtomRegistry,
      filesystemEnvironment.getMetadata({
        environmentId: at.environmentId,
        input: { paths: names.map((name) => `${at.root}/${folder}/${name}`) },
      }),
      fresh,
    ),
  );
  return new Map(
    names.flatMap((name, index) => {
      const entry = entries[index];
      return entry?.kind === "file" && entry.byteLength ? [[name, entry.byteLength] as const] : [];
    }),
  );
}

export async function readBytes(at: Workspace, path: string): Promise<ArrayBuffer> {
  const { relativeUrl } = unwrap(
    await executeAtomQuery(
      appAtomRegistry,
      assetEnvironment.createUrl({
        environmentId: at.environmentId,
        input: {
          // As an attachment every file type is allowed, models included.
          resource: { _tag: "draft-workspace-file", cwd: at.root, path, disposition: "attachment" },
        },
      }),
      fresh,
    ),
  );
  const connection = readPreparedConnection(at.environmentId);
  const url = connection && resolveAssetUrl(connection.httpBaseUrl, relativeUrl);
  if (!url) throw new Error("T3 Code is not connected to this machine.");
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) throw new Error(`The file could not be read (${response.status}).`);
  return response.arrayBuffer();
}

export const threadRefOf = (at: Workspace, threadId: string | null): ScopedThreadRef | null =>
  threadId === null ? null : scopeThreadRef(at.environmentId, threadId as ThreadId);

export function libraryThread(at: Workspace, thread: ReturnType<typeof readThreadShell>) {
  return thread?.projectId === at.projectId &&
    thread.archivedAt === null &&
    thread.deletedAt === null
    ? thread
    : null;
}

/** Sends a brief to the model's thread, or to a new one, and says which thread took it. */
export async function startRun(
  at: Workspace,
  input: {
    readonly title: string;
    readonly threadId: string | null;
    readonly text: string;
    readonly images: ReadonlyArray<UploadChatAttachment>;
    readonly createdAt: string;
  },
): Promise<ThreadId> {
  const { environmentId, projectId } = at;
  const ref = threadRefOf(at, input.threadId);
  const known = ref ? readThreadShell(ref) : null;
  const usable = libraryThread(at, known);
  const settings =
    appAtomRegistry.get(serverEnvironment.settingsValueAtom(environmentId)) ??
    DEFAULT_SERVER_SETTINGS;
  const { modelSelection, defaultRuntimeMode } = chooseAgent({
    picked: readAgent(environmentId),
    thread: usable?.modelSelection ?? null,
    providers: readEnvironmentProviders(environmentId) ?? [],
    settings,
    projectId,
  });
  if (!modelSelection) throw new Error("Choose a default agent in T3 Code's settings first.");
  // Another agent cannot continue the conversation. Every brief stands on its own, so it need not.
  const thread = usable?.modelSelection.instanceId === modelSelection.instanceId ? usable : null;
  const runtimeMode = thread?.runtimeMode ?? defaultRuntimeMode;
  const threadId = thread?.id ?? newThreadId();
  const { createdAt } = input;
  unwrap(
    await runAtomCommand(
      appAtomRegistry,
      threadEnvironment.startTurn,
      {
        environmentId,
        input: {
          threadId,
          message: {
            messageId: newMessageId(),
            role: "user",
            text: input.text,
            attachments: input.images,
          },
          modelSelection,
          runtimeMode,
          interactionMode: "default",
          createdAt,
          ...(thread
            ? {}
            : {
                bootstrap: {
                  createThread: {
                    projectId,
                    title: input.title,
                    modelSelection,
                    runtimeMode,
                    interactionMode: "default",
                    branch: null,
                    worktreePath: null,
                    createdAt,
                  },
                },
              }),
        },
      },
      quiet,
    ),
  );
  return threadId;
}

export async function interruptRun(at: Workspace, threadId: string): Promise<void> {
  const ref = threadRefOf(at, threadId);
  if (!ref) return;
  if (!readThreadShell(ref)) await waitForThreadShell(ref);
  const thread = readThreadShell(ref);
  if (!thread) throw new Error("The agent's thread is not available yet. Try stopping it again.");
  if (!libraryThread(at, thread)) return;
  unwrap(
    await runAtomCommand(
      appAtomRegistry,
      threadEnvironment.interruptTurn,
      { environmentId: at.environmentId, input: { threadId: threadId as ThreadId } },
      quiet,
    ),
  );
}

export async function respondToUserInput(
  at: Workspace,
  input: {
    readonly threadId: ThreadId;
    readonly requestId: RuntimeRequestId;
    readonly answers: Record<string, unknown>;
    readonly modelSelection?: ModelSelection;
  },
): Promise<void> {
  unwrap(
    await runAtomCommand(
      appAtomRegistry,
      threadEnvironment.respondToUserInput,
      {
        environmentId: at.environmentId,
        input: {
          threadId: input.threadId,
          requestId: input.requestId,
          answers: input.answers,
          ...(input.modelSelection ? { modelSelection: input.modelSelection } : {}),
        },
      },
      quiet,
    ),
  );
}

export async function dismissUserInput(
  at: Workspace,
  input: {
    readonly threadId: ThreadId;
    readonly requestId: RuntimeRequestId;
  },
): Promise<void> {
  unwrap(
    await runAtomCommand(
      appAtomRegistry,
      threadEnvironment.dismissUserInput,
      {
        environmentId: at.environmentId,
        input: {
          threadId: input.threadId,
          requestId: input.requestId,
        },
      },
      quiet,
    ),
  );
}
