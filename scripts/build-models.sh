#!/usr/bin/env sh
# Rebuild public/models/*.glb from NASA 3D Resources (public domain,
# github.com/nasa/NASA-3D-Resources). The originals use Draco compression,
# whose decoder the app would have to fetch from a CDN; these copies use
# quantized meshes (KHR_mesh_quantization) and WebP textures instead, which
# three.js reads natively.
set -eu
base="https://raw.githubusercontent.com/nasa/NASA-3D-Resources/master/3D%20Models"
tmp="$(mktemp -d)"
curl -fsSL "$base/International%20Space%20Station%20%28ISS%29%20%28A%29/International%20Space%20Station%20%28ISS%29%20%28A%29.glb" -o "$tmp/iss.glb"
curl -fsSL "$base/Hubble%20Space%20Telescope%20%28A%29/Hubble%20Space%20Telescope%20%28A%29.glb" -o "$tmp/hubble.glb"
npx --yes @gltf-transform/cli optimize "$tmp/iss.glb" public/models/iss.glb --compress quantize --simplify false --texture-compress webp
npx --yes @gltf-transform/cli optimize "$tmp/hubble.glb" public/models/hubble.glb --compress quantize --simplify false --texture-compress webp --texture-size 1024
rm -rf "$tmp"
