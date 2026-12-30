// Chạy tests/page-tests.js trong đúng cửa sổ của app (biên dịch chung với macos/App.swift),
// rồi thử các đường mở file của macOS: Finder, kéo thả, toàn màn hình.
import AppKit
import WebKit

let env = ProcessInfo.processInfo.environment
let root = URL(fileURLWithPath: env["REPO"]!)
let fixtures = root.appendingPathComponent("tests/fixtures")
var failed = 0

func report(_ name: String, _ ok: Bool, _ info: Any = "") {
    if !ok { failed += 1 }
    print(ok ? "PASS" : "FAIL", name, ok ? "" : "-> \(info)")
    fflush(stdout)
}

// Giả một cú kéo thả từ Finder: đủ những gì WKWebView hỏi tới
final class FakeDrag: NSObject, NSDraggingInfo {
    let board = NSPasteboard(name: NSPasteboard.Name("aik-test-drag"))
    let window: NSWindow, point: NSPoint
    init(_ urls: [URL], _ window: NSWindow, _ point: NSPoint) {
        self.window = window; self.point = point
        super.init()
        board.clearContents()
        board.writeObjects(urls as [NSURL])
    }
    var draggingDestinationWindow: NSWindow? { window }
    var draggingSourceOperationMask: NSDragOperation { .copy }
    var draggingLocation: NSPoint { point }
    var draggedImageLocation: NSPoint { point }
    var draggedImage: NSImage? { nil }
    var draggingPasteboard: NSPasteboard { board }
    var draggingSource: Any? { nil }
    var draggingSequenceNumber: Int { 1 }
    var draggingFormation: NSDraggingFormation = .default
    var animatesToDestination = false
    var numberOfValidItemsForDrop = 1
    var springLoadingHighlight: NSSpringLoadingHighlight { .none }
    func slideDraggedImage(to screenPoint: NSPoint) {}
    func resetSpringLoading() {}
    func enumerateDraggingItems(options: NSDraggingItemEnumerationOptions, for view: NSView?, classes: [AnyClass],
                                searchOptions: [NSPasteboard.ReadingOptionKey: Any], using block: (NSDraggingItem, Int, UnsafeMutablePointer<ObjCBool>) -> Void) {}
}

@MainActor func js(_ code: String) async -> Any? {
    do { return try await delegate.webView.callAsyncJavaScript(code, contentWorld: .page) } catch { return "lỗi JS: \(error)" }
}
@MainActor func until(_ condition: String) async -> Bool {
    for _ in 0..<80 {
        if await js("return !!(\(condition))") as? Bool == true { return true }
        try? await Task.sleep(nanoseconds: 100_000_000)
    }
    return false
}
@MainActor func drop(_ urls: [URL], at point: NSPoint) async {
    let web = delegate.webView!, drag = FakeDrag(urls, delegate.window, point)
    _ = web.draggingEntered(drag)
    for _ in 0..<5 { _ = web.draggingUpdated(drag); try? await Task.sleep(nanoseconds: 100_000_000) }
    _ = web.prepareForDragOperation(drag)
    _ = web.performDragOperation(drag)
    web.concludeDragOperation(drag)
}

