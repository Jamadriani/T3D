import {
  Box3,
  Mesh,
  Texture,
  Vector3,
  type BufferGeometry,
  type Group,
  type Material,
} from "three";
import type { Object3D } from "three";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

export interface PartStats {
  readonly name: string;
  readonly triangles: number;
  /** Width, height and depth in metres. Optional for older saved model.json files. */
  readonly size?: readonly [number, number, number];
}

export interface ModelStats {
  readonly triangles: number;
  /** The longest side of the largest texture, or 0 without any. */
  readonly texture: number;
  /** Width, height and depth in metres. */
  readonly size: readonly [number, number, number];
  readonly parts: ReadonlyArray<PartStats>;
}

export interface ModelAsset {
  readonly root: Group;
  readonly stats: ModelStats;
}

export interface ImageLike {
  readonly width: number;
  readonly height: number;
}

export function meshesOf(root: Object3D): Mesh[] {
  const meshes: Mesh[] = [];
  root.traverse((object) => {
    if (object instanceof Mesh) meshes.push(object);
  });
  return meshes;
}

export const materialsOf = (mesh: Mesh): Material[] =>
  Array.isArray(mesh.material) ? mesh.material : [mesh.material];

export const texturesOf = (material: Material): Texture[] =>
  Object.values(material).filter((value): value is Texture => value instanceof Texture);

export const triangleCount = (geometry: BufferGeometry): number =>
  Math.floor((geometry.index?.count ?? geometry.getAttribute("position").count) / 3);

/** Blender numbers repeated names, as in `bolt` and `bolt.001`. They are one part to the user. */
export const partKey = (name: string): string =>
  name.replace(/(?:[._]\d{3,}|(?<!\d)\d{3})$/, "") || name;

/**
 * The name a mesh had in Blender. GLTFLoader cleans node names and keeps the original in
 * `userData.name`. A part with several materials arrives as a group, so parents count too.
 */
export function partOf(mesh: Object3D): string {
  let object: Object3D | null = mesh;
  while (object) {
    const name: unknown = object.userData["name"];
    if (typeof name === "string" && name !== "") return partKey(name);
    object = object.parent;
  }
  return partKey(mesh.name) || "part";
}

export function selectedBoundsSize(
  root: Group,
  parts: ReadonlyArray<string>,
): readonly [number, number, number] | null {
  if (parts.length === 0) return null;
  root.updateMatrixWorld(true);
  const picked = new Set(parts);
  const box = new Box3();
  for (const mesh of meshesOf(root)) {
    if (picked.has(partOf(mesh))) box.expandByObject(mesh);
  }
  if (box.isEmpty()) return null;
  const size = box.getSize(new Vector3());
  return [size.x, size.y, size.z];
}

export function measure(root: Group): ModelStats {
  root.updateMatrixWorld(true);
  const size = new Box3().setFromObject(root).getSize(new Vector3());
  const parts = new Map<string, { triangles: number; box: Box3 }>();
  let triangles = 0;
  let texture = 0;
  for (const mesh of meshesOf(root)) {
    const count = triangleCount(mesh.geometry);
    const name = partOf(mesh);
    triangles += count;
    const entry = parts.get(name) ?? { triangles: 0, box: new Box3() };
    entry.triangles += count;
    entry.box.expandByObject(mesh);
    parts.set(name, entry);
    for (const map of materialsOf(mesh).flatMap(texturesOf)) {
      const image = map.image as ImageLike | null;
      if (image) texture = Math.max(texture, image.width, image.height);
    }
  }
  return {
    triangles,
    texture,
    size: [size.x, size.y, size.z],
    parts: [...parts].map(([name, entry]) => {
      const partSize = entry.box.isEmpty() ? new Vector3() : entry.box.getSize(new Vector3());
      return { name, triangles: entry.triangles, size: [partSize.x, partSize.y, partSize.z] };
    }),
  };
}

const GLB_MAGIC = 0x46546c67;
const JSON_CHUNK = 0x4e4f534a;
const BINARY_CHUNK = 0x004e4942;
const padded = (length: number) => (length + 3) & ~3;

interface EmbeddedGltf {
  buffers?: Array<{ uri?: string; byteLength: number }>;
  bufferViews?: Array<{ buffer: number; byteOffset?: number; byteLength: number }>;
  images?: Array<{ uri?: string; mimeType?: string; bufferView?: number }>;
}

