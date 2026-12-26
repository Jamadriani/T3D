import {
  ACESFilmicToneMapping,
  AmbientLight,
  Box3,
  BoxGeometry,
  BufferGeometry,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  EdgesGeometry,
  Float32BufferAttribute,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  PMREMGenerator,
  Raycaster,
  Scene,
  ShadowMaterial,
  Vector2,
  Vector3,
  WebGLRenderer,
  WireframeGeometry,
  type Material,
  type Object3D,
} from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { ConvexGeometry } from "three/addons/geometries/ConvexGeometry.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

import { meshesOf, partOf, type ModelAsset } from "./asset.ts";

export type Shading = "textured" | "clay" | "wireframe";
export type Light = "studio" | "soft" | "dramatic";
export type CollisionPreview = "off" | "box" | "hull";

const METRES_PER_STUD = 0.28;

const LIGHTS: Record<
  Light,
  { readonly env: number; readonly ambient: number; readonly key: number; readonly rim: number }
> = {
  studio: { env: 0.85, ambient: 0, key: 1.7, rim: 0.6 },
  soft: { env: 1.4, ambient: 0.4, key: 0.25, rim: 0 },
  dramatic: { env: 0.16, ambient: 0, key: 3.2, rim: 3 },
};
const HOME = new Vector3(0.62, 0.4, 1).normalize();
const TICKS = 72;
const CLICK_SLOP_PX = 4;

export interface Point {
  readonly x: number;
  readonly y: number;
}

/** Where the size labels belong on the canvas, in CSS pixels. */
export interface Anchors {
  readonly height: Point;
  readonly base: Point;
}

export interface ModelViewer {
  /** `beside` is drawn right of the divider, from the same camera. */
  setAssets(main: ModelAsset | null, beside: ModelAsset | null): void;
  /** How far a build is, shown as filled ticks on the turntable. Null outside a build. */
  setProgress(progress: number | null): void;
  setPicked(parts: ReadonlyArray<string>): void;
  setShading(shading: Shading): void;
  setLight(light: Light): void;
  setSplit(split: number): void;
  setAvatar(visible: boolean): void;
  setStudGrid(visible: boolean): void;
  setCollision(mode: CollisionPreview): void;
  setColors(colors: { readonly ink: string; readonly accent: string }): void;
  /** Transparent PNG shot from the current camera angle, ready for Roblox icons/gamepasses. */
  capturePng(size?: number): Promise<Blob>;
  resetView(): void;
  dispose(): void;
}

function addLights(renderer: WebGLRenderer, scene: Scene) {
  const generator = new PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const environment = generator.fromScene(room, 0.04);
  scene.environment = environment.texture;
  room.dispose();
  generator.dispose();

  const ambient = new AmbientLight(0xffffff, 0);
  const key = new DirectionalLight(0xfff3e4, 1);
  const rim = new DirectionalLight(0xc9d8ff, 1);
  scene.add(ambient, key, key.target, rim);
  return {
    key,
    use(light: Light) {
      const preset = LIGHTS[light];
      scene.environmentIntensity = preset.env;
      ambient.intensity = preset.ambient;
      key.intensity = preset.key;
      rim.intensity = preset.rim;
    },
    place(center: Vector3, reach: number) {
      key.position.copy(center).add(new Vector3(0.85, 1.9, 0.25).multiplyScalar(reach * 2));
      key.target.position.copy(center);
      rim.position.copy(center).add(new Vector3(-1, 0.8, -1.3).multiplyScalar(reach * 2));
      const { camera } = key.shadow;
      camera.left = camera.bottom = -reach * 1.3;
      camera.right = camera.top = reach * 1.3;
      camera.near = reach * 0.1;
      camera.far = reach * 6;
      camera.updateProjectionMatrix();
    },
    dispose: () => {
      key.dispose();
      environment.dispose();
    },
  };
}

function aim(camera: PerspectiveCamera, center: Vector3, reach: number, direction: Vector3) {
  const vertical = (camera.fov * Math.PI) / 360;
  const horizontal = Math.atan(Math.tan(vertical) * camera.aspect);
  const distance = reach / Math.sin(Math.min(vertical, horizontal));
  camera.near = distance / 100;
  camera.far = distance * 20;
  camera.position.copy(center).addScaledVector(direction, distance);
  camera.lookAt(center);
  camera.updateProjectionMatrix();
  return distance;
}