@MainActor func runAll() async {
    let state = "return JSON.stringify({ n: playlist.length, dirs: playlist.map(x => x.dir + '|' + x.dir.length), cur: current, mode: player.mode, t: player.currentTime, ctx: engine.ctx && engine.ctx.state, name: $('trackName').textContent, osd: $('osd').textContent })"
    report("Trang tải xong", await until("document.readyState === 'complete' && typeof playIndex === 'function'"))

    if env["REAL_UPDATE"] != nil {
        await testRealUpdate()
        print("\(failed) fail")
        exit(failed == 0 ? 0 : 1)
    }

    let wma = fixtures.appendingPathComponent("wma-doi-duoi.mp3"), mp3 = fixtures.appendingPathComponent("that.mp3")
    delegate.application(NSApp, open: [wma])
    report("Double-click file trong Finder thì phát ngay", await until("playlist.length === 1 && player.mode === 'engine' && player.currentTime > 0.3"), await js(state) ?? "")

    let lesson = FileManager.default.temporaryDirectory.appendingPathComponent("BÀI NGHE \(getpid())")
    for (dir, file) in [("LỚP 6.45", mp3), ("LỚP 6.123", wma)] {
        let target = lesson.appendingPathComponent(dir)
        try! FileManager.default.createDirectory(at: target, withIntermediateDirectories: true)
        try! FileManager.default.copyItem(at: file, to: target.appendingPathComponent("bài 1.mp3"))
    }
    delegate.application(NSApp, open: [lesson])
    report("Mở thư mục có thư mục con", await until("playlist.length === 2 && playlist[0].dir === 'LỚP 6.45' && playlist[1].dir === 'LỚP 6.123' && !loading && player.paused"), await js(state) ?? "")

    delegate.application(NSApp, open: [lesson.appendingPathComponent("LỚP 6.123"), lesson.appendingPathComponent("LỚP 6.45"), mp3])
    report("Mở nhiều thư mục kèm file lẻ cùng lúc", await until("playlist.length === 3 && !loading"), await js(state) ?? "")

    let bounds = delegate.webView.bounds
    await drop([mp3], at: NSPoint(x: bounds.width * 0.3, y: bounds.height * 0.5))
    report("Kéo thả file từ Finder", await until("playlist.length === 1 && player.mode === 'engine' && player.currentTime > 0.1"), await js(state) ?? "")
    await drop([wma], at: NSPoint(x: bounds.width * 0.85, y: bounds.height * 0.5))
    report("Thả vào Playlist thì nối thêm", await until("playlist.length === 2 && current === 0"), await js(state) ?? "")
    await drop([lesson], at: NSPoint(x: bounds.width * 0.3, y: bounds.height * 0.5))
    report("Kéo thả cả thư mục", await until("playlist.length === 2 && playlist[1].dir === 'LỚP 6.123'"), await js(state) ?? "")

    _ = await js("setA(); await new Promise(r => setTimeout(r, 1500)); player.play(); await new Promise(r => setTimeout(r, 1200)); setB(); setRate(0.8)")
    if let shot = env["SHOT"], let image = try? await delegate.webView.takeSnapshot(configuration: nil),
       let tiff = image.tiffRepresentation, let png = NSBitmapImageRep(data: tiff)?.representation(using: .png, properties: [:]) {
        try? png.write(to: URL(fileURLWithPath: shot))
    }

    // Chờ hiệu ứng xong hẳn: macOS bỏ qua lệnh thoát khi cửa sổ còn đang phóng to
    var entered = false, exited = false
    let center = NotificationCenter.default
    let watchers = [center.addObserver(forName: NSWindow.didEnterFullScreenNotification, object: nil, queue: .main) { _ in entered = true },
                    center.addObserver(forName: NSWindow.didExitFullScreenNotification, object: nil, queue: .main) { _ in exited = true }]
    _ = await js("toggleFull()")
    for _ in 0..<150 where !entered { try? await Task.sleep(nanoseconds: 100_000_000) }
    _ = await js("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))")
    for _ in 0..<150 where !exited { try? await Task.sleep(nanoseconds: 100_000_000) }
    report("Toàn màn hình rồi Esc", entered && exited, "vào: \(entered), ra: \(exited)")
    watchers.forEach(center.removeObserver)

    var load = "globalThis.FIX = {};"
    for name in ["wma-doi-duoi.mp3", "that.mp3", "video.mp4"] {
        load += "FIX['\(name)'] = '\(try! Data(contentsOf: fixtures.appendingPathComponent(name)).base64EncodedString())';"
    }
    _ = await js(load)
    _ = await js("(0, eval)(code)".replacingOccurrences(of: "code", with: jsString(try! String(contentsOf: root.appendingPathComponent("tests/page-tests.js"), encoding: .utf8))))
    let results = await js("return JSON.stringify(await runPageTests())") as? String ?? "[]"
    let list = (try? JSONSerialization.jsonObject(with: Data(results.utf8))) as? [[String: Any]] ?? []
    for test in list { report(test["name"] as? String ?? "?", test["ok"] as? Bool ?? false, test["info"] ?? "") }
    report("Đã chạy đủ test trong trang", list.count >= 38, results.prefix(300))
    await testUpdates()
    print("\(failed) fail")
    exit(failed == 0 ? 0 : 1)
}
func jsString(_ text: String) -> String {
    String(String(data: try! JSONSerialization.data(withJSONObject: [text]), encoding: .utf8)!.dropFirst().dropLast())
}

let delegate = AppDelegate()
MainActor.assumeIsolated { delegate.updater = fakeUpdater("im") }          // các test khác không được chạm vào mạng hay bản cập nhật thật trên máy
NSApplication.shared.delegate = delegate
NSApp.setActivationPolicy(.regular)
DispatchQueue.main.asyncAfter(deadline: .now() + 1) { Task { await runAll() } }
DispatchQueue.main.asyncAfter(deadline: .now() + 320) { print("FAIL quá 320 giây"); exit(1) }
NSApp.run()
