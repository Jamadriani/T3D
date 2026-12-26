// Which agent builds models: the one picked in the panel, else the thread's, else T3 Code's default.
import {
  ModelSelection,
  type EnvironmentId,
  type ProjectId,
  type ServerProvider,
  type ServerSettings,
} from "@t3tools/contracts";
import { resolveProjectSettings } from "@t3tools/shared/projectSettings";
import * as Schema from "effect/Schema";

import { getLocalStorageItem, useLocalStorage } from "~/hooks/useLocalStorage";
import {
  providerInstanceEntriesFor,
  resolveProjectDefaultProviderModelSelection,
} from "~/providerInstances";

const Picked = Schema.NullOr(ModelSelection);
const keyOf = (environmentId: EnvironmentId) => `t3code:models3d:agent:${environmentId}`;

export const useAgent = (environmentId: EnvironmentId) =>
  useLocalStorage(keyOf(environmentId), null, Picked);

export function readAgent(environmentId: EnvironmentId): ModelSelection | null {
  try {
    return getLocalStorageItem(keyOf(environmentId), Picked);
  } catch {
    return null;
  }
}

export function chooseAgent(input: {
  readonly picked: ModelSelection | null;
  readonly thread: ModelSelection | null;
  readonly providers: ReadonlyArray<ServerProvider>;
  readonly settings: ServerSettings;
  /** Null before the first model, when the library is not a project yet. */
  readonly projectId: ProjectId | null;
}) {
  const { picked, providers, settings, projectId } = input;
  const project = resolveProjectSettings(settings, projectId).settings;
  const instanceEntries = providerInstanceEntriesFor(providers, settings, projectId);
  // An agent that was removed or turned off since it was picked must not block the panel.
  const usable = [picked, input.thread, project.defaultModelSelection].find((selection) =>
    instanceEntries.some(
      (entry) => entry.instanceId === selection?.instanceId && entry.enabled && entry.isAvailable,
    ),
  );
  return {
    instanceEntries,
    defaultRuntimeMode: project.defaultRuntimeMode,
    modelSelection:
      usable ?? resolveProjectDefaultProviderModelSelection(providers, settings, projectId),
  };
}
