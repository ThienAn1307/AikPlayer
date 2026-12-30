// Vỏ macOS cho AikPlayer.html: một cửa sổ WKWebView, menu, và mở file từ Finder.
// Toàn bộ phần phát nhạc nằm trong trang HTML.
import AppKit
import WebKit

final class AppDelegate: NSObject, NSApplicationDelegate, WKUIDelegate, WKNavigationDelegate, WKScriptMessageHandler {
    var window: NSWindow!
    var webView: WKWebView!
    private var ready = false
    private var waiting: [URL] = []        // mở từ Finder trước khi trang tải xong
    private var handOver: [URL]?           // trao cho ô chọn file của trang mà không hiện hộp thoại
    private var titleWatch: NSKeyValueObservation?
    lazy var updater = Updater()
    var checked = false                    // mỗi lần mở app chỉ tự hỏi bản mới một lần
    private var watchdog: Timer?

    func applicationDidFinishLaunching(_ note: Notification) {
        let config = WKWebViewConfiguration()
        config.mediaTypesRequiringUserActionForPlayback = []
        config.userContentController.add(self, name: "aik")
        webView = WKWebView(frame: .zero, configuration: config)
        webView.uiDelegate = self
        webView.navigationDelegate = self

        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1100, height: 720),
                          styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
        window.isReleasedWhenClosed = false
        window.title = "AikPlayer"
        window.backgroundColor = NSColor(white: 0.1, alpha: 1)
        window.appearance = NSAppearance(named: .darkAqua)
        window.contentMinSize = NSSize(width: 480, height: 340)
        window.collectionBehavior = .fullScreenPrimary
        window.contentView = webView
        window.center()
        window.setFrameAutosaveName("main")
        titleWatch = webView.observe(\.title) { [weak self] view, _ in
            if let title = view.title, !title.isEmpty { self?.window.title = title }
        }
        NSApp.mainMenu = makeMenu()
        load()
        window.makeKeyAndOrderFront(nil)
        window.makeFirstResponder(webView)
        NSApp.activate(ignoringOtherApps: true)
    }

    func load() {
        let page = updater.page()
        ready = false
        expectReady(within: 10)
        webView.loadFileURL(page, allowingReadAccessTo: page.deletingLastPathComponent())
    }

    // Trang tải về mà không báo "ready" thì là bản hỏng: quay lại bản trước, người dùng không phải làm gì
    private func expectReady(within seconds: TimeInterval) {
        watchdog?.invalidate()
        guard updater.usesDownload else { return }
        watchdog = Timer.scheduledTimer(withTimeInterval: seconds, repeats: false) { [weak self] _ in
            Task { @MainActor in
                self?.updater.reject()
                self?.load()
            }
        }
    }

    private func pageReady() {
        watchdog?.invalidate()
        ready = true
        updater.report = { [weak self] state, version in self?.show(state, version) }
        show("idle", nil)
        openWaiting()
        if !checked { checked = true; Task { await updater.check(byHand: false) } }
    }

    private func show(_ state: String, _ version: String?) {
        let info = ["state": state, "current": updater.running, "version": version ?? ""]
        webView.callAsyncJavaScript("updateInfo(info)", arguments: ["info": info], in: nil, in: .page, completionHandler: nil)
    }

    @objc func checkUpdate() { Task { await updater.check(byHand: true) } }
    @objc func about() { NSApp.orderFrontStandardAboutPanel(options: [.applicationVersion: updater.running, .version: ""]) }

    func applicationShouldTerminateAfterLastWindowClosed(_ app: NSApplication) -> Bool { true }
    func applicationSupportsSecureRestorableState(_ app: NSApplication) -> Bool { true }

    // MARK: Mở file

    // Double-click trong Finder, "Open With", hoặc thả vào biểu tượng ở Dock
    func application(_ app: NSApplication, open urls: [URL]) {
        waiting += urls
        if ready { openWaiting() }
    }

    func openWaiting() {
        guard !waiting.isEmpty else { return }
        // Ô chọn thư mục nhận được cả file lẻ, còn ô chọn file thì không nhận thư mục
        let hasFolder = waiting.contains { (try? $0.resourceValues(forKeys: [.isDirectoryKey]))?.isDirectory ?? false }
        handOver = waiting
        waiting = []
        webView.evaluateJavaScript("pick(\(hasFolder), false)") { [weak self] _, error in
            guard let error = error else { return }
            self?.handOver = nil               // không để lần bấm "Mở file" sau nhận nhầm các file này
            NSApp.presentError(error)
        }
    }

    func webView(_ view: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void) {
        if let urls = handOver { handOver = nil; completionHandler(urls); return }
        let panel = NSOpenPanel()
        panel.canChooseDirectories = parameters.allowsDirectories
        panel.canChooseFiles = !parameters.allowsDirectories
        panel.allowsMultipleSelection = parameters.allowsMultipleSelection
        panel.prompt = "Mở"
        panel.beginSheetModal(for: window) { completionHandler($0 == .OK ? panel.urls : nil) }
    }

    @objc func openFiles() { webView.evaluateJavaScript("openFiles()") }
    @objc func openFolder() { webView.evaluateJavaScript("openFolder()") }

    // MARK: Trang web

    func webView(_ view: WKWebView, didFinish navigation: WKNavigation!) {
        if !ready { expectReady(within: 2) }       // script đã chạy hết mà chưa báo thì khỏi chờ đủ 10 giây
    }

    func webView(_ view: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { NSApp.presentError(error) }
    func webView(_ view: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { NSApp.presentError(error) }

    // Trang chết (hết bộ nhớ) thì nạp lại, không để cửa sổ trắng
    func webViewWebContentProcessDidTerminate(_ view: WKWebView) {
        load()
        let alert = NSAlert()
        alert.messageText = "AikPlayer vừa phải tải lại"
        alert.informativeText = "Có thể máy hết bộ nhớ khi mở một file quá lớn. Hãy mở lại danh sách bài."
        alert.beginSheetModal(for: window)
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        switch message.body as? String {
        case "ready": pageReady()
        case "checkUpdate": checkUpdate()
        case "update": Task { await updater.update() }
        case "useNow": load()
        case "fullscreen": window.toggleFullScreen(nil)
        case "exitFullscreen": if window.styleMask.contains(.fullScreen) { window.toggleFullScreen(nil) }
        default: break
        }
    }

    // MARK: Menu

    private func makeMenu() -> NSMenu {
        let bar = NSMenu()
        func menu(_ title: String, _ items: [NSMenuItem]) -> NSMenu {
            let menu = NSMenu(title: title), holder = NSMenuItem()
            items.forEach(menu.addItem)
            holder.submenu = menu
            bar.addItem(holder)
            return menu
        }
        func item(_ title: String, _ action: Selector, _ key: String = "", _ mask: NSEvent.ModifierFlags = .command) -> NSMenuItem {
            let item = NSMenuItem(title: title, action: action, keyEquivalent: key)
            item.keyEquivalentModifierMask = mask
            return item
        }
        _ = menu("AikPlayer", [
            item("Giới thiệu AikPlayer", #selector(about)),
            item("Kiểm tra cập nhật…", #selector(checkUpdate)), .separator(),
            item("Ẩn AikPlayer", #selector(NSApplication.hide(_:)), "h"),
            item("Ẩn các app khác", #selector(NSApplication.hideOtherApplications(_:)), "h", [.command, .option]),
            .separator(), item("Thoát AikPlayer", #selector(NSApplication.terminate(_:)), "q")
        ])
        _ = menu("Tệp", [
            item("Mở thư mục…", #selector(openFolder), "o", [.command, .shift]), item("Mở file…", #selector(openFiles), "o"),
            .separator(), item("Đóng cửa sổ", #selector(NSWindow.performClose(_:)), "w")
        ])
        _ = menu("Hiển thị", [item("Toàn màn hình", #selector(NSWindow.toggleFullScreen(_:)), "f", [.command, .control])])
        NSApp.windowsMenu = menu("Cửa sổ", [
            item("Thu nhỏ", #selector(NSWindow.performMiniaturize(_:)), "m"), item("Phóng to", #selector(NSWindow.performZoom(_:)))
        ])
        return bar
    }
}
