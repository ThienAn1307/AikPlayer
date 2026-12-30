// Cập nhật trong app: chỉ thay trang AikPlayer.html, để ngoài file .app nên macOS không hỏi "Open Anyway" lại.
// Mỗi bản tải về là một file <phiên bản>.html trong Application Support/AikPlayer.
import AppKit
import CryptoKit

@MainActor
final class Updater {
    struct Latest: Decodable { let version, shell, sha256: String }     // shell: vỏ app thấp nhất chạy được trang này
    static let site = URL(string: "https://github.com/ThienAn1307/AikPlayer/releases/latest")!

    let feed: URL, folder: URL, shell: String
    private(set) var running: String                                    // phiên bản của trang đang dùng
    var report: (_ state: String, _ version: String?) -> Void = { _, _ in }
    private var needsNewApp = false
    private var busy = false

    init(feed: URL = Updater.site.appendingPathComponent("download/latest.json"),
         folder: URL = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("AikPlayer"),
         shell: String = Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "0") {
        self.feed = feed; self.folder = folder; self.shell = shell; running = shell
    }

    static func newer(_ a: String, than b: String) -> Bool { a.compare(b, options: .numeric) == .orderedDescending }

    private func file(_ version: String, _ kind: String = "html") -> URL { folder.appendingPathComponent("\(version).\(kind)") }
    private func exists(_ url: URL) -> Bool { FileManager.default.fileExists(atPath: url.path) }

    // Trang để nạp: bản tải về mới nhất nếu mới hơn bản nằm trong app, không thì bản trong app
    func page() -> URL {
        let names = (try? FileManager.default.contentsOfDirectory(atPath: folder.path)) ?? []
        let best = names.filter { $0.hasSuffix(".html") }.map { String($0.dropLast(5)) }
            .filter { Updater.newer($0, than: shell) }.max { Updater.newer($1, than: $0) }
        running = best ?? shell
        if let best = best { return file(best) }
        guard let page = Bundle.main.url(forResource: "AikPlayer", withExtension: "html") else {
            fatalError("Thiếu AikPlayer.html trong app")
        }
        return page
    }

    var usesDownload: Bool { running != shell }

    // Trang tải về không chạy được: bỏ nó và nhớ lại để không mời lần nữa
    func reject() {
        guard usesDownload else { return }
        try? FileManager.default.removeItem(at: file(running))
        try? Data().write(to: file(running, "bad"))
    }

    private func fetch(_ url: URL) async throws -> Data {
        var request = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 20)
        request.setValue("AikPlayer", forHTTPHeaderField: "User-Agent")
        let (data, response) = try await URLSession.shared.data(for: request)
        if let http = response as? HTTPURLResponse, http.statusCode != 200 { throw URLError(.badServerResponse) }
        guard data.count < 5 << 20 else { throw URLError(.dataLengthExceedsMaximum) }
        return data
    }

    private func fetchLatest() async throws -> Latest {
        let latest = try JSONDecoder().decode(Latest.self, from: try await fetch(feed))
        // Phiên bản thành tên file nên chỉ nhận số và dấu chấm
        guard latest.version.range(of: #"^\d+(\.\d+)*$"#, options: .regularExpression) != nil else { throw URLError(.cannotParseResponse) }
        return latest
    }

    // byHand: người dùng tự bấm kiểm tra thì luôn trả lời; tự kiểm tra lúc mở app thì chỉ lên tiếng khi có bản mới
    func check(byHand: Bool) async {
        guard !busy else { return }
        busy = true
        defer { busy = false }
        do {
            let latest = try await fetchLatest(), broken = exists(file(latest.version, "bad"))
            guard Updater.newer(latest.version, than: running) else { if byHand { report("none", nil) }; return }
            if broken && !byHand { return }
            needsNewApp = broken || Updater.newer(latest.shell, than: shell)
            report(needsNewApp ? "shell" : exists(file(latest.version)) ? "done" : "available", latest.version)
        } catch {
            if byHand { report("offline", nil) }
        }
    }

    func update() async {
        if needsNewApp { NSWorkspace.shared.open(Updater.site); return }
        guard !busy else { return }
        busy = true
        defer { busy = false }
        var version = ""
        do {
            let latest = try await fetchLatest()         // hỏi lại: có thể vừa có bản mới hơn từ lúc báo
            version = latest.version
            if Updater.newer(latest.shell, than: shell) { needsNewApp = true; report("shell", version); return }
            report("loading", version)
            let page = try await fetch(feed.deletingLastPathComponent().appendingPathComponent("AikPlayer.html"))
            let hash = SHA256.hash(data: page).map { String(format: "%02x", $0) }.joined()
            guard hash == latest.sha256.lowercased() else { throw URLError(.cannotDecodeContentData) }
            try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
            try page.write(to: file(version), options: .atomic)
            report("done", version)
        } catch {
            report("error", version.isEmpty ? "mới" : version)
        }
    }
}
