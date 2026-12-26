<p align="center"><img src="assets/icon.svg" width="72" height="72" alt=""></p>

<h1 align="center">T3dstudio</h1>

<p align="center">
  A 3D model studio inside T3 Code. Describe an object, your coding agent builds it,<br>
  then click a part and say what should change.
</p>

<p align="center">
  <a href="https://jamadriani.github.io/T3dstudio/">Website</a> ·
  <a href="#install">Install</a> ·
  <a href="docs/ARCHITECTURE.md">How it works</a> ·
  <a href="SECURITY.md">Security and privacy</a>
</p>

<table>
  <tr>
    <td width="33%"><img src="docs/images/library.webp" alt="The library, showing five models with their triangle counts"></td>
    <td width="33%"><img src="docs/images/part.webp" alt="A mushroom house on the turntable with its cap selected and measured"></td>
    <td width="33%"><img src="docs/images/export.webp" alt="The export menu, listing Roblox Studio, FBX, GLB, OBJ, STL, USDZ, PNG and video"></td>
  </tr>
  <tr>
    <td align="center">Every model you made</td>
    <td align="center">Click a part to change it</td>
    <td align="center">Take it anywhere</td>
  </tr>
</table>

> **Unofficial.** T3dstudio is a community project built on the T3 Code source code. It is not affiliated with, endorsed by or maintained by T3 Tools, Inc.

## Install

You need [T3 Code Desktop](https://t3.codes) **0.1.17** with a signed-in agent. The installer brings the rest.

**Windows**, in PowerShell:

```powershell
irm https://raw.githubusercontent.com/Jamadriani/T3dstudio/main/install.ps1 | iex
```

**macOS and Linux:**

```sh
curl -fsSL https://raw.githubusercontent.com/Jamadriani/T3dstudio/main/install.sh | sh
```

It downloads the T3 Code source, adds the studio and builds it in `T3dstudio` in your home folder. Expect about 10 minutes and 7 GB of disk space, because T3 Code is built from source.

Then switch it on. T3 Code asks you to approve a custom frontend yourself, so the installer can't do this step:

1. In T3 Code Desktop, open **View > Use Custom Frontend**. On Windows and Linux, tap <kbd>Alt</kbd> to show the menu.
2. Paste the folder the installer printed.
3. Choose **Trust and Use**.
4. Open the right panel in any thread and choose **3D Models**.

A custom frontend has the same access to your threads and files as T3 Code itself. Read [Security and privacy](SECURITY.md) first.

### Blender

[Blender](https://www.blender.org/download/) is needed for the default way of building, on the machine your agent runs on. Without it, turn on **Code** in the prompt box and the agent builds the model with Three.js instead.

### Update, move or remove

| To | Do this |
| --- | --- |
| Update | Run the install command again |
| Install somewhere else | Set `T3DSTUDIO_DIR` to a new folder first. Keep the path short on Windows |
| Go back to normal T3 Code | **View > Restore Bundled Frontend** |
| Remove it | Go back to normal T3 Code, then delete the `T3dstudio` folder. Your models stay in `3d-models` |

T3 Code updates itself, and a newer version may stop working with this build. If something breaks after an update, restore the bundled frontend and check here for a new release.

## What it does

**Build**

- Describe a model and attach pictures. The turntable shows each attempt as the agent improves it.
- Pick a style, from low-poly and voxel to realistic and anime, along with the agent and effort.
- Turn on **Interview** to answer a few questions before it starts, or **Code** to build without Blender.
- Queue several models, or build a matching set.

**Change**

- Click one or more parts and describe the change. Every change is a new version you can compare or fork.
- Recolor and slim a model instantly, without an agent.

**Check**

- Read real sizes in centimetres or Roblox studs, next to an R15 avatar if you want one.
- See triangle counts, a wireframe, a stud grid and collision previews. Parts over Roblox's 20,000 triangle limit get a warning.

**Take it with you**

- Export FBX, GLB, OBJ, STL and USDZ, transparent PNG icons, a turntable video or the model's code.
- Send it straight into an open Roblox Studio place.

**Skills and MCP**

- 31 modeling guides are built in, for Blender, Roblox, characters, foliage, 3D printing and more. Switch them on and off, or write your own.
- Presets tell the agent how to use Roblox Studio, Unreal, Unity, Godot and other MCP servers you already connected.

### It also helps in your other chats

When a message in any chat looks like a request for a 3D model, T3dstudio adds its skills, build script and save location to the end of it, so the result lands in your library. Your own words take priority, and the added text is hidden from your message bubble. To stop this, open **3D Models > Settings > System-wide 3D Studio** and choose **Turn all off**.

### Before you send to Roblox

**Export > Roblox Studio** needs Studio open with its MCP server connected to your agent. It uploads a **permanent** asset to your account and inserts it into the open place. Stopping halfway can't undo an upload. If a send stops without a report, check your account before you try again.

## Tested on

Windows 10 with T3 Code Desktop 0.1.17, Node.js 24.24 and 26.14, and Blender 5.2. The macOS and Linux installer is new and hasn't been run on those systems yet. [Tell us how it goes](https://github.com/Jamadriani/T3dstudio/issues).

## Work on it

With Git and Node.js 24 or newer:

```sh
git clone https://github.com/Jamadriani/T3dstudio.git
cd T3dstudio
node setup.mjs
```

Edit the files inside `t3code/`, then copy your changes back with `node export.mjs`. Do that before you run setup again, because setup overwrites the files in `overlay/`. Run the tests from `t3code/apps/web` and `t3code/packages/client-runtime`:

```sh
node ../../node_modules/vite-plus/bin/vp test run src/models3d
```

To move to another T3 Code version, export your edits, change the commit and version in `versions.json` and run setup. If the patch no longer applies, copy `overlay/` into the new checkout, redo the edits from `t3code.patch` there and export again.

## Credits

The idea, and parts of the code that talks to T3 Code, come from [t3-3d-studio](https://github.com/MateuszJuszczyk/t3-3d-studio) by Mateusz Juszczyk. Slimming uses [meshoptimizer](https://github.com/zeux/meshoptimizer) by Arseny Kapoulkine. The skills are adapted from eleven MIT-licensed collections listed in [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md).

T3dstudio is released under the [MIT License](LICENSE).
