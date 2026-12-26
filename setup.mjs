#!/usr/bin/env node
// Downloads T3 Code at the pinned commit, adds 3D Models and builds it.
// Usage: node setup.mjs [folder]
// Run it again after pulling this repository: it updates the same checkout.
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { delimiter, dirname, join, resolve } from "node:path";

const here = import.meta.dirname;
const target = resolve(process.argv[2] ?? join(here, "t3code"));
const patch = join(here, "t3code.patch");
const { t3code } = JSON.parse(readFileSync(join(here, "versions.json"), "utf8"));
const windows = process.platform === "win32";

// Tools started below must find the Node.js running this file, even when it isn't installed.
const pathKey = Object.keys(process.env).find((key) => key.toUpperCase() === "PATH") ?? "PATH";
process.env[pathKey] = `${dirname(process.execPath)}${delimiter}${process.env[pathKey] ?? ""}`;
process.env.COREPACK_ENABLE_DOWNLOAD_PROMPT = "0";
process.env.T3CODE_WEB_SOURCEMAP ??= "0";

function stop(message) {
  console.error(`\n${message}`);
  process.exit(1);
}

function run(command, args, { cwd = target } = {}) {
  console.log(`> ${command === process.execPath ? "node" : command} ${args.join(" ")}`);
  const { status, error } = spawnSync(command, args, { cwd, stdio: "inherit" });
  if (error) stop(`${command} could not start: ${error.message}`);
  if (status !== 0) process.exit(status ?? 1);
}

const git = (...args) => run("git", args);
const quietGit = (...args) =>
  spawnSync("git", args, { cwd: target, encoding: "utf8", maxBuffer: 1 << 30 });
// On Windows these are .cmd files, which only a shell can start. Their arguments are fixed.
const commandFor = (command) =>
  windows && command !== "git" ? [process.env.ComSpec || "cmd.exe", "/d", "/c", command] : [command];
const has = (command) => {
  const [exe, ...args] = commandFor(command);
  return spawnSync(exe, [...args, "--version"], { stdio: "ignore" }).status === 0;
};

function fetchPinned() {
  git("fetch", "--depth", "1", "upstream", t3code.commit);
  git("reset", "-q", "--hard", "FETCH_HEAD");
}

// Before moving to another T3 Code version, keep whatever was edited inside the checkout.
function saveEdits(from) {
  git("add", "--all");
  const { status, stdout, stderr } = quietGit("diff", "--cached", "--binary", "HEAD");
  if (status !== 0) stop(`Could not save your edits: ${stderr}`);
  if (!stdout) return;
  const time = new Date().toISOString().slice(0, 19).replaceAll(":", "-");
  const file = join(here, `t3code-before-update-${from.slice(0, 8)}-${time}.patch`);
  writeFileSync(file, stdout);
  console.log(`Saved the previous checkout's changes to ${file}`);
}

const major = Number(process.versions.node.split(".")[0]);
if (major < 24) stop(`Node.js 24 or newer is needed. This is ${process.version}.`);
if (!has("git")) stop("Install Git first: https://git-scm.com");

if (existsSync(join(target, ".git"))) {
  const head = quietGit("rev-parse", "--verify", "--quiet", "HEAD").stdout?.trim();
  if (head !== t3code.commit) {
    if (quietGit("remote", "get-url", "upstream").stdout?.trim() !== t3code.repository)
      stop(`${target} was not created by this setup. Pass a new folder or move this one aside first.`);
    if (head) saveEdits(head);
    fetchPinned();
  }
} else {
  if (existsSync(target)) stop(`${target} exists and is not a T3 Code checkout. Pass another folder.`);
  mkdirSync(target, { recursive: true });
  git("init", "-q", "-b", "main");
  // T3 Code has paths longer than Windows allows by default.
  git("config", "core.longpaths", "true");
  git("config", "core.autocrlf", "false");
  git("remote", "add", "upstream", t3code.repository);
  fetchPinned();
}

// Reversing works only when the patch is already in.
if (quietGit("apply", "--ignore-space-change", "--check", "--reverse", patch).status !== 0) {
  // An earlier release may have left its own version of these files behind.
  if (quietGit("apply", "--ignore-space-change", "--check", patch).status !== 0) {
    const head = quietGit("rev-parse", "HEAD").stdout.trim();
    saveEdits(head);
    git("reset", "-q", "--hard", "HEAD");
  }
  git("apply", "--ignore-space-change", patch);
}
cpSync(join(here, "overlay"), target, { recursive: true });

const { packageManager } = JSON.parse(readFileSync(join(target, "package.json"), "utf8"));
const pnpm = has("pnpm")
  ? commandFor("pnpm")
  : has("corepack")
    ? [...commandFor("corepack"), "pnpm"]
    : has("npx")
      ? [...commandFor("npx"), "--yes", packageManager.split("+")[0]]
      : null;
if (!pnpm) stop("Install pnpm first: npm install -g pnpm");

run(pnpm[0], [...pnpm.slice(1), "install", "--frozen-lockfile"]);
run(process.execPath, [join(target, "node_modules/vite-plus/bin/vp"), "build"], {
  cwd: join(target, "apps/web"),
});

const dist = join(target, "apps", "web", "dist");
const clipboard = windows ? ["clip"] : process.platform === "darwin" ? ["pbcopy"] : ["wl-copy"];
const copied =
  process.stdout.isTTY &&
  spawnSync(clipboard[0], { input: dist, stdio: ["pipe", "ignore", "ignore"], timeout: 5000 })
    .status === 0;

console.log(`
Ready. Built for T3 Code ${t3code.version}:

  ${dist}

One step is left, because T3 Code asks you to approve a custom frontend yourself:

  1. In T3 Code Desktop, open View > Use Custom Frontend${windows ? " (tap Alt to show the menu)" : ""}
  2. Paste the folder above${copied ? ", which is already on your clipboard" : ""}
  3. Choose Trust and Use, then open 3D Models in a thread's right panel`);
