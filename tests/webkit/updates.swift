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
    let kept = FileManager.default.fileExists(atPath: base.appendingPathComponent("tot/tai-ve/2.9.0.ok").path)
    ok = await launch(fakeUpdater("tot")) && kept
    report("Mở lại app vẫn là bản mới và không báo nữa", await js("await new Promise(r => setTimeout(r, 1200)); return window.MARK === '2.9.0' && $('update').hidden") as? Bool == true && ok, await js(banner) ?? "")
    delegate.application(NSApp, open: [fixtures.appendingPathComponent("that.mp3")])
    report("Bản mới vẫn mở được file từ Finder", await until("playlist.length === 1 && player.currentTime > 0.2"), await js(banner) ?? "")
    _ = await launch(fakeUpdater("tot", app: "2.10.0"))
    report("Cài .dmg mới hơn bản đã tải thì dùng bản trong .dmg", await quiet(), await js(banner) ?? "")

    publish("sai", "2.9.0", sha256: String(repeating: "0", count: 64))
    _ = await launch(fakeUpdater("sai")); _ = await until(offered("2.9.0")); _ = await js("$('updateGo').click()")
    ok = await until("/không nguyên vẹn/.test($('updateText').textContent)")
    let left = (try? FileManager.default.contentsOfDirectory(atPath: base.appendingPathComponent("sai/tai-ve").path)) ?? []
    report("Tải về sai nội dung thì không dùng", await js("return window.MARK === undefined") as? Bool == true && ok && left.isEmpty, "\(left) \(await js(banner) ?? "")")

    publish("hong-json", "2.9.0", json: "<html>")
    publish("ten-la", "../../x")
    let noNetwork = Updater(feed: URL(string: "https://127.0.0.1:9/latest.json")!, folder: base.appendingPathComponent("mat-mang"), shell: "2.0.9")
    for (name, updater, words) in [("JSON hỏng", fakeUpdater("hong-json"), "GitHub chưa trả về đúng"), ("phiên bản lạ", fakeUpdater("ten-la"), "GitHub chưa trả về đúng"),
                                   ("mất mạng", noNetwork, "kết nối mạng")] {
        _ = await launch(updater)
        let silent = await quiet()
        _ = await js("$('verCheck').click()")
        report("Không hỏi được bản mới (\(name)): im lặng, bấm tay thì nói rõ lý do", await until("/\(words)/.test($('osd').textContent)") && silent, await js(banner) ?? "")
    }

    // Bấm tay đúng lúc lần tự kiểm tra còn dở: 10.255.255.1 không trả lời nên lần tự kiểm tra bị treo
    let slow = Updater(feed: URL(string: "https://10.255.255.1/latest.json")!, folder: base.appendingPathComponent("cham"), shell: "2.0.9", timeout: 4)
    _ = await launch(slow)
    _ = await js("$('verCheck').click()")
    let waiting = await until("/Đang kiểm tra/.test($('osd').textContent)")
    report("Bấm kiểm tra lúc đang tự kiểm tra: vẫn có trả lời", await until("/kết nối mạng/.test($('osd').textContent)") && waiting, await js(banner) ?? "")

    publish("hong", "2.9.0", page: "<!DOCTYPE html><script>hỏng(</script>")
    _ = await launch(fakeUpdater("hong")); _ = await until(offered("2.9.0")); _ = await js("window.OLD = true; $('updateGo').click()")
    report("Bản mới bị hỏng thì tự về bản cũ", await until("!window.OLD && typeof playIndex === 'function' && $('verText').textContent === '2.0.9'"), await js("return document.body.innerText.slice(0, 80)") ?? "")
    ok = await launch(fakeUpdater("hong"))
    let silent = await quiet()
    _ = await js("$('verCheck').click()")
    report("Không mời lại bản hỏng; bấm tay thì nói rõ", await until("/không chạy được trên máy này/.test($('updateText').textContent)") && silent && ok, await js(banner) ?? "")
    publish("hong", "2.9.0")
    _ = await js("$('updateGo').click()")
    report("Bản từng hỏng, bấm Thử lại khi đã sửa thì dùng được", await until("window.MARK === '2.9.0'"), await js(banner) ?? "")

    // Bản tải về đang ở trên đĩa mà không chạy được. proven: trước đó từng chạy tốt trên máy này
    for (name, proven) in [("chua-tung-chay", false), ("tung-chay", true), ("chet-luc-mo", false), ("dang-nap-do", false), ("dang-nap-do-2", true)] {
        let crash = name == "chet-luc-mo"
        let dir = base.appendingPathComponent("\(name)/tai-ve")
        try! FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        try! Data("<!DOCTYPE html><script>\(crash ? "for (;;);" : "hỏng(")</script>".utf8).write(to: dir.appendingPathComponent("2.9.0.html"))
        if proven { try! Data().write(to: dir.appendingPathComponent("2.9.0.ok")) }
        _ = await js("window.OLD = true")
        delegate.updater = fakeUpdater(name)
        delegate.load()
        if crash { kill(delegate.webView.value(forKey: "_webProcessIdentifier") as! pid_t, SIGKILL) }       // giết thật tiến trình của trang
        if name.hasPrefix("dang-nap-do") {      // máy chậm: hết giờ chờ khi trang còn đang nạp. Gọi cùng một lúc thì WebKit bỏ lần sau, app thật không bao giờ như vậy
            try? await Task.sleep(nanoseconds: 5_000_000)
            delegate.updater.reject(); delegate.load()
        }
        ok = await until("!window.OLD && typeof playIndex === 'function' && $('verText').textContent === '2.0.9'")
        let files = Set((try? FileManager.default.contentsOfDirectory(atPath: dir.path)) ?? [])
        report("Trang tải về không chạy (\(name)): về bản trong app\(proven ? ", không xoá bản từng chạy tốt" : "")",
               ok && files == (proven ? ["2.9.0.html", "2.9.0.ok"] : ["2.9.0.bad"]) && delegate.window.attachedSheet == nil && NSApp.modalWindow == nil, files)
    }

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
