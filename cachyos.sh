#!/bin/sh
# Builds this fork's Yogurt on CachyOS (or any Arch) into app/dist/Yogurt-linux-x86_64.AppImage.
#
#   first time:  git clone -b claude-provider-0.3.124 https://github.com/nidiodolfini/yogurt.git ~/yogurt && sh ~/yogurt/cachyos.sh
#   afterwards:  git -C ~/yogurt pull && sh ~/yogurt/cachyos.sh
#
# Clone into a path with no spaces: Electron's sandbox can't start from one (docs/building.md).
# The first build takes a while: it compiles whisper.cpp and the Rust helpers. Later ones skip what hasn't changed.
set -e
cd "$(dirname "$0")"

# docs/building.md's Ubuntu packages under Arch's names. rustup, not rust: each helper pins its own Rust
# (rust-toolchain.toml), and pacman asks before swapping a rust already installed. shaderc has glslc; fuse2 runs the AppImage.
sudo pacman -S --needed base-devel git cmake nodejs npm rustup libpulse vulkan-headers vulkan-icd-loader shaderc spirv-headers fuse2

pnpm="npx --yes pnpm@10.7.0"
$pnpm install --frozen-lockfile
$pnpm -C app build
# yogurtPreview: this build never updates itself, so the official release doesn't replace the fork
$pnpm -C app exec electron-builder --linux --publish never -c.extraMetadata.yogurtPreview=true

chmod +x app/dist/Yogurt-linux-x86_64.AppImage
echo "Built. Open it with: $PWD/app/dist/Yogurt-linux-x86_64.AppImage"