/** A square picture for the library and the version strip, always from the same side. */
export function pictureOf(asset: ModelAsset, size = 256): string {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.toneMapping = ACESFilmicToneMapping;
  const scene = new Scene();
  const lights = addLights(renderer, scene);
  const root = asset.root.clone(true);
  scene.add(root);
  const bounds = new Box3().setFromObject(root);
  const center = bounds.getCenter(new Vector3());
  const reach = Math.max(bounds.getSize(new Vector3()).length() / 2, 0.001);
  lights.use("studio");
  lights.place(center, reach);
  const camera = new PerspectiveCamera(28, 1);
  aim(camera, center, reach * 1.04, HOME);
  renderer.render(scene, camera);
  const picture = canvas.toDataURL("image/webp", 0.85);
  lights.dispose();
  renderer.dispose();
  renderer.forceContextLoss();
  return picture;
}

/** A unit ring with ticks, its long marks at each quarter. `count` ticks from the front on. */
function tickGeometry(): BufferGeometry {
  const points: number[] = [];
  for (let index = 0; index < TICKS; index += 1) {
    const angle = Math.PI / 2 - (index / TICKS) * Math.PI * 2;
    const length = index % (TICKS / 4) === 0 ? 0.12 : index % 6 === 0 ? 0.08 : 0.045;
    points.push(Math.cos(angle), 0, Math.sin(angle));
    points.push(Math.cos(angle) * (1 + length), 0, Math.sin(angle) * (1 + length));
  }
  return new BufferGeometry().setAttribute("position", new Float32BufferAttribute(points, 3));
}

function circleGeometry(): BufferGeometry {
  const points: number[] = [];
  for (let index = 0; index < 128; index += 1)
    for (const end of [index, index + 1]) {
      const angle = (end / 128) * Math.PI * 2;
      points.push(Math.cos(angle), 0, Math.sin(angle));
    }
  return new BufferGeometry().setAttribute("position", new Float32BufferAttribute(points, 3));
}

/** The formats a browser can record, best first. */
const RECORDINGS = [
  { extension: "mp4", codecs: ["avc1.640028", "avc1.42E028"] },
  { extension: "webm", codecs: ["vp8", "vp9"] },
] as const;

// Chromium can return a nonempty container header with no frames and no recorder error.
async function checkRecording(blob: Blob, seconds: number) {
  if (!blob.size) throw new Error("The video encoder returned no frames.");
  const video = document.createElement("video");
  const url = URL.createObjectURL(blob);
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    await new Promise<void>((resolve, reject) => {
      const failed = () => reject(new Error("The recorded video could not be played."));
      video.onerror = failed;
      video.onloadeddata = () => {
        if (video.videoWidth && video.duration >= seconds - 0.25) resolve();
        else failed();
      };
      // oxlint-disable-next-line effecttsgo/global-timers -- The browser decoder runs outside an Effect runtime.
      timeout = setTimeout(failed, 2500);
      video.muted = true;
      video.src = url;
    });
  } finally {
    clearTimeout(timeout);
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
  }
}

/** Records a canvas while `draw` runs with the time passed, from 0 to 1. */
async function record(
  canvas: HTMLCanvasElement,
  type: string,
  seconds: number,
  draw: (time: number) => void,
): Promise<Blob> {
  const stream = canvas.captureStream(30);
  let recorder: MediaRecorder | undefined;
  let frame = 0;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  const chunks: Blob[] = [];
  try {
    const active = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 12_000_000 });
    recorder = active;
    await new Promise<void>((resolve, reject) => {
      const duration = seconds * 1000;
      // oxlint-disable-next-line effecttsgo/global-timers -- MediaRecorder can stall without firing a stop event.
      timeout = setTimeout(
        () => reject(new Error("The video recorder timed out.")),
        duration + 2500,
      );
      active.ondataavailable = ({ data }) => chunks.push(data);
      active.onerror = () => reject(new Error("The video encoder failed."));
      active.onstop = () => resolve();
      active.start();
      const start = performance.now();
      const step = () => {
        try {
          const time = (performance.now() - start) / duration;
          if (time >= 1) active.stop();
          else {
            draw(time);
            frame = requestAnimationFrame(step);
          }
        } catch (error) {
          reject(error);
        }
      };
      step();
    });
  } finally {
    clearTimeout(timeout);
    cancelAnimationFrame(frame);
    for (const track of stream.getTracks()) track.stop();
    if (recorder?.state === "recording") recorder.stop();
  }
  return new Blob(chunks, { type });
}

