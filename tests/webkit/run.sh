#!/bin/bash
# Test trong WKWebView thật. Chỉ chạy trên macOS.
set -euo pipefail
cd "$(dirname "$0")/../.."
app=$(mktemp -d)/Test.app
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources"
cp macos/Info.plist "$app/Contents/"
/usr/libexec/PlistBuddy -c 'Set CFBundleIdentifier io.github.thienan1307.qnaudio.test' "$app/Contents/Info.plist"
cp QnAudio.html "$app/Contents/Resources/"
swiftc -swift-version 5 -target "$(uname -m)-apple-macos12.0" macos/App.swift macos/Updater.swift tests/webkit/updates.swift tests/webkit/main.swift -o "$app/Contents/MacOS/QnAudio"
codesign --force --sign - "$app"
REPO="$PWD" exec "$app/Contents/MacOS/QnAudio"