/**
 * Turns a glTF with `data:` URIs into a GLB; a GLB passes through. Slimmed versions are saved as
 * glTF because T3 Code's file API writes text only, and T3 Code Desktop's content policy keeps
 * GLTFLoader from fetching `data:` URIs.
 */
export function packGltf(data: ArrayBuffer): ArrayBuffer {
  if (data.byteLength >= 4 && new DataView(data).getUint32(0, true) === GLB_MAGIC) return data;
  const gltf = JSON.parse(new TextDecoder().decode(data)) as EmbeddedGltf;
  const chunks: Array<{ readonly offset: number; readonly bytes: Uint8Array }> = [];
  let binarySize = 0;
  const add = (uri: string) => {
    const match = /^data:([^;,]*)[^,]*;base64,/.exec(uri);
    if (!match) throw new Error("The model file points to data outside itself.");
    const bytes = Uint8Array.from(atob(uri.slice(match[0].length)), (char) => char.charCodeAt(0));
    const offset = binarySize;
    chunks.push({ offset, bytes });
    binarySize += padded(bytes.length);
    return { offset, length: bytes.length, type: match[1] };
  };

  const starts = (gltf.buffers ?? []).map(({ uri }) => (uri ? add(uri).offset : 0));
  const bufferViews = (gltf.bufferViews ?? []).map((view) => ({
    ...view,
    buffer: 0,
    byteOffset: (starts[view.buffer] ?? 0) + (view.byteOffset ?? 0),
  }));
  const images = gltf.images?.map(({ uri, ...image }) => {
    if (uri === undefined) return image;
    const { offset, length, type } = add(uri);
    bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: length });
    return {
      ...image,
      mimeType: image.mimeType ?? (type || "image/png"),
      bufferView: bufferViews.length - 1,
    };
  });

  const json = new TextEncoder().encode(
    JSON.stringify({
      ...gltf,
      buffers: [{ byteLength: binarySize }],
      bufferViews,
      ...(images ? { images } : {}),
    }),
  );
  const jsonSize = padded(json.length);
  const binaryStart = 28 + jsonSize;
  const out = new Uint8Array(binaryStart + binarySize);
  const view = new DataView(out.buffer);
  view.setUint32(0, GLB_MAGIC, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, out.length, true);
  view.setUint32(12, jsonSize, true);
  view.setUint32(16, JSON_CHUNK, true);
  out.fill(0x20, 20, 20 + jsonSize);
  out.set(json, 20);
  view.setUint32(20 + jsonSize, binarySize, true);
  view.setUint32(24 + jsonSize, BINARY_CHUNK, true);
  for (const { offset, bytes } of chunks) out.set(bytes, binaryStart + offset);
  return out.buffer;
}

/** Reads a GLB, or a glTF file with its data inside. */
export async function loadAsset(data: ArrayBuffer): Promise<ModelAsset> {
  const { scene } = await new GLTFLoader().parseAsync(packGltf(data), "");
  const stats = measure(scene);
  if (stats.triangles === 0) throw new Error("The model file has no visible geometry.");
  return { root: scene, stats };
}

export function disposeAsset(asset: ModelAsset, source?: ModelAsset): void {
  // A slim preview may still share unmodified texture slots with the main model.
  const shared = source
    ? new Set(meshesOf(source.root).flatMap(materialsOf).flatMap(texturesOf))
    : null;
  for (const mesh of meshesOf(asset.root)) {
    mesh.geometry.dispose();
    for (const material of materialsOf(mesh)) {
      for (const texture of texturesOf(material)) {
        if (shared?.has(texture)) continue;
        texture.dispose();
        if (typeof ImageBitmap !== "undefined" && texture.image instanceof ImageBitmap)
          texture.image.close();
      }
      material.dispose();
    }
  }
}

/** glTF with its buffers and images inside, so the whole model is one text file. */
export async function assetToGltf(asset: ModelAsset): Promise<string> {
  return JSON.stringify(await new GLTFExporter().parseAsync(asset.root, { binary: false }));
}

export async function assetToGlb(asset: ModelAsset): Promise<ArrayBuffer> {
  return (await new GLTFExporter().parseAsync(asset.root, { binary: true })) as ArrayBuffer;
}
