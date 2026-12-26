#!/usr/bin/env node
// Builds a pure-code Three.js model script (`model.mjs`) into `model.glb`, `preview.png`, and `build.json`.
// Usage: node tools/build_code.mjs -- <version-folder>
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { deflateSync } from "node:zlib";

const PART_LIMIT = 20_000;
const TILE = 480;

// --- Minimal PNG encoder (zero external dependencies) ---
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c >>> 0;
}
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}
function encodePng(rgba, width, height) {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0;
    const srcStart = y * stride;
    for (let i = 0; i < stride; i++) raw[rowStart + 1 + i] = rgba[srcStart + i];
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", deflateSync(raw, { level: 6 })),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

// --- Minimal Node shims so Three.js GLTFExporter exports binary GLB + DataTextures ---
if (typeof globalThis.FileReader === "undefined") {
  globalThis.FileReader = class FileReader {
    readAsArrayBuffer(blob) {
      blob.arrayBuffer().then(
        (buf) => {
          this.result = buf;
          this.onloadend?.();
        },
        (error) => {
          this.error = error;
          this.onerror?.(error);
        },
      );
    }
    readAsDataURL(blob) {
      blob.arrayBuffer().then(
        (buf) => {
          const mime = blob.type || "application/octet-stream";
          this.result = `data:${mime};base64,${Buffer.from(buf).toString("base64")}`;
          this.onloadend?.();
        },
        (error) => {
          this.error = error;
          this.onerror?.(error);
        },
      );
    }
  };
}
if (typeof globalThis.ImageData === "undefined") {
  globalThis.ImageData = class ImageData {
    constructor(dataOrWidth, widthOrHeight, maybeHeight) {
      if (typeof dataOrWidth === "number") {
        this.width = dataOrWidth;
        this.height = widthOrHeight;
        this.data = new Uint8ClampedArray(this.width * this.height * 4);
      } else {
        this.data = dataOrWidth instanceof Uint8ClampedArray
          ? dataOrWidth
          : new Uint8ClampedArray(dataOrWidth);
        this.width = widthOrHeight;
        this.height = maybeHeight ?? this.data.length / (4 * widthOrHeight);
      }
    }
  };
}

class MiniCanvas {
  constructor() {
    this._width = 1;
    this._height = 1;
    this._rgba = new Uint8ClampedArray(4);
  }
  get width() {
    return this._width;
  }
  set width(value) {
    this._width = Math.max(1, Math.floor(value));
    this._rgba = new Uint8ClampedArray(this._width * this._height * 4);
  }
  get height() {
    return this._height;
  }
  set height(value) {
    this._height = Math.max(1, Math.floor(value));
    this._rgba = new Uint8ClampedArray(this._width * this._height * 4);
  }
  getContext() {
    const canvas = this;
    return {
      fillStyle: "#000000",
      clearRect(x, y, w, h) {
        const x0 = Math.max(0, Math.floor(x));
        const y0 = Math.max(0, Math.floor(y));
        const x1 = Math.min(canvas._width, Math.ceil(x + w));
        const y1 = Math.min(canvas._height, Math.ceil(y + h));
        for (let py = y0; py < y1; py++) {
          for (let px = x0; px < x1; px++) {
            const o = (py * canvas._width + px) * 4;
            canvas._rgba[o] = 0;
            canvas._rgba[o + 1] = 0;
            canvas._rgba[o + 2] = 0;
            canvas._rgba[o + 3] = 0;
          }
        }
      },
      createImageData(w, h) {
        return new globalThis.ImageData(w, h);
      },
      getImageData(x, y, w, h) {
        const out = new Uint8ClampedArray(w * h * 4);
        for (let py = 0; py < h; py++) {
          const sy = y + py;
          if (sy < 0 || sy >= canvas._height) continue;
          for (let px = 0; px < w; px++) {
            const sx = x + px;
            if (sx < 0 || sx >= canvas._width) continue;
            const so = (sy * canvas._width + sx) * 4;
            const doff = (py * w + px) * 4;
            out[doff] = canvas._rgba[so];
            out[doff + 1] = canvas._rgba[so + 1];
            out[doff + 2] = canvas._rgba[so + 2];
            out[doff + 3] = canvas._rgba[so + 3];
          }
        }
        return new globalThis.ImageData(out, w, h);
      },
      putImageData(imageData, dx = 0, dy = 0) {
        const src = imageData.data;
        const sw = imageData.width;
        const sh = imageData.height;
        for (let py = 0; py < sh; py++) {
          const ty = dy + py;
          if (ty < 0 || ty >= canvas._height) continue;
          for (let px = 0; px < sw; px++) {
            const tx = dx + px;
            if (tx < 0 || tx >= canvas._width) continue;
            const so = (py * sw + px) * 4;
            const to = (ty * canvas._width + tx) * 4;
            canvas._rgba[to] = src[so];
            canvas._rgba[to + 1] = src[so + 1];
            canvas._rgba[to + 2] = src[so + 2];
            canvas._rgba[to + 3] = src[so + 3];
          }
        }
      },
      drawImage(img, dx = 0, dy = 0, dw = canvas._width, dh = canvas._height) {
        const src = img?._rgba ?? img?.data;
        const sw = img?.width ?? 0;
        const sh = img?.height ?? 0;
        if (!src || sw <= 0 || sh <= 0) return;
        for (let py = 0; py < dh; py++) {
          const ty = Math.floor(dy + py);
          if (ty < 0 || ty >= canvas._height) continue;
          const sy = Math.min(sh - 1, Math.floor((py / dh) * sh));
          for (let px = 0; px < dw; px++) {
            const tx = Math.floor(dx + px);
            if (tx < 0 || tx >= canvas._width) continue;
            const sx = Math.min(sw - 1, Math.floor((px / dw) * sw));
            const so = (sy * sw + sx) * 4;
            const to = (ty * canvas._width + tx) * 4;
            canvas._rgba[to] = src[so];
            canvas._rgba[to + 1] = src[so + 1];
            canvas._rgba[to + 2] = src[so + 2];
            canvas._rgba[to + 3] = src[so + 3];
          }
        }
      },
      translate() {},
      scale() {},
    };
  }
  toBlob(callback, mimeType = "image/png") {
    const png = encodePng(this._rgba, this._width, this._height);
    callback(new Blob([png], { type: mimeType || "image/png" }));
  }
  toDataURL(mimeType = "image/png") {
    const png = encodePng(this._rgba, this._width, this._height);
    return `data:${mimeType || "image/png"};base64,${png.toString("base64")}`;
  }
}

if (typeof globalThis.HTMLCanvasElement === "undefined") {
  globalThis.HTMLCanvasElement = MiniCanvas;
}
if (typeof globalThis.document === "undefined") {
  globalThis.document = {
    createElement(tag) {
      if (String(tag).toLowerCase() === "canvas") return new MiniCanvas();
      return {};
    },
  };
}

// --- Pure-JS 4-view software rasterizer for visual self-check (`preview.png`) ---
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const toSrgb = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);