/** One full turn on the turntable, recorded as it plays. */
export async function recordTurn(
  asset: ModelAsset,
  look: { readonly ink: string; readonly paper: string; readonly light: Light },
  { size = 1080, seconds = 6 } = {},
): Promise<{ readonly blob: Blob; readonly extension: string }> {
  if (typeof MediaRecorder === "undefined" || !HTMLCanvasElement.prototype.captureStream)
    throw new Error("This window cannot record video.");
  const formats = RECORDINGS.flatMap(({ extension, codecs }) => {
    const type = codecs
      .map((codec) => `video/${extension};codecs=${codec}`)
      .find((mime) => MediaRecorder.isTypeSupported(mime));
    return type ? [{ type, extension }] : [];
  });
  if (!formats.length) throw new Error("This window cannot record video.");
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const renderer = new WebGLRenderer({ canvas, antialias: true });
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.setClearColor(new Color(look.paper), 1);
  const scene = new Scene();
  const lights = addLights(renderer, scene);
  const line = new LineBasicMaterial({
    color: new Color(look.ink),
    transparent: true,
    opacity: 0.22,
  });
  const ground = new ShadowMaterial({ opacity: 0.22 });
  const floor = new Mesh(new CircleGeometry(1, 96).rotateX(-Math.PI / 2), ground);
  const table = new Group();
  const frames: ImageBitmap[] = [];
  try {
    lights.use(look.light);
    lights.key.castShadow = true;
    lights.key.shadow.mapSize.set(512, 512);
    lights.key.shadow.radius = 6;
    lights.key.shadow.normalBias = 0.002;
    const root = asset.root.clone(true);
    for (const mesh of meshesOf(root)) mesh.castShadow = mesh.receiveShadow = true;
    const { middle, radius, height } = tableFor(root);
    floor.receiveShadow = true;
    floor.position.y = -0.002;
    table.add(
      new LineSegments(tickGeometry(), line),
      new LineSegments(circleGeometry(), line),
      floor,
    );
    table.scale.setScalar(radius);
    // The model turns, not the camera, so the light stays put and slides over it.
    const turning = new Group();
    root.position.sub(middle);
    turning.add(root, table);
    scene.add(turning);
    const center = new Vector3(0, height * 0.46, 0);
    lights.place(new Vector3(0, height / 2, 0), Math.hypot(radius, height / 2));
    const camera = new PerspectiveCamera(28, 1);
    aim(camera, center, Math.hypot(radius * 1.12, height / 2), HOME);
    const draw = (time: number) => {
      turning.rotation.y = time * Math.PI * 2;
      renderer.render(scene, camera);
    };
    // WebGL queues work. Time a completed frame after shader compilation, not the draw call.
    const gl = renderer.getContext();
    const pixel = new Uint8Array(4);
    const finish = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    draw(0);
    finish();
    const start = performance.now();
    draw(0);
    finish();
    if (performance.now() - start > 1000 / 30) {
      // Software rendering can starve the encoder. Prepare the turn first, capped at 72 MiB.
      const side = Math.min(size, 512);
      renderer.setSize(side, side, false);
      const count = Math.min(72, Math.ceil(seconds * 12));
      for (let i = 0; i < count; i++) {
        draw(i / count);
        finish();
        frames.push(await createImageBitmap(canvas));
        // oxlint-disable-next-line effecttsgo/global-timers -- Let the browser paint and handle input between renders.
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
      }
    }

    const output = document.createElement("canvas");
    output.width = output.height = canvas.width;
    const context = output.getContext("2d");
    if (!context) throw new Error("This window cannot draw video frames.");
    const paint = (time: number) => {
      const frame = frames[Math.floor(time * frames.length)];
      if (!frame) draw(time);
      context.drawImage(frame ?? canvas, 0, 0);
    };
    let failure: unknown;
    for (const { type, extension } of formats) {
      try {
        // A cold encoder can drop its first second, even returning zero bytes for a short take.
        // Warm it up with motion, then judge only the complete recording.
        await record(output, type, 1.5, (time) => paint(time / 4));
        const blob = await record(output, type, seconds, paint);
        await checkRecording(blob, seconds);
        return { blob, extension };
      } catch (error) {
        failure = error;
      }
    }
    throw failure;
  } finally {
    for (const frame of frames) frame.close();
    for (const child of table.children) (child as Mesh).geometry.dispose();
    line.dispose();
    ground.dispose();
    lights.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }
}

/** Where the turntable stands under a model, how wide it is and how tall the model. */
function tableFor(root: Object3D) {
  const bounds = new Box3().setFromObject(root);
  const size = bounds.getSize(new Vector3());
  const height = Math.max(size.y, 0.0001);
  return {
    middle: bounds.getCenter(new Vector3()).setY(bounds.min.y),
    height,
    radius: Math.max((Math.hypot(size.x, size.z) / 2) * 1.15, height * 0.36, 0.0005),
  };
}

