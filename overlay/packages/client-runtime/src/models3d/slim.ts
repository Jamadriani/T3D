import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  MeshStandardMaterial,
  type Material,
  type Texture,
} from "three";
import { mergeVertices, toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";

import { measure, meshesOf, triangleCount, type ImageLike, type ModelAsset } from "./asset.ts";
import { MeshoptSimplifier } from "./vendor/meshopt_simplifier.js";

const MAP_SLOTS = [
  "map",
  "roughnessMap",
  "metalnessMap",
  "emissiveMap",
  "normalMap",
  "aoMap",
] as const;
/** A part of a few triangles, like a flat label, falls apart when it loses any. */
const SMALLEST_PART = 24;
/** Faces that meet at a sharper angle than this keep a visible edge. */
const CREASE = Math.PI / 9;

/** A plain copy of an attribute, whatever its packing. */
function valuesOf(geometry: BufferGeometry, name: string): Float32Array {
  const attribute = geometry.getAttribute(name);
  const values = new Float32Array(attribute.count * attribute.itemSize);
  for (let index = 0; index < attribute.count; index += 1)
    for (let item = 0; item < attribute.itemSize; item += 1)
      values[index * attribute.itemSize + item] = attribute.getComponent(index, item);
  return values;
}

/** Normals and texture positions side by side, so the simplifier keeps edges and seams in place. */
function lookOf(geometry: BufferGeometry, count: number) {
  const sources = [
    { name: "normal", size: 3, weight: 0.5 },
    { name: "uv", size: 2, weight: 1 },
  ].filter(({ name }) => geometry.hasAttribute(name));
  const stride = sources.reduce((total, { size }) => total + size, 0);
  const data = new Float32Array(count * stride);
  let start = 0;
  for (const { name, size } of sources) {
    const values = valuesOf(geometry, name);
    for (let vertex = 0; vertex < count; vertex += 1)
      for (let item = 0; item < size; item += 1)
        data[vertex * stride + start + item] = values[vertex * size + item] ?? 0;
    start += size;
  }
  return { data, stride, weights: sources.flatMap(({ size, weight }) => Array(size).fill(weight)) };
}

/** Fewer triangles, same shape: edges merge where they change the look least. */
export function slimGeometry(source: BufferGeometry, triangles: number): BufferGeometry {
  if (triangles >= triangleCount(source)) return source.clone();
  const positions = valuesOf(source, "position");
  const count = positions.length / 3;
  const all = source.index
    ? Uint32Array.from(source.index.array)
    : Uint32Array.from({ length: count }, (_, index) => index);
  const target = Math.max(1, Math.round(triangles)) * 3;
  const { data, stride, weights } = lookOf(source, count);
  let [indices] =
    stride === 0
      ? MeshoptSimplifier.simplify(all, positions, 3, target, 1)
      : MeshoptSimplifier.simplifyWithAttributes(
          all,
          positions,
          3,
          data,
          stride,
          weights,
          null,
          target,
          1,
        );
  // Hard edges hold the first pass back. The second one may merge across them.
  const merged = indices.length > target * 1.1;
  if (merged) [indices] = MeshoptSimplifier.simplify(all, positions, 3, target, 1, ["Permissive"]);
  if (indices.length === 0) return source.clone();

  const [remap, used] = MeshoptSimplifier.compactMesh(indices);
  const result = new BufferGeometry();
  for (const name of Object.keys(source.attributes)) {
    const { itemSize } = source.getAttribute(name);
    const from = valuesOf(source, name);
    const to = new Float32Array(used * itemSize);
    remap.forEach((next, vertex) => {
      if (next >= used) return;
      for (let item = 0; item < itemSize; item += 1)
        to[next * itemSize + item] = from[vertex * itemSize + item] ?? 0;
    });
    result.setAttribute(name, new BufferAttribute(to, itemSize));
  }
  result.setIndex(new BufferAttribute(indices, 1));
  if (!merged || !result.hasAttribute("normal")) return result;
  // The merged corners carry the direction of one old face, so work the edges out again.
  result.deleteAttribute("tangent");
  return mergeVertices(toCreasedNormals(result, CREASE));
}

export function drawImage(image: ImageLike, width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This window cannot resize textures.");
  context.imageSmoothingQuality = "high";
  context.drawImage(image as CanvasImageSource, 0, 0, width, height);
  return canvas;
}

function resized(source: Texture, limit: number): Texture {
  const { width, height } = source.image as ImageLike;
  const scale = Math.min(1, limit / Math.max(width, height));
  const side = (length: number) => Math.max(1, Math.round(length * scale));
  const texture = new CanvasTexture(
    drawImage(source.image as ImageLike, side(width), side(height)),
  );
  texture.name = source.name;
  texture.flipY = source.flipY;
  texture.colorSpace = source.colorSpace;
  texture.channel = source.channel;
  texture.wrapS = source.wrapS;
  texture.wrapT = source.wrapT;
  return texture;
}

export interface SlimTarget {
  /** Part of the triangles to keep, from 0 to 1. */
  readonly share: number;
  /** The longest side textures may have. */
  readonly texture: number;
}

/** A lighter copy with the same parts. The source stays as it was. */
export async function slimAsset(source: ModelAsset, target: SlimTarget): Promise<ModelAsset> {
  await MeshoptSimplifier.ready;
  const textures = new Map<Texture, Texture>();
  const materials = new Map<Material, Material>();
  const lighter = (material: Material): Material => {
    const known = materials.get(material);
    if (known) return known;
    const copy = material.clone();
    if (copy instanceof MeshStandardMaterial) {
      for (const slot of MAP_SLOTS) {
        const map = copy[slot];
        if (!map?.image) continue;
        // One image often feeds two slots; sharing its copy keeps the saved file from doubling it.
        const small = textures.get(map) ?? resized(map, target.texture);
        textures.set(map, small);
        copy[slot] = small;
      }
    }
    materials.set(material, copy);
    return copy;
  };
  const root = source.root.clone(true);
  for (const mesh of meshesOf(root)) {
    const before = triangleCount(mesh.geometry);
    const keep = Math.max(before * target.share, Math.min(before, SMALLEST_PART));
    mesh.geometry = slimGeometry(mesh.geometry, keep);
    mesh.material = Array.isArray(mesh.material)
      ? mesh.material.map(lighter)
      : lighter(mesh.material);
  }
  return { root, stats: measure(root) };
}