function sampleTexture(tex, u, v) {
  const img = tex?.image;
  const data = img?.data ?? img?._rgba;
  if (!data || !img?.width || !img?.height) return null;
  const uu = ((u % 1) + 1) % 1;
  const vv = ((v % 1) + 1) % 1;
  const x = Math.min(img.width - 1, Math.floor(uu * img.width));
  const y = Math.min(img.height - 1, Math.floor((tex.flipY ? 1 - vv : vv) * img.height));
  const o = (y * img.width + x) * 4;
  return [data[o] / 255, data[o + 1] / 255, data[o + 2] / 255];
}

function renderPreview(THREE, root, bounds, outPath) {
  const center = bounds.getCenter(new THREE.Vector3());
  const size = bounds.getSize(new THREE.Vector3());
  const radius = Math.max(size.length() / 2, 1e-4);
  const fovRad = (30 * Math.PI) / 180;
  const dist = (radius / Math.sin(fovRad / 2)) * 1.08;
  const f = 1 / Math.tan(fovRad / 2);

  // Collect world-space triangles once for all four views.
  const tris = [];
  const p0 = new THREE.Vector3();
  const p1 = new THREE.Vector3();
  const p2 = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const fn = new THREE.Vector3();
  const white = new THREE.Color(0xffffff);

  root.updateMatrixWorld(true);
  root.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry?.attributes?.position) return;
    const pos = obj.geometry.attributes.position;
    const uv = obj.geometry.attributes.uv;
    const colAttr = obj.geometry.attributes.color;
    const idx = obj.geometry.index;
    const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    const baseCol = mat?.color ? mat.color : white;
    const roughness = typeof mat?.roughness === "number" ? mat.roughness : 0.6;
    const metalness = typeof mat?.metalness === "number" ? mat.metalness : 0.0;
    const doubleSide = mat?.side === THREE.DoubleSide;
    const map = mat?.map ?? null;
    const triCount = Math.floor((idx ? idx.count : pos.count) / 3);
    for (let t = 0; t < triCount; t++) {
      const i0 = idx ? idx.getX(t * 3) : t * 3;
      const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
      const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
      p0.fromBufferAttribute(pos, i0).applyMatrix4(obj.matrixWorld);
      p1.fromBufferAttribute(pos, i1).applyMatrix4(obj.matrixWorld);
      p2.fromBufferAttribute(pos, i2).applyMatrix4(obj.matrixWorld);
      e1.subVectors(p1, p0);
      e2.subVectors(p2, p0);
      fn.crossVectors(e1, e2);
      const len = fn.length();
      if (len < 1e-10) continue;
      fn.divideScalar(len);

      let r = baseCol.r;
      let g = baseCol.g;
      let b = baseCol.b;
      if (colAttr) {
        r *= (colAttr.getX(i0) + colAttr.getX(i1) + colAttr.getX(i2)) / 3;
        g *= (colAttr.getY(i0) + colAttr.getY(i1) + colAttr.getY(i2)) / 3;
        b *= (colAttr.getZ(i0) + colAttr.getZ(i1) + colAttr.getZ(i2)) / 3;
      }
      if (map && uv) {
        const u = (uv.getX(i0) + uv.getX(i1) + uv.getX(i2)) / 3;
        const v = (uv.getY(i0) + uv.getY(i1) + uv.getY(i2)) / 3;
        const texCol = sampleTexture(map, u, v);
        if (texCol) {
          r *= Math.pow(texCol[0], 2.2);
          g *= Math.pow(texCol[1], 2.2);
          b *= Math.pow(texCol[2], 2.2);
        }
      }
      tris.push({
        ax: p0.x, ay: p0.y, az: p0.z,
        bx: p1.x, by: p1.y, bz: p1.z,
        cx: p2.x, cy: p2.y, cz: p2.z,
        nx: fn.x, ny: fn.y, nz: fn.z,
        r, g, b, roughness, metalness, doubleSide,
      });
    }
  });

  const sheetW = TILE * 2;
  const sheetH = TILE * 2;
  const sheet = new Uint8ClampedArray(sheetW * sheetH * 4);
  const views = [
    [0.7, 0.48, 1.0],
    [0, 0.08, 1.0],
    [1.0, 0.08, 0],
    [-0.7, 0.48, -1.0],
  ];
  const worldUp = new THREE.Vector3(0, 1, 0);
  const keyDir = new THREE.Vector3(0.55, 0.78, 0.42).normalize();
  const fillDir = new THREE.Vector3(-0.65, 0.25, -0.55).normalize();

  for (let vi = 0; vi < views.length; vi++) {
    const tileX = (vi % 2) * TILE;
    const tileY = Math.floor(vi / 2) * TILE;
    const zbuf = new Float32Array(TILE * TILE);
    zbuf.fill(Infinity);

    // Gradient studio background
    for (let y = 0; y < TILE; y++) {
      const t = 1 - y / (TILE - 1);
      const bgR = Math.round(32 + t * 182);
      const bgG = Math.round(35 + t * 184);
      const bgB = Math.round(38 + t * 188);
      for (let x = 0; x < TILE; x++) {
        const o = ((tileY + y) * sheetW + (tileX + x)) * 4;
        sheet[o] = bgR;
        sheet[o + 1] = bgG;
        sheet[o + 2] = bgB;
        sheet[o + 3] = 255;
      }
    }

    const dir = new THREE.Vector3(...views[vi]).normalize();
    const eye = center.clone().addScaledVector(dir, dist);
    const forward = center.clone().sub(eye).normalize();
    const right = new THREE.Vector3().crossVectors(forward, worldUp).normalize();
    const up = new THREE.Vector3().crossVectors(right, forward).normalize();

    const project = (wx, wy, wz) => {
      const dx = wx - eye.x;
      const dy = wy - eye.y;
      const dz = wz - eye.z;
      const cz = dx * forward.x + dy * forward.y + dz * forward.z;
      if (cz <= 1e-4) return null;
      const cx = dx * right.x + dy * right.y + dz * right.z;
      const cy = dx * up.x + dy * up.y + dz * up.z;
      const sx = (0.5 + 0.5 * ((cx * f) / cz)) * TILE;
      const sy = (0.5 - 0.5 * ((cy * f) / cz)) * TILE;
      return [sx, sy, cz];
    };

    for (let ti = 0; ti < tris.length; ti++) {
      const tri = tris[ti];
      const a = project(tri.ax, tri.ay, tri.az);
      const b = project(tri.bx, tri.by, tri.bz);
      const c = project(tri.cx, tri.cy, tri.cz);
      if (!a || !b || !c) continue;
      const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      if (Math.abs(area) < 1e-4) continue;
      let nx = tri.nx;
      let ny = tri.ny;
      let nz = tri.nz;
      if (area > 0) {
        if (!tri.doubleSide) continue;
        nx = -nx;
        ny = -ny;
        nz = -nz;
      }

      // Compute triangle shading (key + fill + hemisphere + subtle specular)
      const ndlKey = Math.max(0, nx * keyDir.x + ny * keyDir.y + nz * keyDir.z);
      const ndlFill = Math.max(0, nx * fillDir.x + ny * fillDir.y + nz * fillDir.z);
      const hemi = 0.24 + 0.22 * (ny * 0.5 + 0.5);
      const vx = -forward.x;
      const vy = -forward.y;
      const vz = -forward.z;
      const hx = keyDir.x + vx;
      const hy = keyDir.y + vy;
      const hz = keyDir.z + vz;
      const hlen = Math.hypot(hx, hy, hz) || 1;
      const ndh = Math.max(0, (nx * hx + ny * hy + nz * hz) / hlen);
      const specPow = 6 + (1 - tri.roughness) * 44;
      const spec = Math.pow(ndh, specPow) * (0.12 + 0.45 * (1 - tri.roughness));
      const diff = hemi + ndlKey * 0.85 + ndlFill * 0.25;
      const lr = clamp01(tri.r * diff * (1 - tri.metalness * 0.35) + spec * (tri.metalness ? tri.r * 0.8 + 0.2 : 1));
      const lg = clamp01(tri.g * diff * (1 - tri.metalness * 0.35) + spec * (tri.metalness ? tri.g * 0.8 + 0.2 : 1));
      const lb = clamp01(tri.b * diff * (1 - tri.metalness * 0.35) + spec * (tri.metalness ? tri.b * 0.8 + 0.2 : 1));
      const pr = Math.round(clamp01(toSrgb(lr)) * 255);
      const pg = Math.round(clamp01(toSrgb(lg)) * 255);
      const pb = Math.round(clamp01(toSrgb(lb)) * 255);

      const minX = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])));
      const maxX = Math.min(TILE - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
      const minY = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])));
      const maxY = Math.min(TILE - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
      const invArea = 1 / area;

      for (let py = minY; py <= maxY; py++) {
        const y = py + 0.5;
        for (let px = minX; px <= maxX; px++) {
          const x = px + 0.5;
          const w0 = ((b[0] - x) * (c[1] - y) - (b[1] - y) * (c[0] - x)) * invArea;
          const w1 = ((c[0] - x) * (a[1] - y) - (c[1] - y) * (a[0] - x)) * invArea;
          const w2 = 1 - w0 - w1;
          if (w0 < -1e-4 || w1 < -1e-4 || w2 < -1e-4) continue;
          const z = w0 * a[2] + w1 * b[2] + w2 * c[2];
          const zi = py * TILE + px;
          if (z < zbuf[zi]) {
            zbuf[zi] = z;
            const o = ((tileY + py) * sheetW + (tileX + px)) * 4;
            sheet[o] = pr;
            sheet[o + 1] = pg;
            sheet[o + 2] = pb;
            sheet[o + 3] = 255;
          }
        }
      }
    }
  }

  const draft = join(outPath, ".preview.png");
  writeFileSync(draft, encodePng(sheet, sheetW, sheetH));
  renameSync(draft, join(outPath, "preview.png"));
}

