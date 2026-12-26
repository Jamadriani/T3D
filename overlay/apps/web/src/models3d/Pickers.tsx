import { useAtomValue } from "@effect/atom-react";
import type {
  EnvironmentId,
  ProjectId,
  ProviderInstanceId,
  ServerProvider,
} from "@t3tools/contracts";
import { createModelSelection, withImplicitFastModeDefault } from "@t3tools/shared/model";
import { useMessages } from "gt-react";
import { PaletteIcon } from "lucide-react";

import { ComposerControl, ComposerControlIcon } from "~/components/chat/ComposerControl";
import {
  ComposerEffortColumn,
  ComposerPickerFooter,
  describeComposerEffort,
} from "~/components/chat/ComposerModelEffort";
import { ProviderModelPicker } from "~/components/chat/ProviderModelPicker";
import {
  getTraitsSectionVisibility,
  type TraitsSelectionInput,
} from "~/components/chat/TraitsPicker";
import { Menu, MenuPopup, MenuRadioGroup, MenuRadioItem, MenuTrigger } from "~/components/ui/menu";
import { useEnvironmentSettings } from "~/hooks/useSettings";
import { getCustomModelOptionsByInstance } from "~/modelSelection";
import { getProviderModelCapabilities } from "~/providerModels";
import { useThreadShell } from "~/state/entities";
import { serverEnvironment } from "~/state/server";
import { chooseAgent, useAgent } from "./agent";
import { STYLES, type StyleId } from "./library";
import { usePanelSettings } from "./settings";
import { skillNamesById } from "./skills";
import { libraryThread, threadRefOf, type Workspace } from "./workspace";

const NO_PROVIDERS: ReadonlyArray<ServerProvider> = [];
const NO_RUNTIME_MODES: ReadonlyArray<never> = [];
const noop = () => undefined;

/** T3 Code's own model and effort picker, remembered for this panel. */
export function AgentPicker(props: {
  readonly environmentId: EnvironmentId;
  readonly at: Workspace | null;
  readonly threadId: string | null;
  readonly disabled: boolean;
}) {
  const { environmentId, at } = props;
  const projectId: ProjectId | null = at?.projectId ?? null;
  const messages = useMessages();
  const settings = useEnvironmentSettings(environmentId);
  const providers =
    useAtomValue(serverEnvironment.providersValueAtom(environmentId)) ?? NO_PROVIDERS;
  const thread = useThreadShell(at ? threadRefOf(at, props.threadId) : null);
  const [picked, setPicked] = useAgent(environmentId);
  const { modelSelection, instanceEntries, defaultRuntimeMode } = chooseAgent({
    picked,
    thread: at ? (libraryThread(at, thread)?.modelSelection ?? null) : null,
    providers,
    settings,
    projectId,
  });
  const entry = instanceEntries.find(
    (candidate) => candidate.instanceId === modelSelection?.instanceId,
  );
  if (!modelSelection || !entry) return null;
  const { instanceId, model } = modelSelection;
  const caps = getProviderModelCapabilities(entry.models, model, entry.driverKind);
  const traits: TraitsSelectionInput = {
    provider: entry.driverKind,
    instanceId,
    models: entry.models,
    model,
    modelOptions: withImplicitFastModeDefault(caps, modelSelection.options) ?? [],
    allowPromptInjectedEffort: false,
    onModelOptionsChange: (options) => {
      setPicked(createModelSelection(instanceId, model, options));
    },
  };
  const visibility = getTraitsSectionVisibility({ ...traits, resolve: messages });
  const hasFooter =
    !visibility.modelIsUnavailable &&
    (visibility.selectDescriptors.some((descriptor) => descriptor.id === "serviceTier") ||
      visibility.booleanDescriptors.some(
        (descriptor) => descriptor.id === "fastMode" || descriptor.id === "ultracode",
      ));
  const effort = describeComposerEffort(traits, settings.effortDisplay, "xs", messages);
  return (
    <ProviderModelPicker
      environmentId={environmentId}
      activeInstanceId={instanceId}
      model={model}
      lockedProvider={null}
      instanceEntries={instanceEntries}
      modelOptionsByInstance={getCustomModelOptionsByInstance(
        settings,
        providers,
        instanceId,
        model,
      )}
      size="xs"
      popupAlign="end"
      isComposerOwned={false}
      disabled={props.disabled}
      triggerClassName="group/model-trigger min-w-0 shrink"
      triggerSuffix={effort.suffix}
      triggerDetail={effort.detail}
      effortColumn={<ComposerEffortColumn traits={traits} />}
      {...(hasFooter
        ? {
            footer: (
              <ComposerPickerFooter
                traits={traits}
                runtimeMode={defaultRuntimeMode}
                runtimeModeOptions={NO_RUNTIME_MODES}
                onRuntimeModeChange={noop}
              />
            ),
          }
        : {})}
      onInstanceModelChange={(nextInstance: ProviderInstanceId, nextModel: string) => {
        if (nextInstance !== instanceId || nextModel !== model)
          setPicked(createModelSelection(nextInstance, nextModel));
      }}
    />
  );
}

export function StylePicker(props: {
  readonly value: StyleId | null;
  readonly onChange: (style: StyleId | null) => void;
}) {
  const { settings } = usePanelSettings();
  const chosen = STYLES.find(({ id }) => id === props.value);
  const label = chosen?.label ?? "Any style";
  const matched =
    settings.autoStyleSkills && chosen ? skillNamesById(chosen.skillIds).join(", ") : "";
  return (
    <Menu>
      <MenuTrigger
        render={
          <ComposerControl
            size="xs"
            aria-label={`Style: ${label}`}
            title={matched ? `${label} · Auto-adds skill: ${matched}` : `Style: ${label}`}
            className="shrink-0"
          />
        }
      >
        <ComposerControlIcon icon={PaletteIcon} size="xs" />
        {label}
      </MenuTrigger>
      <MenuPopup align="start" side="top" className="w-64">
        <MenuRadioGroup
          value={props.value ?? "any"}
          onValueChange={(value) =>
            props.onChange(STYLES.find(({ id }) => id === value)?.id ?? null)
          }
        >
          <MenuRadioItem value="any" closeOnClick>
            Any style
          </MenuRadioItem>
          {STYLES.map(({ id, label: name, skillIds }) => {
            const auto = settings.autoStyleSkills ? skillNamesById(skillIds).join(", ") : "";
            return (
              <MenuRadioItem key={id} value={id} closeOnClick>
                <span className="flex min-w-0 flex-col">
                  <span>{name}</span>
                  {auto ? (
                    <span className="truncate text-2xs text-muted-foreground">+ {auto}</span>
                  ) : null}
                </span>
              </MenuRadioItem>
            );
          })}
        </MenuRadioGroup>
      </MenuPopup>
    </Menu>
  );
}
