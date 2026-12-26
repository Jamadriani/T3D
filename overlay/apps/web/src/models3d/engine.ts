import { useEffect, useEffectEvent, useState } from "react";

import type {
  MaterialEdit,
  ModelAsset,
} from "../../../../packages/client-runtime/src/models3d/index.ts";
import type { Slimming } from "./library";
import { errorText, readBytes, type Workspace } from "./workspace";

export type {
  Anchors,
  CollisionPreview,
  Light,
  MaterialEdit,
  ModelAsset,
  ModelViewer,
  PageExportFormat,
  PartMaterialSample,
  Shading,
} from "../../../../packages/client-runtime/src/models3d/index.ts";

/** three.js loads with the first model, not with the app. */
export const loadEngine = () => import("../../../../packages/client-runtime/src/models3d/index.ts");

export async function readAsset(at: Workspace, path: string): Promise<ModelAsset> {
  const [engine, bytes] = await Promise.all([loadEngine(), readBytes(at, path)]);
  return engine.loadAsset(bytes);
}

const free = (asset: ModelAsset, source?: ModelAsset) =>
  void loadEngine().then((engine) => engine.disposeAsset(asset, source));

interface Loaded {
  readonly asset: ModelAsset | null;
  readonly error: string | null;
}

export interface AssetState extends Loaded {
  /** False while the asset is still the one from before. */
  readonly settled: boolean;
}

/**
 * The model at `path`, freed when it leaves. `edition` changes when the same path has a new file.
 * The last asset stays until the next one is ready, so the turntable is not empty in between.
 */
export function useAsset(at: Workspace, path: string | null, edition = 0): AssetState {
  const key = path === null ? null : `${at.environmentId}/${at.root}/${path}#${edition}`;
  const [loaded, setLoaded] = useState<Loaded & { readonly key: string | null }>({
    key: null,
    asset: null,
    error: null,
  });
  const read = useEffectEvent(() => readAsset(at, path ?? ""));
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- a model file is an outside resource with its own lifetime
  useEffect(() => {
    if (key === null) return;
    let stale = false;
    read().then(
      (asset) => (stale ? free(asset) : setLoaded({ key, asset, error: null })),
      (error: unknown) => {
        if (!stale) setLoaded({ key, asset: null, error: errorText(error) });
      },
    );
    return () => {
      stale = true;
    };
  }, [key]);
  const { asset } = loaded;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- frees graphics memory once React lets go of the asset
  useEffect(() => (asset ? () => free(asset) : undefined), [asset]);
  return key === null
    ? { asset: null, error: null, settled: true }
    : { asset, error: loaded.error, settled: loaded.key === key };
}

/** A slimmed copy for the comparison, made a moment after the controls stop moving. */
export function useSlimmed(source: ModelAsset | null, slimming: Slimming | null) {
  const [result, setResult] = useState<
    (Loaded & { readonly source: ModelAsset; readonly slimming: Slimming }) | null
  >(null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- slimming is slow work outside React, held back while a slider moves
  useEffect(() => {
    if (!source || !slimming) return;
    let stale = false;
    const timer = setTimeout(() => {
      loadEngine()
        .then((engine) => engine.slimAsset(source, slimming))
        .then(
          (asset) => {
            if (stale) free(asset, source);
            else setResult({ source, slimming, asset, error: null });
          },
          (error: unknown) => {
            if (!stale) setResult({ source, slimming, asset: null, error: errorText(error) });
          },
        );
    }, 150);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [source, slimming]);
  const usable = slimming !== null && result?.source === source ? result : null;
  if (result && !usable) setResult(null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- release superseded GPU buffers after the viewer swaps previews
  useEffect(() => {
    if (!result?.asset) return;
    const { asset, source } = result;
    return () => free(asset, source);
  }, [result]);
  return {
    asset: usable?.asset ?? null,
    error: usable?.error ?? null,
    working: slimming !== null && usable?.slimming !== slimming,
  };
}

/** Instant live recolor/material preview on the turntable, disposed cleanly when closed or changed. */
export function useRecolored(source: ModelAsset | null, edit: MaterialEdit | null) {
  const [result, setResult] = useState<
    (Loaded & { readonly source: ModelAsset; readonly edit: MaterialEdit }) | null
  >(null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- clones WebGL geometry/materials outside React
  useEffect(() => {
    if (!source || !edit) return;
    let stale = false;
    loadEngine()
      .then((engine) => engine.recolorAsset(source, edit))
      .then(
        (asset) => {
          if (stale) free(asset, source);
          else setResult({ source, edit, asset, error: null });
        },
        (error: unknown) => {
          if (!stale) setResult({ source, edit, asset: null, error: errorText(error) });
        },
      );
    return () => {
      stale = true;
    };
  }, [source, edit]);
  const usable = edit !== null && result?.source === source ? result : null;
  if (result && !usable) setResult(null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- release superseded preview buffers
  useEffect(() => {
    if (!result?.asset) return;
    const { asset, source } = result;
    return () => free(asset, source);
  }, [result]);
  return {
    asset: usable?.asset ?? null,
    error: usable?.error ?? null,
    working: edit !== null && usable?.edit !== edit,
  };
}
