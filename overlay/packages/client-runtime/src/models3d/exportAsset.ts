import { Group, MeshStandardMaterial, type Texture } from "three";
import { OBJExporter } from "three/addons/exporters/OBJExporter.js";
import { STLExporter } from "three/addons/exporters/STLExporter.js";
import { USDZExporter } from "three/addons/exporters/USDZExporter.js";
import { strToU8, zipSync } from "three/addons/libs/fflate.module.js";

import {
  assetToGlb,
  materialsOf,
  meshesOf,
  partOf,
  type ImageLike,
  type ModelAsset,
} from "./asset.ts";
import { drawImage } from "./slim.ts";

export type PageExportFormat = "glb" | "obj" | "stl" | "usdz";

async function pngOf(texture: Texture, channel?: 1 | 2): Promise<Uint8Array> {
  const image = texture.image as ImageLike;
  const canvas = drawImage(image, image.width, image.height);
  const context = canvas.getContext("2d");
  // glTF packs roughness and metalness into one image; OBJ programs expect two grey ones.
  if (context && channel !== undefined) {
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
    for (let index = 0; index < pixels.data.length; index += 4)
      pixels.data.fill(pixels.data[index + channel] ?? 0, index, index + 3);
    context.putImageData(pixels, 0, 0);
  }
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("A texture could not be written.");
  return new Uint8Array(await blob.arrayBuffer());
}

async function objZip(asset: ModelAsset, name: string): Promise<Uint8Array> {
  const files: Record<string, Uint8Array> = {};
  const lines: string[] = [];
  const root = asset.root.clone(true);
  for (const [index, mesh] of meshesOf(root).entries()) {
    const material = materialsOf(mesh)[0]?.clone();
    if (!material) continue;
    material.name = `${name}_${index}`;
    mesh.material = material;
    mesh.name = partOf(mesh);
    lines.push(`newmtl ${material.name}`);
    if (!(material instanceof MeshStandardMaterial)) continue;
    const { r, g, b } = material.color;
    lines.push(`Kd ${r} ${g} ${b}`, `Pr ${material.roughness}`, `Pm ${material.metalness}`);
    const maps = [
      [material.map, "color", "map_Kd", undefined],
      [material.roughnessMap, "roughness", "map_Pr", 1],
      [material.metalnessMap, "metalness", "map_Pm", 2],
      [material.normalMap, "normal", "norm", undefined],
    ] as const;
    for (const [texture, suffix, key, channel] of maps) {
      if (!texture?.image) continue;
      const file = `${material.name}_${suffix}.png`;
      files[file] = await pngOf(texture, channel);
      lines.push(`${key} ${file}`);
    }
  }
  root.updateMatrixWorld(true);
  files[`${name}.obj`] = strToU8(`mtllib ${name}.mtl\n${new OBJExporter().parse(root)}`);
  files[`${name}.mtl`] = strToU8(`${lines.join("\n")}\n`);
  return zipSync(files, { level: 6 });
}

function stl(asset: ModelAsset): Uint8Array {
  // Printing programs take Z as up and millimetres; glTF has Y up and metres.
  const upright = new Group();
  upright.rotation.x = Math.PI / 2;
  upright.scale.setScalar(1000);
  upright.add(asset.root.clone(true));
  upright.updateMatrixWorld(true);
  const view = new STLExporter().parse(upright, { binary: true });
  return new Uint8Array(view.buffer, view.byteOffset, view.byteLength);
}

async function usdz(asset: ModelAsset): Promise<Uint8Array> {
  const root = asset.root.clone(true);
  // The exporter takes one material per mesh.
  for (const mesh of meshesOf(root)) mesh.material = materialsOf(mesh)[0] ?? mesh.material;
  return new Uint8Array(await new USDZExporter().parseAsync(root));
}

export async function exportAsset(
  asset: ModelAsset,
  format: PageExportFormat,
  name: string,
): Promise<{ readonly fileName: string; readonly blob: Blob }> {
  const file = (extension: string, data: BlobPart, type: string) => ({
    fileName: `${name}.${extension}`,
    blob: new Blob([data], { type }),
  });
  switch (format) {
    case "glb":
      return file("glb", await assetToGlb(asset), "model/gltf-binary");
    case "obj":
      return file("zip", (await objZip(asset, name)) as BlobPart, "application/zip");
    case "stl":
      return file("stl", stl(asset) as BlobPart, "model/stl");
    case "usdz":
      return file("usdz", (await usdz(asset)) as BlobPart, "model/vnd.usdz+zip");
  }
}
