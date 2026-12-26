import { Color, MeshStandardMaterial, type Material } from "three";

import { materialsOf, measure, meshesOf, partOf, type ModelAsset } from "./asset.ts";

export interface MaterialEdit {
  readonly parts: ReadonlyArray<string>;
  /** CSS hex string such as `#d9483b`. */
  readonly color: string;
  /** 0 (mirror) to 1 (matte). */
  readonly roughness: number;
  /** 0 (plastic/wood) to 1 (bare metal). */
  readonly metalness: number;
}

export interface PartMaterialSample {
  readonly color: string;
  readonly roughness: number;
  readonly metalness: number;
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

/** Reads the first standard material on the picked parts so the editor starts from current values. */
export function readPartMaterial(
  asset: ModelAsset,
  parts: ReadonlyArray<string>,
): PartMaterialSample {
  const picked = new Set(parts);
  for (const mesh of meshesOf(asset.root)) {
    if (picked.size > 0 && !picked.has(partOf(mesh))) continue;
    for (const material of materialsOf(mesh)) {
      if (material instanceof MeshStandardMaterial) {
        return {
          color: `#${material.color.getHexString()}`,
          roughness: clamp01(material.roughness),
          metalness: clamp01(material.metalness),
        };
      }
    }
  }
  return { color: "#b8b8b8", roughness: 0.5, metalness: 0 };
}

function tweakMaterial(original: Material, edit: MaterialEdit): Material {
  const next = original.clone();
  if (next instanceof MeshStandardMaterial) {
    next.color = new Color(edit.color);
    next.roughness = clamp01(edit.roughness);
    next.metalness = clamp01(edit.metalness);
    // Clear baked base-color/roughness maps on edited parts so the chosen values show truthfully.
    next.map = null;
    next.roughnessMap = null;
    next.metalnessMap = null;
    next.needsUpdate = true;
  }
  return next;
}

/** Clones an asset with updated PBR color/roughness/metalness on the chosen parts. */
export function recolorAsset(source: ModelAsset, edit: MaterialEdit): ModelAsset {
  const root = source.root.clone(true);
  const picked = new Set(edit.parts);
  for (const mesh of meshesOf(root)) {
    mesh.geometry = mesh.geometry.clone();
    const target = picked.size === 0 || picked.has(partOf(mesh));
    if (Array.isArray(mesh.material)) {
      mesh.material = mesh.material.map((mat) => (target ? tweakMaterial(mat, edit) : mat.clone()));
    } else {
      mesh.material = target ? tweakMaterial(mesh.material, edit) : mesh.material.clone();
    }
  }
  return { root, stats: measure(root) };
}
