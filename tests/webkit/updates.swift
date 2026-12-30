// Cập nhật trong app, với GitHub giả là một thư mục trên máy.
import AppKit
import CryptoKit
import WebKit

private let base = FileManager.default.temporaryDirectory.appendingPathComponent("aik-cap-nhat-\(getpid())")
private let html = try! String(contentsOf: root.appendingPathComponent("QnAudio.html"), encoding: .utf8)

// Mỗi tên là một "GitHub" và một thư mục tải về riêng
@MainActor func fakeUpdater(_ name: String, app: String = "2.0.9") -> Updater {
    Updater(feed: base.appendingPathComponent("\(name)/github/latest.json"), folder: base.appendingPathComponent("\(name)/tai-ve"), shell: app)
}
private func publish(_ name: String, _ version: String, shell: String = "2.0.0", page: String? = nil, sha256: String? = nil, json: String? = nil) {
    let dir = base.appendingPathComponent("\(name)/github")
    try! FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    let page = Data((page ?? html.replacingOccurrences(of: "</body>", with: "<script>window.MARK = '\(version)'</script></body>")).utf8)
    let hash = SHA256.hash(data: page).map { String(format: "%02x", $0) }.joined()
    try! page.write(to: dir.appendingPathComponent("QnAudio.html"))
    try! Data((json ?? #"{"version":"\#(version)","shell":"\#(shell)","sha256":"\#(sha256 ?? hash)"}"#).utf8).write(to: dir.appendingPathComponent("latest.json"))
}
// Mở app lại từ đầu với bộ cập nhật này
@MainActor private func launch(_ updater: Updater) async -> Bool {
    _ = await js("window.OLD = true")
    delegate.updater = updater
    delegate.checked = false
    delegate.load()
    return await until("!window.OLD && document.readyState === 'complete' && typeof playIndex === 'function' && $('verText').textContent")
}
private let banner = "return JSON.stringify([$('update').hidden, $('updateText').textContent, $('updateGo').textContent, $('verText').textContent, $('osd').textContent, window.MARK])"
private func offered(_ version: String) -> String { "!$('update').hidden && $('updateText').textContent.includes('\(version)')" }
@MainActor private func quiet() async -> Bool {
    try? await Task.sleep(nanoseconds: 1_200_000_000)
    return await js("return $('update').hidden && !$('osd').textContent && window.MARK === undefined") as? Bool == true
}

@MainActor func testUpdates() async {
    defer { try? FileManager.default.removeItem(at: base) }

    publish("tot", "2.9.0")
    var ok = await launch(fakeUpdater("tot"))
    ok = await until(offered("2.9.0")) && ok
    report("Mở app thì được báo bản mới", ok, await js(banner) ?? "")
    _ = await js("setVolume(0.4); $('updateGo').click()")
    report("Bấm Cập nhật thì chạy bản mới, vẫn nhớ âm lượng",
           await until("window.MARK === '2.9.0' && $('verText').textContent === '2.9.0' && Math.abs(volume - 0.4) < 0.01"), await js(banner) ?? "")
    ok = await launch(fakeUpdater("tot"))
    report("Mở lại app vẫn là bản mới và không báo nữa", await js("await new Promise(r => setTimeout(r, 1200)); return window.MARK === '2.9.0' && $('update').hidden") as? Bool == true && ok, await js(banner) ?? "")
    delegate.application(NSApp, open: [fixtures.appendingPathComponent("that.mp3")])
    report("Bản mới vẫn mở được file từ Finder", await until("playlist.length === 1 && player.currentTime > 0.2"), await js(banner) ?? "")
    _ = await launch(fakeUpdater("tot", app: "2.10.0"))
    report("Cài .dmg mới hơn bản đã tải thì dùng bản trong .dmg", await quiet(), await js(banner) ?? "")

    publish("sai", "2.9.0", sha256: String(repeating: "0", count: 64))
    _ = await launch(fakeUpdater("sai")); _ = await until(offered("2.9.0")); _ = await js("$('updateGo').click()")
    ok = await until("/Chưa tải được/.test($('updateText').textContent)")
    let left = (try? FileManager.default.contentsOfDirectory(atPath: base.appendingPathComponent("sai/tai-ve").path)) ?? []
    report("Tải về sai nội dung thì không dùng", await js("return window.MARK === undefined") as? Bool == true && ok && left.isEmpty, "\(left) \(await js(banner) ?? "")")

    publish("hong-json", "2.9.0", json: "<html>")
    publish("ten-la", "../../x")
    for name in ["hong-json", "ten-la", "khong-co-mang"] {
        _ = await launch(fakeUpdater(name))
        let silent = await quiet()
        _ = await js("$('verCheck').click()")
        report("Không hỏi được bản mới (\(name)): im lặng, bấm tay thì báo", await until("/kết nối mạng/.test($('osd').textContent)") && silent, await js(banner) ?? "")
    }

    publish("hong", "2.9.0", page: "<!DOCTYPE html><script>hỏng(</script>")
    _ = await launch(fakeUpdater("hong")); _ = await until(offered("2.9.0")); _ = await js("window.OLD = true; $('updateGo').click()")
    report("Bản mới bị hỏng thì tự về bản cũ", await until("!window.OLD && typeof playIndex === 'function' && $('verText').textContent === '2.0.9'"), await js("return document.body.innerText.slice(0, 80)") ?? "")
    ok = await launch(fakeUpdater("hong"))
    let silent = await quiet()
    _ = await js("$('verCheck').click()")
    report("Không mời lại bản hỏng; bấm tay thì chỉ chỗ tải app", await until("$('updateGo').textContent === 'Tải bản mới' && !$('update').hidden") && silent && ok, await js(banner) ?? "")

    for (app, version, shell, want) in [("2.9.0", "2.10.0", "2.0.0", "Cập nhật"), ("2.10.0", "2.9.0", "2.0.0", ""), ("2.9.0", "2.9.0", "2.0.0", ""), ("2.9.0", "3.0.0", "3.0.0", "Tải bản mới")] {
        let name = "so-\(app)-\(version)"
        publish(name, version, shell: shell)
        _ = await launch(fakeUpdater(name, app: app))
        ok = want.isEmpty ? await quiet() : await until("\(offered(version)) && $('updateGo').textContent === '\(want)'")
        report("App \(app), bản mới nhất \(version), cần vỏ \(shell): \(want.isEmpty ? "không mời" : want)", ok, await js(banner) ?? "")
    }
}

// Chạy sau khi phát hành: vỏ cũ nhất còn được hỗ trợ cập nhật thật từ GitHub
@MainActor func testRealUpdate() async {
    defer { try? FileManager.default.removeItem(at: base) }
    let info = Bundle.main.infoDictionary!, version = info["CFBundleShortVersionString"] as! String, oldest = info["QnMinShell"] as! String
    guard Updater.newer(version, than: oldest) else { report("Bản \(version) cần cài lại app, không cập nhật trong app được", true); return }
    var found = false
    for _ in 0..<6 where !found {                       // GitHub có thể mất vài giây mới trỏ "latest" sang bản mới
        _ = await launch(Updater(folder: base.appendingPathComponent("that"), shell: oldest))
        found = await until(offered(version))
    }
    report("GitHub báo có bản \(version)", found, await js(banner) ?? "")
    _ = await js("window.OLD = true; $('updateGo').click()")
    report("Tải từ GitHub rồi chạy bản \(version)", await until("!window.OLD && typeof playIndex === 'function' && $('verText').textContent === '\(version)'"), await js(banner) ?? "")
}
