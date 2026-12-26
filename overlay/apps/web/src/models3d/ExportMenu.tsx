import { DownloadIcon } from "lucide-react";
import { useState } from "react";

import { Button } from "~/components/ui/button";
import { Menu, MenuItem, MenuPopup, MenuSeparator, MenuTrigger } from "~/components/ui/menu";
import { Spinner } from "~/components/ui/spinner";
import { askAndSend } from "./DeliveryCard";
import {
  loadEngine,
  type Light,
  type ModelAsset,
  type ModelViewer,
  type PageExportFormat,
} from "./engine";
import {
  heavyParts,
  partLabel,
  ROBLOX_PART_LIMIT,
  scriptedVersion,
  versionFolder,
  versionPath,
  type Model,
  type Version,
} from "./library";
import { count } from "./parts";
import { themeColors } from "./Stage";
import { errorText, fileSizes, readBytes, readText, type Workspace } from "./workspace";

interface Format {
  readonly id: PageExportFormat | "fbx";
  readonly name: string;
  readonly use: string;
}

const MAIN: ReadonlyArray<Format> = [
  { id: "fbx", name: "FBX", use: "Roblox, Unity, Unreal" },
  { id: "glb", name: "GLB", use: "Web, Godot, Blender" },
];
const MORE: ReadonlyArray<Format> = [
  { id: "obj", name: "OBJ", use: "Older 3D programs" },
  { id: "stl", name: "STL", use: "3D printing" },
  { id: "usdz", name: "USDZ", use: "iPhone and Mac" },
];

