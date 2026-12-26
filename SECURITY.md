# Security and privacy

## What you are trusting

A custom frontend runs with the same access as T3 Code itself. It can read your threads, reach your connected machines and start agents. Read the code before you install it, here or in any fork. `overlay/` and `t3code.patch` are everything this project adds.

## What it does with your data

- It has no server, account, analytics or telemetry of its own.
- Models, scripts and pictures stay in `3d-models` in your home folder, on the machine your agent runs on.
- Your prompts go to the agent you picked in T3 Code, the same way as any other thread.
- Sending to Roblox Studio uploads a permanent asset to your Roblox account. It asks first, unless you turn that off in Settings.

## What it changes in other chats

When a message in any T3 Code chat looks like a request for a 3D model, the panel adds instructions to the end of it: which skills to follow, how to run the build script and where to save the model. The chat hides that added text from your message bubble. To stop it, open **3D Models > Settings > System-wide 3D Studio** and choose **Turn all off**.

## What the installer does

`install.ps1` and `install.sh` clone this repository, download the official T3 Code source at the commit in `versions.json`, install its packages from its lockfile and build it. If Node.js 24 or newer is missing, they download the official release into the install folder and check it against a checksum in the script. On Windows, a missing Git is installed with winget. Nothing else on your system changes, apart from the package manager's shared download cache.

## Report a problem

Use [private vulnerability reporting](https://github.com/Jamadriani/T3dstudio/security/advisories/new) instead of a public issue.
