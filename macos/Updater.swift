// Cập nhật trong app: chỉ thay trang QnAudio.html, để ngoài file .app nên macOS không hỏi "Open Anyway" lại.
// Mỗi bản tải về là một file <phiên bản>.html trong Application Support/QnAudio.
import AppKit
import CryptoKit

@MainActor
final class Updater {
    struct Latest: Decodable { let version, shell, sha256: String }     // shell: vỏ app thấp nhất chạy được trang này
    static let site = URL(string: "https://github.com/ThienAn1307/QnAudio/releases/latest")!

    let feed: URL, folder: URL, shell: String, timeout: TimeInterval
    private(set) var running: String                                    // phiên bản của trang đang dùng
    var report: (_ state: String, _ version: String?, _ reason: String?) -> Void = { _, _, _ in }
    private var needsNewApp = false
    private var busy = false
    private var byHand = false                                          // có người đang chờ câu trả lời
    private var rejected: Set<String> = []                              // nhớ cả trong bộ nhớ, phòng khi không ghi được đĩa

    init(feed: URL = Updater.site.appendingPathComponent("download/latest.json"),
         folder: URL = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("QnAudio"),
         shell: String = Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "0", timeout: TimeInterval = 20) {
        self.timeout = timeout; self.feed = feed; self.folder = folder; self.shell = shell; running = shell
    }

    static func newer(_ a: String, than b: String) -> Bool { a.compare(b, options: .numeric) == .orderedDescending }

    private func file(_ version: String, _ kind: String = "html") -> URL { folder.appendingPathComponent("\(version).\(kind)") }
    private func exists(_ url: URL) -> Bool { FileManager.default.fileExists(atPath: url.path) }

    private func isBad(_ version: String) -> Bool { rejected.contains(version) || exists(file(version, "bad")) }

    // Trang để nạp: bản tải về mới nhất nếu mới hơn bản nằm trong app, không thì bản trong app
    func page() -> URL {
        let names = (try? FileManager.default.contentsOfDirectory(atPath: folder.path)) ?? []
        let best = names.filter { $0.hasSuffix(".html") }.map { String($0.dropLast(5)) }
            .filter { Updater.newer($0, than: shell) && !isBad($0) }.max { Updater.newer($1, than: $0) }
        running = best ?? shell
        if let best = best { return file(best) }
        guard let page = Bundle.main.url(forResource: "QnAudio", withExtension: "html") else {
            fatalError("Thiếu QnAudio.html trong app")
        }
        return page
    }

    var usesDownload: Bool { running != shell }

    // Trang tải về đã chạy được trên máy này: lần sau có mở chậm cũng không coi là bản hỏng
    func accept() {
        if usesDownload && !exists(file(running, "ok")) { try? Data().write(to: file(running, "ok")) }
    }

    // Trang tải về không chạy được: bỏ nó và nhớ lại để không mời lần nữa. Bản từng chạy tốt thì chỉ bỏ qua trong lần mở này
    func reject() {
        guard usesDownload else { return }
        rejected.insert(running)
        if exists(file(running, "ok")) { return }
        try? FileManager.default.removeItem(at: file(running))
        try? Data().write(to: file(running, "bad"))
    }

    private func fetch(_ url: URL) async throws -> Data {
        var request = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: timeout)
        request.setValue("QnAudio", forHTTPHeaderField: "User-Agent")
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

    private func explain(_ error: Error) -> String {
        NSLog("QnAudio, cập nhật: %@", String(describing: error))
        switch (error as? URLError)?.code {
        case .cannotDecodeContentData?: return "File tải về không nguyên vẹn, hãy thử lại."
        case .badServerResponse?, .cannotParseResponse?, .dataLengthExceedsMaximum?: return "GitHub chưa trả về đúng bản mới, hãy thử lại sau."
        case .some: return "Hãy xem lại kết nối mạng."
        case nil: return error is DecodingError ? "GitHub chưa trả về đúng bản mới, hãy thử lại sau." : error.localizedDescription
        }
    }

    // Người dùng tự bấm thì luôn trả lời, kể cả khi lần tự kiểm tra còn dở; tự kiểm tra thì chỉ lên tiếng khi có bản mới
    func check(byHand hand: Bool) async {
        if hand { byHand = true; report("checking", nil, nil) }
        guard !busy else { return }
        busy = true
        defer { busy = false; byHand = false }
        do {
            let latest = try await fetchLatest(), broken = isBad(latest.version)
            guard Updater.newer(latest.version, than: running) else { if byHand { report("none", nil, nil) }; return }
            if broken && !byHand { return }
            needsNewApp = Updater.newer(latest.shell, than: shell)
            report(needsNewApp ? "shell" : broken ? "broken" : exists(file(latest.version)) ? "done" : "available", latest.version, nil)
        } catch {
            let reason = explain(error)
            if byHand { report("failed", nil, reason) }
        }
    }

    func update() async {
        if needsNewApp { NSWorkspace.shared.open(Updater.site); return }
        guard !busy else { return }
        busy = true
        defer { busy = false; byHand = false }
        var version = ""
        do {
            let latest = try await fetchLatest()         // hỏi lại: có thể vừa có bản mới hơn từ lúc báo
            version = latest.version
            if Updater.newer(latest.shell, than: shell) { needsNewApp = true; report("shell", version, nil); return }
            report("loading", version, nil)
            let page = try await fetch(feed.deletingLastPathComponent().appendingPathComponent("QnAudio.html"))
            let hash = SHA256.hash(data: page).map { String(format: "%02x", $0) }.joined()
            guard hash == latest.sha256.lowercased() else { throw URLError(.cannotDecodeContentData) }
            try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
            try page.write(to: file(version), options: .atomic)
            rejected.remove(version)                    // người dùng chủ động thử lại bản từng hỏng
            if exists(file(version, "bad")) { try FileManager.default.removeItem(at: file(version, "bad")) }
            report("done", version, nil)
        } catch {
            report("error", version.isEmpty ? "mới" : version, explain(error))
        }
    }
}