/** Ghosted ~5.5-stud (1.54 m) Roblox R15 character silhouette for scale comparison. */
function buildR15Avatar(fill: Material, edge: LineBasicMaterial): Group {
  const s = METRES_PER_STUD;
  const group = new Group();
  const addPart = (geometry: BufferGeometry, x: number, y: number, z: number) => {
    const mesh = new Mesh(geometry, fill);
    mesh.position.set(x, y, z);
    mesh.raycast = () => undefined;
    const outline = new LineSegments(new EdgesGeometry(geometry), edge);
    outline.raycast = () => undefined;
    mesh.add(outline);
    group.add(mesh);
  };
  // Feet on y = 0: legs 2 studs tall, torso 2 studs tall, head ~1.25 studs tall (~5.5 studs total).
  addPart(new BoxGeometry(0.95 * s, 2.0 * s, 0.95 * s), -0.52 * s, 1.0 * s, 0);
  addPart(new BoxGeometry(0.95 * s, 2.0 * s, 0.95 * s), 0.52 * s, 1.0 * s, 0);
  addPart(new BoxGeometry(2.0 * s, 2.0 * s, 1.0 * s), 0, 3.05 * s, 0);
  addPart(new BoxGeometry(0.95 * s, 1.95 * s, 0.95 * s), -1.52 * s, 3.02 * s, 0);
  addPart(new BoxGeometry(0.95 * s, 1.95 * s, 0.95 * s), 1.52 * s, 3.02 * s, 0);
  addPart(new CylinderGeometry(0.62 * s, 0.62 * s, 1.2 * s, 16), 0, 4.72 * s, 0);
  group.visible = false;
  return group;
}

/** 1-stud (0.28 m) floor grid split into 1-stud minor lines and 4-stud/axis major lines. */
function studGridGeometries(radius: number): {
  readonly minor: BufferGeometry;
  readonly major: BufferGeometry;
} {
  const studs = Math.max(6, Math.min(40, Math.ceil((radius * 1.45) / METRES_PER_STUD)));
  const span = studs * METRES_PER_STUD;
  const minor: number[] = [];
  const major: number[] = [];
  for (let i = -studs; i <= studs; i += 1) {
    const offset = i * METRES_PER_STUD;
    const bucket = i % 4 === 0 ? major : minor;
    bucket.push(-span, 0, offset, span, 0, offset);
    bucket.push(offset, 0, -span, offset, 0, span);
  }
  return {
    minor: new BufferGeometry().setAttribute("position", new Float32BufferAttribute(minor, 3)),
    major: new BufferGeometry().setAttribute("position", new Float32BufferAttribute(major, 3)),
  };
}

function disposeGroupGeometries(group: Group) {
  // oxlint-disable-next-line unicorn/no-useless-spread -- the loop removes children while it iterates.
  for (const child of [...group.children]) {
    child.traverse((node) => {
      if (node instanceof Mesh || node instanceof LineSegments) node.geometry.dispose();
    });
    group.remove(child);
  }
}

function sampleWorldPoints(meshes: ReadonlyArray<Mesh>, limit = 480): Vector3[] {
  const total = meshes.reduce(
    (sum, mesh) => sum + (mesh.geometry.getAttribute("position")?.count ?? 0),
    0,
  );
  const stride = Math.max(1, Math.floor(total / limit));
  const points: Vector3[] = [];
  const temp = new Vector3();
  for (const mesh of meshes) {
    const pos = mesh.geometry.getAttribute("position");
    if (!pos) continue;
    for (let i = 0; i < pos.count; i += stride) {
      temp.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
      points.push(temp.clone());
    }
  }
  return points;
}

