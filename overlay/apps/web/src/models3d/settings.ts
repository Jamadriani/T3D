// User preferences for the 3D Models panel, persisted locally.
import * as Schema from "effect/Schema";

import { getLocalStorageItem, useLocalStorage } from "~/hooks/useLocalStorage";

export interface PanelSettings {
  readonly systemWide3dSkills: boolean;
  readonly systemWideBuildScript: boolean;
  readonly autoSaveToLibrary: boolean;
  readonly interviewBeforeBuild: boolean;
  readonly codeOnlyMode: boolean;
  readonly autoStyleSkills: boolean;
  readonly showQuickChips: boolean;
  readonly stayInLibrary: boolean;
  readonly repeatSlimOnChange: boolean;
  readonly defaultAvatar: boolean;
  readonly defaultStudGrid: boolean;
  readonly defaultCollision: "off" | "box" | "hull";
  readonly defaultLight: "studio" | "soft" | "dramatic";
  readonly showPartDimensions: boolean;
  readonly robloxWarnings: boolean;
  readonly confirmRobloxSend: boolean;
}

export const DEFAULT_PANEL_SETTINGS: PanelSettings = {
  systemWide3dSkills: true,
  systemWideBuildScript: true,
  autoSaveToLibrary: true,
  interviewBeforeBuild: false,
  codeOnlyMode: false,
  autoStyleSkills: true,
  showQuickChips: true,
  stayInLibrary: false,
  repeatSlimOnChange: true,
  defaultAvatar: false,
  defaultStudGrid: false,
  defaultCollision: "off",
  defaultLight: "studio",
  showPartDimensions: true,
  robloxWarnings: true,
  confirmRobloxSend: true,
};

const STORAGE_KEY = "t3code:models3d:settings";
const RawSettingsSchema = Schema.Record(Schema.String, Schema.Unknown);

export function normalizePanelSettings(
  raw: Readonly<Record<string, unknown>> | null | undefined,
): PanelSettings {
  if (!raw) return DEFAULT_PANEL_SETTINGS;
  const legacyAssist =
    typeof raw["systemWide3dAssist"] === "boolean" ? raw["systemWide3dAssist"] : undefined;
  return {
    ...DEFAULT_PANEL_SETTINGS,
    ...(typeof raw["systemWide3dSkills"] === "boolean"
      ? { systemWide3dSkills: raw["systemWide3dSkills"] }
      : legacyAssist !== undefined
        ? { systemWide3dSkills: legacyAssist }
        : {}),
    ...(typeof raw["systemWideBuildScript"] === "boolean"
      ? { systemWideBuildScript: raw["systemWideBuildScript"] }
      : legacyAssist !== undefined
        ? { systemWideBuildScript: legacyAssist }
        : {}),
    ...(typeof raw["autoSaveToLibrary"] === "boolean"
      ? { autoSaveToLibrary: raw["autoSaveToLibrary"] }
      : {}),
    ...(typeof raw["interviewBeforeBuild"] === "boolean"
      ? { interviewBeforeBuild: raw["interviewBeforeBuild"] }
      : {}),
    ...(typeof raw["codeOnlyMode"] === "boolean" ? { codeOnlyMode: raw["codeOnlyMode"] } : {}),
    ...(typeof raw["autoStyleSkills"] === "boolean"
      ? { autoStyleSkills: raw["autoStyleSkills"] }
      : {}),
    ...(typeof raw["showQuickChips"] === "boolean"
      ? { showQuickChips: raw["showQuickChips"] }
      : {}),
    ...(typeof raw["stayInLibrary"] === "boolean" ? { stayInLibrary: raw["stayInLibrary"] } : {}),
    ...(typeof raw["repeatSlimOnChange"] === "boolean"
      ? { repeatSlimOnChange: raw["repeatSlimOnChange"] }
      : {}),
    ...(typeof raw["defaultAvatar"] === "boolean" ? { defaultAvatar: raw["defaultAvatar"] } : {}),
    ...(typeof raw["defaultStudGrid"] === "boolean"
      ? { defaultStudGrid: raw["defaultStudGrid"] }
      : {}),
    ...(raw["defaultCollision"] === "off" ||
    raw["defaultCollision"] === "box" ||
    raw["defaultCollision"] === "hull"
      ? { defaultCollision: raw["defaultCollision"] }
      : {}),
    ...(raw["defaultLight"] === "studio" ||
    raw["defaultLight"] === "soft" ||
    raw["defaultLight"] === "dramatic"
      ? { defaultLight: raw["defaultLight"] }
      : {}),
    ...(typeof raw["showPartDimensions"] === "boolean"
      ? { showPartDimensions: raw["showPartDimensions"] }
      : {}),
    ...(typeof raw["robloxWarnings"] === "boolean"
      ? { robloxWarnings: raw["robloxWarnings"] }
      : {}),
    ...(typeof raw["confirmRobloxSend"] === "boolean"
      ? { confirmRobloxSend: raw["confirmRobloxSend"] }
      : {}),
  };
}

export function readPanelSettings(): PanelSettings {
  try {
    return normalizePanelSettings(getLocalStorageItem(STORAGE_KEY, RawSettingsSchema));
  } catch {
    return DEFAULT_PANEL_SETTINGS;
  }
}

export function usePanelSettings() {
  const [stored, setStored] = useLocalStorage(
    STORAGE_KEY,
    DEFAULT_PANEL_SETTINGS as unknown as Record<string, unknown>,
    RawSettingsSchema,
  );
  const settings = normalizePanelSettings(stored);
  return {
    settings,
    update: <K extends keyof PanelSettings>(key: K, value: PanelSettings[K]) =>
      setStored((current) => ({
        ...normalizePanelSettings(current),
        [key]: value,
      })),
    patch: (changes: Partial<PanelSettings>) =>
      setStored((current) => ({
        ...normalizePanelSettings(current),
        ...changes,
      })),
    reset: () => setStored(DEFAULT_PANEL_SETTINGS as unknown as Record<string, unknown>),
  };
}
