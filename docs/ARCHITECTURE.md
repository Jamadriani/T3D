# How it works

## Where things are

| Folder | Holds |
| --- | --- |
| `overlay/apps/web/src/models3d` | The tab: library, turntable controls, prompts, following a build |
| `overlay/apps/web/src/models3d/tools/build.py` | The Blender script that builds, checks and exports a version |
| `overlay/apps/web/src/models3d/tools/build_code.mjs` | The Node.js script that does the same for models written in Three.js code |
| `overlay/apps/web/src/models3d/skills/` | The built-in modeling guides, as Markdown |
| `overlay/packages/client-runtime/src/models3d` | Everything that needs three.js: loading, viewing, slimming, exporting |
| `t3code.patch` | Adds the right-panel tab, passes 3D requests in other chats through `systemBridge.ts` and hides the text it adds |

three.js is a dependency of `client-runtime` only, which is why the 3D code lives there. It loads with the first model, not with the app.

## Files on disk

```text
~/3d-models/
  tools/build.py
  tools/build_code.mjs  with the copy of three.js it needs in tools/three/
  tools/skills/*.md     the active skills, written before each run
  models/<name>-<id>/
    model.json          name, thread and versions, written by the panel
    v1/
      model.py          the model as a script, written by the agent (model.mjs in Code mode)
      model.glb         what the panel shows
      model.fbx
      preview.png       four renders the agent checks
      build.json        counts the builds, written last by build.py
      status.json       the agent's report, written when it is finished
      picture.txt       the thumbnail
      roblox.json       the agent's report after sending it to Roblox Studio
```

The example and slimmed versions use a self-contained `model.gltf` because the panel writes them through T3 Code's text API. The example includes a script. Slimmed versions refer back to their source. Only successful Blender FBX exports produce `model.fbx`.

## A build

1. The panel saves a version as running and sends a brief to a thread of the `3d-models` project.
2. The agent writes `model.py` and runs `build.py` with Blender. It looks at `preview.png`, improves the script and builds again.
3. While the panel is mounted it checks active folders roughly every two seconds, including models in the background. A higher number in `build.json` puts the new try on the turntable. Reopening the panel resumes polling.
4. A successful `status.json` and a build finish the version. If the turn ends normally without a report, the panel waits 15 seconds and uses the last build if one exists. Failed or interrupted turns report an error.

In Code mode the agent writes `model.mjs` instead and runs `build_code.mjs` with Node.js. The rest is the same, but there is no FBX.

A change copies the script of the version it starts from. When that version was slimmed, the panel slims the result the same way.

## Requests in other chats

`t3code.patch` wraps the call that starts a turn. `systemBridge.ts` checks the message for 3D modeling words. If none match, the message goes through unchanged. Otherwise it writes the build script and active skills to `3d-models` and appends a `<t3_3d_studio_assist>` block with their paths and a folder for the result. MCP presets are never included. If any step fails or takes longer than four seconds, the original message is sent as it is.

`assistTag.ts` removes the block when the chat draws your message. The library finds the finished model the next time it loads. Each part has its own switch under **Settings > System-wide 3D Studio**.

## Into Roblox Studio

The panel sends a brief to an agent with Roblox Studio tools. The agent follows the `rbx-import-asset` guide and reports the asset ID in `roblox.json`. The panel saves that ID with the version even if insertion failed, and checks the previous report before clearing it for a retry. A success report without an ID blocks another upload until the ID is supplied. If the agent never wrote a report, the panel cannot verify an upload.

## Which agent runs

The panel prefers your saved selection, then the model thread's selection, then the project default and T3 Code's available providers. It skips disabled and unavailable instances. Your pick is stored in the browser per connected environment. Switching provider instances starts a new thread. Changing models or effort on the same instance reuses the thread. New threads have access to the version files, but earlier chat messages and reference pictures stay in the original thread.
