#!/bin/sh
# Installs or updates T3dstudio on macOS and Linux.
#   curl -fsSL https://raw.githubusercontent.com/Jamadriani/T3dstudio/main/install.sh | sh
# Set T3DSTUDIO_DIR to choose another folder.
set -eu

main() {
  repository=https://github.com/Jamadriani/T3dstudio.git
  node_version=26.14.0
  folder=${T3DSTUDIO_DIR:-$HOME/T3dstudio}

  stop() { printf '\n%s\n' "$1" >&2; exit 1; }
  has() { command -v "$1" >/dev/null 2>&1; }

  has git || stop "Install Git first: https://git-scm.com. On macOS, run: xcode-select --install"

  if [ -d "$folder/.git" ]; then
    echo "Updating $folder"
    git -C "$folder" pull --ff-only || stop "Could not update $folder. Local changes there may be in the way."
  elif [ -e "$folder" ]; then
    stop "$folder already exists and is not a T3dstudio install. Set T3DSTUDIO_DIR to another folder."
  else
    echo "Downloading T3dstudio to $folder"
    git clone --depth 1 "$repository" "$folder"
  fi

  # An installed Node.js 24 or newer is fine. Otherwise keep a private copy inside the folder.
  node=node
  major=0
  if has node; then major=$(node --version | sed 's/^v\([0-9]*\).*/\1/'); fi
  if [ "$major" -lt 24 ]; then
    case "$(uname -s)-$(uname -m)" in
      Darwin-arm64) target=darwin-arm64 hash=1c65aaa7d4f1a86e3448f09c536ea45f6e23e2ef472390eee080e9a8deb9a1fe ;;
      Darwin-x86_64) target=darwin-x64 hash=beb83702da2b17cef03a9b714ece776ccdc4cc424c21d6403e4f5d12d9a74ce8 ;;
      Linux-aarch64) target=linux-arm64 hash=206121672327663b8b41d73a3a72bd412f4e5d336aad55cbdb3abe4af06787c7 ;;
      Linux-x86_64) target=linux-x64 hash=a7fa9204c3f21869de0e3e6658ad8fbd119ade99de373d5791c3b72a7f34341c ;;
      *) stop "Install Node.js 24 or newer first: https://nodejs.org" ;;
    esac
    name=node-v$node_version-$target
    node=$folder/.tools/$name/bin/node
    if [ ! -x "$node" ]; then
      echo "Downloading Node.js $node_version for this folder only"
      mkdir -p "$folder/.tools"
      archive=$folder/.tools/$name.tar.gz
      curl -fsSL "https://nodejs.org/dist/v$node_version/$name.tar.gz" -o "$archive"
      if has sha256sum; then actual=$(sha256sum "$archive"); else actual=$(shasum -a 256 "$archive"); fi
      if [ "${actual%% *}" != "$hash" ]; then
        rm -f "$archive"
        stop "The Node.js download did not match its published checksum. Nothing was installed."
      fi
      tar -xzf "$archive" -C "$folder/.tools"
      rm -f "$archive"
    fi
  fi

  "$node" "$folder/setup.mjs" </dev/null
}

# Wrapped in a function so a download that is cut short runs nothing.
main