export function createViewer(
  canvas: HTMLCanvasElement,
  on: {
    readonly pick: (part: string | null) => void;
    readonly hover: (part: string | null) => void;
    readonly frame: (anchors: Anchors | null) => void;
  },
): ModelViewer {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio || 1, 2));
  const scene = new Scene();
  const lights = addLights(renderer, scene);
  lights.use("studio");
  lights.key.castShadow = true;
  lights.key.shadow.mapSize.set(1024, 1024);
  lights.key.shadow.radius = 6;
  lights.key.shadow.normalBias = 0.002;

  const camera = new PerspectiveCamera(28, 1, 0.01, 1000);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.12;

  const clay = new MeshStandardMaterial({ color: 0xb9b6b0, roughness: 0.85 });
  const wireFill = new MeshStandardMaterial({
    color: 0x8d8f94,
    roughness: 1,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });
  const wire = new LineBasicMaterial({ transparent: true, opacity: 0.9 });
  const overlay = (opacity: number) =>
    new MeshBasicMaterial({
      transparent: true,
      opacity,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
  const pickedTint = overlay(0.5);
  const hoverTint = overlay(0.2);
  const avatarFill = new MeshStandardMaterial({
    color: 0x9ca3af,
    roughness: 0.9,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  });
  const avatarEdge = new LineBasicMaterial({ transparent: true, opacity: 0.55 });
  const collisionFill = new MeshBasicMaterial({
    color: 0x22d3ee,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
  });
  const collisionEdge = new LineBasicMaterial({
    color: 0x22d3ee,
    transparent: true,
    opacity: 0.95,
  });
  const collisionXray = new LineBasicMaterial({
    color: 0x22d3ee,
    transparent: true,
    opacity: 0.28,
    depthTest: false,
    depthWrite: false,
  });
  const studGridMinorMat = new LineBasicMaterial({ transparent: true, opacity: 0.48 });
  const studGridMajorMat = new LineBasicMaterial({ transparent: true, opacity: 0.85 });
  const faint = new LineBasicMaterial({ transparent: true, opacity: 0.3 });
  const strong = new LineBasicMaterial({ transparent: true, opacity: 0.92 });
  const ground = new ShadowMaterial({ opacity: 0.22 });

  const table = new Group();
  const ticks = new LineSegments(tickGeometry(), faint);
  const doneTicks = new LineSegments(ticks.geometry.clone(), strong);
  doneTicks.geometry.setDrawRange(0, 0);
  const ring = new LineSegments(circleGeometry(), faint);
  const floor = new Mesh(new CircleGeometry(1, 96).rotateX(-Math.PI / 2), ground);
  floor.receiveShadow = true;
  table.add(ticks, doneTicks, ring, floor);
  const initialGrid = studGridGeometries(1);
  const studGridMinor = new LineSegments(initialGrid.minor, studGridMinorMat);
  const studGridMajor = new LineSegments(initialGrid.major, studGridMajorMat);
  studGridMinor.raycast = () => undefined;
  studGridMajor.raycast = () => undefined;
  const studGrid = new Group();
  studGrid.add(studGridMinor, studGridMajor);
  studGrid.visible = false;
  const avatar = buildR15Avatar(avatarFill, avatarEdge);
  const collisionGroup = new Group();
  const ruler = new LineSegments(
    new BufferGeometry().setAttribute(
      "position",
      new Float32BufferAttribute(
        [0, 0, 0, 0, 1, 0, -0.03, 0, 0, 0.03, 0, 0, -0.03, 1, 0, 0.03, 1, 0],
        3,
      ),
    ),
    faint,
  );
  scene.add(table, studGrid, avatar, collisionGroup, ruler);

  interface Slot {
    readonly holder: Group;
    asset: ModelAsset | null;
    readonly originals: Map<Mesh, Material | Material[]>;
    readonly lines: LineSegments[];
  }
  const slot = (): Slot => ({ holder: new Group(), asset: null, originals: new Map(), lines: [] });
  const main = slot();
  const beside = slot();
  scene.add(main.holder, beside.holder);

  let picked: ReadonlyArray<string> = [];
  let hovered: string | null = null;
  let tints: Mesh[] = [];
  let shading: Shading = "textured";
  let currentLight: Light = "studio";
  let showAvatar = false;
  let showStudGrid = false;
  let collisionMode: CollisionPreview = "off";
  let split = 0.5;
  let progress: number | null = null;
  let framed: Vector3 | null = null;
  let frame = 0;
  let disposed = false;
  // The turntable's middle on the ground, its radius and the model's height.
  const middle = new Vector3();
  let radius = 1;
  let height = 0.9;

  const toCanvas = (point: Vector3): Point => {
    const { x, y } = point.clone().project(camera);
    return { x: ((x + 1) / 2) * canvas.clientWidth, y: ((1 - y) / 2) * canvas.clientHeight };
  };

  const draw = () => {
    frame = 0;
    if (disposed) return;
    const moving = controls.update();
    const { width, height: tall } = renderer.getSize(new Vector2());
    if (width === 0 || tall === 0) return;

    // The ruler stands at the right edge of the turntable, whichever way it is turned.
    const right = new Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
    ruler.position.copy(middle).addScaledVector(right, radius * 1.04);
    ruler.rotation.y = Math.atan2(-right.z, right.x);
    ruler.scale.set(radius, height, radius);
    ruler.visible = main.asset !== null && beside.asset === null;

    main.holder.visible = true;
    beside.holder.visible = false;
    if (beside.asset) {
      const edge = Math.round(width * split);
      renderer.setScissorTest(true);
      renderer.setScissor(0, 0, edge, tall);
      renderer.render(scene, camera);
      main.holder.visible = false;
      beside.holder.visible = true;
      renderer.setScissor(edge, 0, width - edge, tall);
    } else renderer.setScissorTest(false);
    renderer.render(scene, camera);

    if (ruler.visible) {
      const front = camera.position.clone().sub(middle).setY(0).normalize();
      on.frame({
        height: toCanvas(ruler.position.clone().setY(middle.y + height / 2)),
        base: toCanvas(middle.clone().addScaledVector(front, radius * 1.12)),
      });
    } else on.frame(null);
    if (moving) request();
  };
  // Draws only when something changed, so an open panel costs nothing while it is still.
  const request = () => {
    if (frame === 0 && !disposed) frame = requestAnimationFrame(draw);
  };
  controls.addEventListener("change", request);

  const resize = () => {
    const { clientWidth, clientHeight } = canvas;
    if (clientWidth === 0 || clientHeight === 0) return;
    renderer.setSize(clientWidth, clientHeight, false);
    const { aspect } = camera;
    camera.aspect = clientWidth / clientHeight;
    camera.updateProjectionMatrix();
    // A narrower panel would cut the sides off, so step back by as much.
    const before = Math.min(1, aspect);
    const after = Math.min(1, camera.aspect);
    if (framed && before !== after)
      camera.position
        .sub(controls.target)
        .multiplyScalar(before / after)
        .add(controls.target);
    request();
  };
  const observer = new ResizeObserver(resize);

  const clearLines = (target: Slot) => {
    for (const line of target.lines.splice(0)) {
      line.removeFromParent();
      line.geometry.dispose();
    }
  };
  const paint = (target: Slot) => {
    clearLines(target);
    for (const [mesh, original] of target.originals) {
      mesh.material = shading === "textured" ? original : shading === "clay" ? clay : wireFill;
      if (shading !== "wireframe") continue;
      const line = new LineSegments(new WireframeGeometry(mesh.geometry), wire);
      line.raycast = () => undefined;
      mesh.add(line);
      target.lines.push(line);
    }
  };
  const paintCollisions = () => {
    disposeGroupGeometries(collisionGroup);
    if (collisionMode === "off" || !main.asset || beside.asset) return;
    const hex = collisionMode === "hull" ? 0x34d399 : 0x22d3ee;
    collisionFill.color.setHex(hex);
    collisionEdge.color.setHex(hex);
    collisionXray.color.setHex(hex);
    main.holder.updateMatrixWorld(true);
    const byPart = new Map<string, Mesh[]>();
    for (const mesh of main.originals.keys()) {
      const name = partOf(mesh);
      const list = byPart.get(name);
      if (list) list.push(mesh);
      else byPart.set(name, [mesh]);
    }
    for (const meshes of byPart.values()) {
      const box = new Box3();
      for (const mesh of meshes) box.expandByObject(mesh);
      if (box.isEmpty()) continue;
      let geometry: BufferGeometry | null = null;
      if (collisionMode === "hull") {
        const points = sampleWorldPoints(meshes);
        if (points.length >= 4) {
          try {
            geometry = new ConvexGeometry(points);
          } catch {
            geometry = null;
          }
        }
      }
      if (!geometry) {
        const size = box.getSize(new Vector3());
        const center = box.getCenter(new Vector3());
        geometry = new BoxGeometry(
          Math.max(size.x, 0.002),
          Math.max(size.y, 0.002),
          Math.max(size.z, 0.002),
        );
        geometry.translate(center.x, center.y, center.z);
      }
      const edges = new EdgesGeometry(geometry);
      const shell = new Mesh(geometry, collisionFill);
      shell.raycast = () => undefined;
      const outline = new LineSegments(edges, collisionEdge);
      outline.raycast = () => undefined;
      const xray = new LineSegments(edges.clone(), collisionXray);
      xray.raycast = () => undefined;
      collisionGroup.add(shell, outline, xray);
    }
  };
  const paintTints = () => {
    for (const tint of tints) tint.removeFromParent();
    tints = [];
    if (beside.asset) return;
    for (const mesh of main.originals.keys()) {
      const part = partOf(mesh);
      const material = picked.includes(part) ? pickedTint : part === hovered ? hoverTint : null;
      if (!material) continue;
      const tint = new Mesh(mesh.geometry, material);
      tint.raycast = () => undefined;
      mesh.add(tint);
      tints.push(tint);
    }
  };
  const put = (target: Slot, asset: ModelAsset | null) => {
    if (target.asset === asset) return;
    clearLines(target);
    target.originals.clear();
    target.holder.clear();
    target.asset = asset;
    if (!asset) return;
    // A copy of the tree that shares its geometry: the asset itself is still exported and slimmed.
    const shown = asset.root.clone(true);
    target.holder.add(shown);
    for (const mesh of meshesOf(shown)) {
      mesh.castShadow = mesh.receiveShadow = true;
      target.originals.set(mesh, mesh.material);
    }
    paint(target);
  };

  const measureTable = () => {
    if (main.asset) {
      const place = tableFor(main.asset.root);
      middle.copy(place.middle);
      ({ height, radius } = place);
    } else {
      middle.set(0, 0, 0);
      radius = 1;
      height = 0.9;
    }
    table.position.copy(middle);
    table.scale.setScalar(radius);
    const nextGrid = studGridGeometries(radius);
    studGridMinor.geometry.dispose();
    studGridMajor.geometry.dispose();
    studGridMinor.geometry = nextGrid.minor;
    studGridMajor.geometry = nextGrid.major;
    studGrid.position.set(middle.x, middle.y - 0.001, middle.z);
    studGrid.visible = showStudGrid;
    // Stand the ghosted R15 avatar cleanly beside the turntable edge on the same ground plane.
    avatar.position.set(middle.x - Math.max(radius * 1.18, 0.55) - 0.35, middle.y, middle.z);
    avatar.visible = showAvatar && main.asset !== null && beside.asset === null;
    // Just under the model, or the two flicker where they touch.
    floor.position.y = -0.002;
    lights.place(middle.clone().setY(middle.y + height / 2), Math.hypot(radius, height / 2));
  };
  const resetView = () => {
    const center = middle.clone().setY(middle.y + height * 0.46);
    // Low, wide models need room beside the turntable for the ruler and its label.
    const reach = Math.max(Math.hypot(radius * 1.12, height / 2), radius * 1.46);
    const distance = aim(camera, center, reach, HOME);
    controls.minDistance = reach * 0.4;
    controls.maxDistance = distance * 5;
    controls.target.copy(center);
    controls.update();
    request();
  };

  const partAt = (event: PointerEvent): string | null => {
    if (!main.asset || beside.asset) return null;
    const box = canvas.getBoundingClientRect();
    const raycaster = new Raycaster();
    raycaster.setFromCamera(
      new Vector2(
        ((event.clientX - box.left) / box.width) * 2 - 1,
        1 - ((event.clientY - box.top) / box.height) * 2,
      ),
      camera,
    );
    const hit = raycaster.intersectObjects([...main.originals.keys()], false)[0];
    return hit ? partOf(hit.object) : null;
  };
  const hover = (part: string | null) => {
    if (part === hovered) return;
    hovered = part;
    paintTints();
    on.hover(part);
    request();
  };
  let pressed: Point | null = null;
  const onDown = (event: PointerEvent) => {
    pressed = event.button === 0 ? { x: event.clientX, y: event.clientY } : null;
    hover(null);
  };
  const onMove = (event: PointerEvent) => {
    if (event.buttons === 0 && event.pointerType === "mouse") hover(partAt(event));
  };
  const onLeave = () => hover(null);
  const onUp = (event: PointerEvent) => {
    const start = pressed;
    pressed = null;
    if (!start || !main.asset || beside.asset) return;
    if (Math.hypot(event.clientX - start.x, event.clientY - start.y) <= CLICK_SLOP_PX)
      on.pick(partAt(event));
  };
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerleave", onLeave);
  canvas.addEventListener("pointerup", onUp);

  measureTable();
  observer.observe(canvas);
  resize();
  resetView();

  return {
    setAssets(nextMain, nextBeside) {
      const had = main.asset !== null;
      put(main, nextMain);
      put(beside, nextBeside);
      hovered = null;
      paintTints();
      measureTable();
      paintCollisions();
      if (nextMain) {
        // Versions of one model keep the angle; a different model gets a fresh one.
        const size = new Vector3(...nextMain.stats.size);
        if (!framed || framed.distanceTo(size) > framed.length() * 0.35) resetView();
        framed = size;
      } else if (had) {
        framed = null;
        resetView();
      }
      request();
    },
    setProgress(next) {
      progress = next;
      const count = progress === null ? 0 : Math.round(TICKS * Math.min(1, Math.max(0, progress)));
      doneTicks.geometry.setDrawRange(0, count * 2);
      request();
    },
    setPicked(parts) {
      picked = parts;
      paintTints();
      request();
    },
    setShading(next) {
      shading = next;
      paint(main);
      paint(beside);
      request();
    },
    setLight(light) {
      currentLight = light;
      lights.use(light);
      request();
    },
    setSplit(next) {
      split = next;
      request();
    },
    setAvatar(visible) {
      showAvatar = visible;
      avatar.visible = showAvatar && main.asset !== null && beside.asset === null;
      request();
    },
    setStudGrid(visible) {
      showStudGrid = visible;
      studGrid.visible = showStudGrid;
      request();
    },
    setCollision(mode) {
      collisionMode = mode;
      paintCollisions();
      request();
    },
    setColors({ ink, accent }) {
      const inkColor = new Color(ink);
      const rawAccent = new Color(accent);
      const inkLuma = 0.299 * inkColor.r + 0.587 * inkColor.g + 0.114 * inkColor.b;
      const accentLuma = 0.299 * rawAccent.r + 0.587 * rawAccent.g + 0.114 * rawAccent.b;
      // On dark themes with a very dark --primary, keep wireframes and highlights readable.
      const visibleAccent = inkLuma > 0.5 && accentLuma < 0.25 ? new Color(0x38bdf8) : rawAccent;
      faint.color.copy(inkColor);
      studGridMinorMat.color.copy(inkColor);
      studGridMajorMat.color.copy(inkColor);
      avatarEdge.color.copy(inkColor);
      strong.color.copy(visibleAccent);
      for (const material of [wire, pickedTint, hoverTint]) material.color.copy(visibleAccent);
      request();
    },
    async capturePng(size = 1024) {
      if (!main.asset) throw new Error("No model is open to render.");
      const shotCanvas = document.createElement("canvas");
      shotCanvas.width = shotCanvas.height = size;
      const shotRenderer = new WebGLRenderer({
        canvas: shotCanvas,
        antialias: true,
        alpha: true,
        preserveDrawingBuffer: true,
      });
      shotRenderer.toneMapping = ACESFilmicToneMapping;
      shotRenderer.setClearColor(0x000000, 0);
      const shotScene = new Scene();
      const shotLights = addLights(shotRenderer, shotScene);
      try {
        shotLights.use(currentLight);
        const root = main.asset.root.clone(true);
        shotScene.add(root);
        const place = tableFor(root);
        shotLights.place(
          place.middle.clone().setY(place.middle.y + place.height / 2),
          Math.hypot(place.radius, place.height / 2),
        );
        // Preserve the user's exact orbit angle while fitting squarely into the icon frame.
        const direction = camera.position.clone().sub(controls.target);
        if (direction.lengthSq() < 1e-6) direction.copy(HOME);
        else direction.normalize();
        const bounds = new Box3().setFromObject(root);
        const boxCenter = bounds.getCenter(new Vector3());
        const reach = Math.max(bounds.getSize(new Vector3()).length() / 2, 0.001);
        const shotCamera = new PerspectiveCamera(28, 1);
        aim(shotCamera, boxCenter, reach * 1.08, direction);
        shotRenderer.render(shotScene, shotCamera);
        const blob = await new Promise<Blob | null>((resolve) =>
          shotCanvas.toBlob(resolve, "image/png"),
        );
        if (!blob) throw new Error("The PNG image could not be created.");
        return blob;
      } finally {
        shotLights.dispose();
        shotRenderer.dispose();
        shotRenderer.forceContextLoss();
      }
    },
    resetView,
    dispose() {
      disposed = true;
      if (frame !== 0) cancelAnimationFrame(frame);
      observer.disconnect();
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerleave", onLeave);
      canvas.removeEventListener("pointerup", onUp);
      put(main, null);
      put(beside, null);
      disposeGroupGeometries(avatar);
      disposeGroupGeometries(collisionGroup);
      controls.dispose();
      for (const lines of [ticks, doneTicks, ring, studGridMinor, studGridMajor, ruler, floor])
        lines.geometry.dispose();
      for (const material of [
        clay,
        wireFill,
        wire,
        pickedTint,
        hoverTint,
        avatarFill,
        avatarEdge,
        collisionFill,
        collisionEdge,
        collisionXray,
        studGridMinorMat,
        studGridMajorMat,
        faint,
        strong,
        ground,
      ])
        material.dispose();
      lights.dispose();
      renderer.dispose();
    },
  };
}