function partNameFor(mesh) {
  let current = mesh;
  while (current) {
    if (typeof current.userData?.name === "string" && current.userData.name.trim()) {
      return current.userData.name.trim();
    }
    if (typeof current.name === "string" && current.name.trim() && current.name !== "root") {
      return current.name.trim();
    }
    current = current.parent;
  }
  return "part";
}

async function main() {
  const args = process.argv.slice(2);
  const sep = args.indexOf("--");
  const target = sep >= 0 ? args[sep + 1] : args[0];
  if (!target) throw new Error("Pass the version folder containing model.mjs.");
  const folder = resolve(target);
  const scriptPath = join(folder, "model.mjs");
  if (!existsSync(scriptPath)) throw new Error(`Missing ${scriptPath}`);

  const here = import.meta.dirname;
  const THREE = await import(pathToFileURL(join(here, "three", "three.module.min.js")).href);
  const { GLTFExporter } = await import(
    pathToFileURL(join(here, "three", "GLTFExporter.js")).href
  );

  const buildPath = join(folder, "build.json");
  let number = 1;
  if (existsSync(buildPath)) {
    try {
      const prev = JSON.parse(readFileSync(buildPath, "utf8"));
      if (Number.isSafeInteger(prev.build) && prev.build > 0) number = prev.build + 1;
    } catch {
      // start at 1
    }
  }

  const mod = await import(`${pathToFileURL(scriptPath).href}?t=${Date.now()}`);
  const entry = mod.default ?? mod.build ?? mod.createModel ?? mod.create;
  if (typeof entry !== "function") {
    throw new Error("model.mjs must export a default function: export default function build(THREE) { ... }");
  }
  const built = await entry(THREE);
  if (!built || typeof built.traverse !== "function") {
    throw new Error("build(THREE) must return a THREE.Object3D (such as a THREE.Group or THREE.Mesh).");
  }

  // Wrap in a scene root so centering/grounding never alters local mesh transforms.
  const sceneRoot = new THREE.Group();
  sceneRoot.name = "model";
  sceneRoot.add(built);
  sceneRoot.updateMatrixWorld(true);

  const meshes = [];
  sceneRoot.traverse((obj) => {
    if (obj.isMesh) meshes.push(obj);
  });
  if (meshes.length === 0) throw new Error("The script created no THREE.Mesh objects.");

  const partCounts = new Map();
  const bareParts = new Set();
  let totalTriangles = 0;

  for (const mesh of meshes) {
    const pos = mesh.geometry?.attributes?.position;
    if (!pos || pos.count === 0) continue;
    for (let i = 0; i < pos.array.length; i++) {
      if (!Number.isFinite(pos.array[i])) {
        throw new Error(`Mesh "${mesh.name || "unnamed"}" contains NaN or Infinity vertex coordinates.`);
      }
    }
    const name = partNameFor(mesh);
    mesh.userData = { ...mesh.userData, name };
    if (!mesh.name) mesh.name = name;
    const tris = Math.floor((mesh.geometry.index ? mesh.geometry.index.count : pos.count) / 3);
    totalTriangles += tris;
    const cleanKey = name.replace(/(?:[._]\d{3,}|(?<!\d)\d{3})$/, "") || name;
    partCounts.set(cleanKey, (partCounts.get(cleanKey) ?? 0) + tris);
    if (!mesh.material) bareParts.add(cleanKey);
  }
  if (totalTriangles === 0) throw new Error("All meshes have 0 triangles.");

  // Seat on ground (min.y = 0) and center on X/Z.
  const rawBounds = new THREE.Box3().setFromObject(sceneRoot);
  if (rawBounds.isEmpty()) throw new Error("Model has an empty bounding box.");
  const rawCenter = rawBounds.getCenter(new THREE.Vector3());
  built.position.x -= rawCenter.x;
  built.position.z -= rawCenter.z;
  built.position.y -= rawBounds.min.y;
  sceneRoot.updateMatrixWorld(true);

  const bounds = new THREE.Box3().setFromObject(sceneRoot);
  const size = bounds.getSize(new THREE.Vector3());

  // Render 4-view preview.png for visual self-check.
  renderPreview(THREE, sceneRoot, bounds, folder);

  // Export binary GLB atomically.
  const exporter = new GLTFExporter();
  const glbBuffer = await new Promise((resolveExport, rejectExport) => {
    exporter.parse(
      sceneRoot,
      (result) => resolveExport(result),
      (error) => rejectExport(error),
      { binary: true },
    );
  });
  const draftGlb = join(folder, ".model.glb");
  writeFileSync(draftGlb, Buffer.from(glbBuffer));
  renameSync(draftGlb, join(folder, "model.glb"));

  const warnings = [];
  const heavy = [...partCounts]
    .filter(([, count]) => count > PART_LIMIT)
    .map(([name, count]) => `${name} (${count})`);
  if (heavy.length > 0) {
    warnings.push(`Over ${PART_LIMIT} triangles in one part: ${heavy.join(", ")}`);
  }
  const generic = [...partCounts.keys()].filter((name) =>
    /^(Cube|Box|Sphere|Cylinder|Cone|Plane|Torus|Mesh|Object|Group|part)$/i.test(name),
  );
  if (generic.length > 0) {
    warnings.push(`Give these parts real names: ${generic.slice(0, 12).join(", ")}`);
  }
  if (bareParts.size > 0) {
    warnings.push(`No material on: ${[...bareParts].slice(0, 12).join(", ")}`);
  }
  if (totalTriangles > 100_000) {
    warnings.push(`${totalTriangles} triangles is heavy. Lower segment counts.`);
  }

  const summary = {
    build: number,
    triangles: totalTriangles,
    size_m: [Number(size.x.toFixed(4)), Number(size.y.toFixed(4)), Number(size.z.toFixed(4))],
    parts: [...partCounts.keys()].sort(),
    engine: "code",
    warnings,
  };
  const draftBuild = join(folder, ".build.json");
  writeFileSync(draftBuild, `${JSON.stringify(summary, null, 2)}\n`, "utf8");
  renameSync(draftBuild, buildPath);
  console.log(`BUILD OK ${JSON.stringify(summary)}`);
}

main().catch((error) => {
  console.error(error?.stack ?? String(error));
  console.log(`BUILD FAILED ${error?.message ?? String(error)}`);
  process.exit(1);
});
