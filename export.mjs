#!/usr/bin/env node
// Copies changes made in the T3 Code checkout back into overlay/ and t3code.patch.
// Usage: node export.mjs [folder]
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";

const here = import.meta.dirname;
const source = resolve(process.argv[2] ?? join(here, "t3code"));
const folders = ["apps/web/src/models3d", "packages/client-runtime/src/models3d"];
const patched = [
  "apps/web/src/components/RightPanelTabs.tsx",
  "apps/web/src/components/chat/RightPanelSurfaceContent.tsx",
  "apps/web/src/components/chat/TimelineUserMessageRow.tsx",
  "apps/web/src/rightPanelStore.ts",
  "apps/web/src/state/threads.ts",
];
const { t3code } = JSON.parse(readFileSync(join(here, "versions.json"), "utf8"));

function git(...args) {
  const result = spawnSync("git", args, { cwd: source, encoding: "utf8" });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(result.stderr || "Git failed.");
  return result.stdout;
}

if (!existsSync(join(source, ".git")) || git("rev-parse", "HEAD").trim() !== t3code.commit)
  throw new Error("Pass the T3 Code checkout at the commit in versions.json.");
const patch = git("diff", "--no-color", "--no-ext-diff", "--no-textconv", "--src-prefix=a/",
  "--dst-prefix=b/", "HEAD", "--", ...patched);
if (!patched.every((path) => patch.includes(`diff --git a/${path} b/${path}\n`)))
  throw new Error("Missing right-panel changes. Leaving the current overlay and patch in place.");

// Finish both copies before replacing any published files.
const staging = mkdtempSync(join(here, ".export-"));
const overlay = join(here, "overlay");
try {
  for (const folder of folders) {
    cpSync(join(source, folder), join(staging, "overlay", folder), {
      recursive: true,
      filter: (path) => !/^(?:__pycache__|node_modules|\.DS_Store)$|\.py[co]$/.test(basename(path)),
    });
  }
  writeFileSync(join(staging, "t3code.patch"), patch);
  const previous = join(staging, "previous");
  if (existsSync(overlay)) renameSync(overlay, previous);
  try {
    renameSync(join(staging, "overlay"), overlay);
    renameSync(join(staging, "t3code.patch"), join(here, "t3code.patch"));
  } catch (error) {
    if (existsSync(overlay)) renameSync(overlay, join(staging, "overlay"));
    if (existsSync(previous)) renameSync(previous, overlay);
    throw error;
  }
} finally {
  if (!existsSync(join(staging, "previous")) || !existsSync(join(staging, "t3code.patch")))
    rmSync(staging, { recursive: true, force: true });
}
console.log(`Updated overlay/ and t3code.patch from ${source}`);
