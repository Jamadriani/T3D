// oxlint-disable-next-line effecttsgo/node-builtin-import -- Reads the bundled example as a plain file.
import * as NodeFSP from "node:fs/promises";

import {
  BufferAttribute,
  BufferGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  Texture,
} from "three";
import { describe, expect, it } from "vite-plus/test";

import {
  disposeAsset,
  loadAsset,
  measure,
  packGltf,
  partKey,
  selectedBoundsSize,
  triangleCount,
} from "./asset.ts";
import { readPartMaterial, recolorAsset } from "./recolor.ts";
import { slimAsset, slimGeometry } from "./slim.ts";
import { MeshoptSimplifier } from "./vendor/meshopt_simplifier.js";

const example = async () => {
  const file = new URL("../../../../apps/web/src/models3d/example/model.glb", import.meta.url);
  const bytes = await NodeFSP.readFile(file);
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
};

describe("parts", () => {
  it("folds Blender's numbered copies into one part", () => {
    expect(partKey("bolt.001")).toBe("bolt");
    expect(partKey("bolt002")).toBe("bolt");
    expect(partKey("bolt.1000")).toBe("bolt");
    expect(partKey("model2026")).toBe("model2026");
    expect(partKey("left_wheel")).toBe("left_wheel");
  });

  it("finds every part of the example with its real size", async () => {
    const { stats } = await loadAsset(await example());
    expect(stats.parts.map((part) => part.name).toSorted()).toEqual([
      "boiler",
      "collar",
      "handle",
      "hinge",
      "knob",
      "lid",
      "safety_valve",
      "spout",
      "upper_chamber",
    ]);
    expect(stats.triangles).toBe(stats.parts.reduce((sum, part) => sum + part.triangles, 0));
    expect(stats.size[1]).toBeCloseTo(0.192, 3);
  });
});

describe("packGltf", () => {
  it("turns embedded data into a GLB the loader reads without fetching", async () => {
    const positions = new Float32Array([0, 0, 0, 1, 0, 0, 0, 2, 0]);
    const uri = `data:application/octet-stream;base64,${Buffer.from(positions.buffer).toString("base64")}`;
    const gltf = {
      asset: { version: "2.0" },
      scenes: [{ nodes: [0] }],
      nodes: [{ name: "flag", mesh: 0 }],
      meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
      accessors: [
        {
          bufferView: 0,
          componentType: 5126,
          count: 3,
          type: "VEC3",
          min: [0, 0, 0],
          max: [1, 2, 0],
        },
      ],
      bufferViews: [{ buffer: 0, byteLength: 36 }],
      buffers: [{ uri, byteLength: 36 }],
    };
    const { stats } = await loadAsset(
      new TextEncoder().encode(JSON.stringify(gltf)).buffer as ArrayBuffer,
    );
    expect(stats.parts).toEqual([{ name: "flag", triangles: 1, size: [1, 2, 0] }]);
    expect(stats.size).toEqual([1, 2, 0]);
  });

  it("refuses a file that points elsewhere", () => {
    const gltf = JSON.stringify({ buffers: [{ uri: "https://example.com/a.bin", byteLength: 1 }] });
    expect(() => packGltf(new TextEncoder().encode(gltf).buffer as ArrayBuffer)).toThrow("outside");
  });
});

describe("slimming", () => {
  it("leaves shared textures usable when a preview is discarded", async () => {
    const map = new Texture();
    let disposed = 0;
    map.addEventListener("dispose", () => {
      disposed += 1;
    });
    const root = new Group();
    root.add(new Mesh(new SphereGeometry(), new MeshStandardMaterial({ alphaMap: map })));
    const source = { root, stats: measure(root) };
    const slim = await slimAsset(source, { share: 0.5, texture: 256 });
    disposeAsset(slim, source);
    expect(disposed).toBe(0);
    disposeAsset(source);
    expect(disposed).toBe(1);
  });

  it("lowers the triangles and keeps the shape", async () => {
    await MeshoptSimplifier.ready;
    const sphere = new SphereGeometry(1, 64, 32);
    const slim = slimGeometry(sphere, 600);
    expect(triangleCount(slim)).toBeLessThanOrEqual(660);
    slim.computeBoundingSphere();
    expect(slim.boundingSphere?.radius).toBeCloseTo(1, 1);
  });

  it("reaches the target on a model made of hard edges", async () => {
    const source = await loadAsset(await example());
    const { stats } = await slimAsset(source, { share: 0.5, texture: 1024 });
    expect(stats.triangles / source.stats.triangles).toBeCloseTo(0.5, 1);
    expect(stats.parts).toHaveLength(source.stats.parts.length);
    stats.size.forEach((side, axis) =>
      expect(Math.abs(side / (source.stats.size[axis] ?? 1) - 1)).toBeLessThan(0.02),
    );
  });

  it("keeps every part, however small", async () => {
    const root = new Group();
    const flat = new BufferGeometry().setAttribute(
      "position",
      new BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]), 3),
    );
    for (const [name, geometry] of [
      ["ball", new SphereGeometry(1, 48, 24)],
      ["label", flat],
    ] as const) {
      const mesh = new Mesh(geometry);
      mesh.userData["name"] = name;
      root.add(mesh);
    }
    const source = { root, stats: measure(root) };
    const { stats } = await slimAsset(source, { share: 0.1, texture: 256 });
    expect(stats.parts.map((part) => part.name)).toEqual(["ball", "label"]);
    expect(stats.triangles).toBeLessThan(source.stats.triangles / 4);
  });
});

describe("recoloring and selected bounds", () => {
  it("measures selected part dimensions and recolors only targeted parts", () => {
    const root = new Group();
    const lid = new Mesh(
      new SphereGeometry(0.5, 12, 8),
      new MeshStandardMaterial({ color: 0x224488, roughness: 0.7, metalness: 0.1 }),
    );
    lid.userData["name"] = "lid";
    const body = new Mesh(
      new SphereGeometry(1, 12, 8),
      new MeshStandardMaterial({ color: 0x333333, roughness: 0.5, metalness: 0.8 }),
    );
    body.userData["name"] = "body";
    root.add(lid, body);
    const source = { root, stats: measure(root) };

    const lidSize = selectedBoundsSize(source.root, ["lid"]);
    expect(lidSize?.[0]).toBeCloseTo(1, 1);
    expect(readPartMaterial(source, ["lid"]).color).toBe("#224488");

    const edited = recolorAsset(source, {
      parts: ["lid"],
      color: "#dc2626",
      roughness: 0.25,
      metalness: 0.9,
    });
    expect(readPartMaterial(edited, ["lid"])).toEqual({
      color: "#dc2626",
      roughness: 0.25,
      metalness: 0.9,
    });
    expect(readPartMaterial(edited, ["body"]).color).toBe("#333333");
    disposeAsset(edited, source);
    disposeAsset(source);
  });
});