function download(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

const sizeText = (bytes: number) =>
  bytes >= 1_048_576
    ? `${(bytes / 1_048_576).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;

export function ExportMenu(props: {
  readonly at: Workspace;
  readonly model: Model;
  readonly version: Version;
  readonly asset: ModelAsset | null;
  readonly viewer: ModelViewer | null;
  readonly light: Light;
  readonly onFixForRoblox?: () => void;
  readonly onError: (error: string | null) => void;
}) {
  const { at, model, version, asset } = props;
  const [busy, setBusy] = useState(false);
  const [sizes, setSizes] = useState<ReadonlyMap<string, number>>(new Map());
  const [codeSize, setCodeSize] = useState<number | null>(null);
  const folder = versionFolder(model.id, version.number);
  const scripted = scriptedVersion(model, version.number);
  const codeFolder = scripted ? versionFolder(model.id, scripted.number) : folder;
  const heavy = version.stats ? heavyParts(version.stats) : [];

  const name = `${model.id.replace(/-[a-z0-9]{6}$/, "")}-v${version.number}`;
  const attempt = async (what: string, work: () => Promise<void>) => {
    setBusy(true);
    props.onError(null);
    try {
      await work();
    } catch (error) {
      props.onError(`${what} ${errorText(error)}`);
    }
    setBusy(false);
  };
  const film = (shown: ModelAsset) =>
    attempt("The video could not be made.", async () => {
      const { blob, extension } = await (
        await loadEngine()
      ).recordTurn(shown, { ...themeColors(document.body), light: props.light });
      download(blob, `${name}.${extension}`);
    });
  const snapPng = (size: 512 | 1024) =>
    attempt("The PNG icon could not be made.", async () => {
      if (!props.viewer) throw new Error("The 3D view is not ready yet.");
      const blob = await props.viewer.capturePng(size);
      download(blob, `${name}-${size}px.png`);
    });
  const saveCode = (copy: boolean) =>
    attempt(
      copy ? "The code could not be copied." : "The code file could not be downloaded.",
      async () => {
        const text = await readText(at, `${codeFolder}/model.mjs`);
        if (!text) throw new Error("No code script was found for this version.");
        if (copy) {
          await navigator.clipboard.writeText(text);
        } else {
          download(new Blob([text], { type: "text/javascript;charset=utf-8" }), `${name}.mjs`);
        }
      },
    );
  const save = (format: Format, shown: ModelAsset) =>
    attempt(`The ${format.name} file could not be made.`, async () => {
      if (format.id === "fbx")
        download(new Blob([await readBytes(at, `${folder}/model.fbx`)]), `${name}.fbx`);
      else if (format.id === "glb" && version.file === "model.glb")
        // Blender's own file, byte for byte.
        download(new Blob([await readBytes(at, versionPath(model.id, version))]), `${name}.glb`);
      else {
        const { blob, fileName } = await (await loadEngine()).exportAsset(shown, format.id, name);
        download(blob, fileName);
      }
    });

  const item = (format: Format) => {
    // Only Blender writes FBX, so slimmed versions and the example have none.
    const missing = format.id === "fbx" && !sizes.has("model.fbx");
    const size = sizes.get(`model.${format.id}`);
    return (
      <MenuItem
        key={format.id}
        disabled={missing}
        onClick={() => asset && void save(format, asset)}
      >
        <span className="w-11 font-medium">{format.name}</span>
        <span className="flex-1 text-xs text-muted-foreground">
          {missing ? "Only for versions built in Blender" : format.use}
        </span>
        {size ? (
          <span className="font-mono text-2xs text-muted-foreground tabular-nums">
            {sizeText(size)}
          </span>
        ) : null}
      </MenuItem>
    );
  };

  return (
    <Menu
      onOpenChange={(open) => {
        if (open) {
          fileSizes(at, folder, ["model.fbx", "model.glb"]).then(setSizes, () => undefined);
          fileSizes(at, codeFolder, ["model.mjs"]).then(
            (map) => setCodeSize(map.get("model.mjs") ?? null),
            () => setCodeSize(null),
          );
        }
      }}
    >
      <MenuTrigger render={<Button variant="ghost" size="xs" disabled={!asset || busy} />}>
        {busy ? <Spinner size="sm" /> : <DownloadIcon />}
        Export
      </MenuTrigger>
      <MenuPopup align="end" className="w-72">
        <MenuItem
          disabled={heavy.length > 0}
          onClick={() =>
            void askAndSend(at, model, version).catch((error: unknown) =>
              props.onError(errorText(error)),
            )
          }
        >
          <span className="font-medium">Roblox Studio</span>
          <span className="flex-1 text-end text-xs text-muted-foreground">
            Into your open place
          </span>
        </MenuItem>
        {heavy[0] ? (
          <div className="px-2 py-1">
            <p className="text-xs text-warning-foreground">
              Too heavy for Roblox: {partLabel(heavy[0].name)} has {count(heavy[0].triangles)}{" "}
              triangles, the limit is {count(ROBLOX_PART_LIMIT)} per part.
            </p>
            {props.onFixForRoblox ? (
              <MenuItem className="mt-1 -mx-1" onClick={props.onFixForRoblox}>
                <span className="font-medium">Fix for Roblox</span>
                <span className="flex-1 text-end text-xs text-muted-foreground">
                  Reduce heavy parts
                </span>
              </MenuItem>
            ) : null}
          </div>
        ) : null}
        <MenuSeparator />
        {[...MAIN, ...MORE].map(item)}
        <MenuSeparator />
        <MenuItem disabled={!props.viewer} onClick={() => void snapPng(512)}>
          <span className="w-11 font-medium">PNG</span>
          <span className="flex-1 text-xs text-muted-foreground">512 px transparent icon</span>
        </MenuItem>
        <MenuItem disabled={!props.viewer} onClick={() => void snapPng(1024)}>
          <span className="w-11 font-medium">PNG HD</span>
          <span className="flex-1 text-xs text-muted-foreground">1024 px transparent icon</span>
        </MenuItem>
        <MenuItem onClick={() => asset && void film(asset)}>
          <span className="w-11 font-medium">Video</span>
          <span className="flex-1 text-xs text-muted-foreground">One full turn, 6 seconds</span>
        </MenuItem>
        {codeSize !== null ? (
          <>
            <MenuSeparator />
            <MenuItem onClick={() => void saveCode(false)}>
              <span className="w-11 font-medium">Code</span>
              <span className="flex-1 text-xs text-muted-foreground">Three.js module (.mjs)</span>
              <span className="font-mono text-2xs text-muted-foreground tabular-nums">
                {sizeText(codeSize)}
              </span>
            </MenuItem>
            <MenuItem onClick={() => void saveCode(true)}>
              <span className="w-11 font-medium">Copy</span>
              <span className="flex-1 text-xs text-muted-foreground">Copy Three.js build code</span>
            </MenuItem>
          </>
        ) : null}
      </MenuPopup>
    </Menu>
  );
}
