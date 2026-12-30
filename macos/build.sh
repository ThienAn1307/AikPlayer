#!/bin/bash
# Tạo dist/AikPlayer-<phiên bản>-universal.dmg. Chỉ chạy được trên macOS có Xcode hoặc Command Line Tools.
set -euo pipefail
cd "$(dirname "$0")/.."
version=$(/usr/libexec/PlistBuddy -c 'Print CFBundleShortVersionString' macos/Info.plist)
tmp=$(mktemp -d); app="$tmp/dmg/AikPlayer.app"
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources" "$tmp/AikPlayer.iconset" dist

for arch in arm64 x86_64; do
  swiftc -O -swift-version 5 -target "$arch-apple-macos12.0" macos/App.swift macos/Updater.swift macos/main.swift -o "$tmp/$arch"
done
lipo -create "$tmp/arm64" "$tmp/x86_64" -output "$app/Contents/MacOS/AikPlayer"
strip -x "$app/Contents/MacOS/AikPlayer"
cp macos/Info.plist "$app/Contents/"
cp AikPlayer.html "$app/Contents/Resources/"
for size in 16 32 128 256 512; do
  sips -z $size $size build/icon.png --out "$tmp/AikPlayer.iconset/icon_${size}x${size}.png" >/dev/null
  sips -z $((size * 2)) $((size * 2)) build/icon.png --out "$tmp/AikPlayer.iconset/icon_${size}x${size}@2x.png" >/dev/null
done
iconutil -c icns "$tmp/AikPlayer.iconset" -o "$app/Contents/Resources/AikPlayer.icns"

# Chữ ký ad-hoc: máy Apple Silicon từ chối chạy app không có chữ ký nào
codesign --force --sign - "$app"
codesign --verify --strict "$app"
ln -s /Applications "$tmp/dmg/Applications"
hdiutil create -quiet -ov -fs HFS+ -format UDZO -volname "AikPlayer $version" -srcfolder "$tmp/dmg" "dist/AikPlayer-$version-universal.dmg"
ls -l dist/*.dmg
