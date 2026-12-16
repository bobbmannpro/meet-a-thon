// Swim Meet Studio for iPhone and iPad (2026-12-16).
// swimmeet.studio full screen, plus what a phone app adds:
//  - meet files opened from the Files app, Mail, AirDrop or the Share sheet go
//    straight to the page (host: Import & export; parent: ribbon labels);
//  - exports are saved in Files (On My iPhone > Swim Meet Studio) and the Share
//    sheet opens, so they can go by AirDrop, Messages or Mail;
//  - heat sheets, results and labels print with AirPrint (or Save to PDF);
//  - the lane timer keeps the screen on, and STOP gives a tap feeling (haptics).
import SafariServices
import UIKit
import UniformTypeIdentifiers
import WebKit

final class WebViewController: UIViewController, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler {
    static let liveSite = URL(string: "https://swimmeet.studio/")!
    private static let maxBytes = 25 * 1024 * 1024   // meet files are a few KB to about 1 MB

    private var web: WKWebView!
    private var startURL = WebViewController.liveSite
    private var homeHost = "swimmeet.studio"
    private var pending: [[String: Any]] = []
    private var pageReady = false
    private var lastKey = ""
    private var lastAt = Date.distantPast
    private var printView: WKWebView?
    private var printDelegate: PrintLoader?

    // MARK: - Set up

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .white
        Self.shared = self
        #if DEBUG
        // The simulator check loads a copy of the site from the build Mac.
        if let s = UserDefaults.standard.string(forKey: "start-url"), let u = URL(string: s) { startURL = u }
        #endif
        homeHost = startURL.host ?? "swimmeet.studio"

        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []   // start tone and loading video
        config.applicationNameForUserAgent = "Mobile/15E148 SwimmeetIOS/\(Self.appVersion)"
        let script = WKUserScript(source: PageScript.source(host: homeHost, version: Self.appVersion),
                                  injectionTime: .atDocumentStart, forMainFrameOnly: true)
        config.userContentController.addUserScript(script)
        config.userContentController.add(WeakHandler(self), name: "swimmeet")

        web = WKWebView(frame: view.bounds, configuration: config)
        web.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        web.navigationDelegate = self
        web.uiDelegate = self
        web.allowsBackForwardNavigationGestures = false   // no accidental swipe away mid-race
        web.isOpaque = false
        web.backgroundColor = .white
        web.scrollView.backgroundColor = .white
        #if DEBUG
        if #available(iOS 16.4, *) { web.isInspectable = true }
        #endif
        view.addSubview(web)
        web.load(URLRequest(url: startURL))

        #if DEBUG
        DebugCheck.shared.start(page: self)
        #endif
    }

    static var appVersion: String {
        let v = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "1.0"
        let b = Bundle.main.object(forInfoDictionaryKey: "CFBundleVersion") as? String ?? "1"
        return "\(v) (\(b))"
    }

    // MARK: - Meet files from Files, Mail, AirDrop and Share

    func receive(_ urls: [URL], how: String) {
        // The same file handed over twice in a row (a relaunch, a double tap) comes in once.
        let key = urls.map { $0.absoluteString }.joined(separator: "|")
        if key == lastKey && Date().timeIntervalSince(lastAt) < 5 { log("same file(s) again, skipped"); return }
        lastKey = key
        lastAt = Date()
        log("open (\(how)): \(urls.count) file(s)")
        DispatchQueue.global(qos: .userInitiated).async {
            let got = urls.map { Self.read($0) }
            DispatchQueue.main.async {
                self.pending.append(contentsOf: got)
                self.flush()
            }
        }
    }

    // Runs off the main thread, so it only logs by hopping back to it.
    nonisolated private static func read(_ url: URL) -> [String: Any] {
        var name = url.lastPathComponent
        if name.isEmpty { name = "meet file" }
        var out: [String: Any] = ["name": name]
        let scoped = url.startAccessingSecurityScopedResource()
        defer { if scoped { url.stopAccessingSecurityScopedResource() } }
        var data: Data?
        var coordError: NSError?
        // Files in iCloud Drive or another provider may need downloading first; the coordinator waits for that.
        NSFileCoordinator().coordinate(readingItemAt: url, options: .withoutChanges, error: &coordError) { u in
            if let size = (try? u.resourceValues(forKeys: [.fileSizeKey]))?.fileSize, size > maxBytes { return }
            data = try? Data(contentsOf: u)
        }
        let type = UTType(filenameExtension: url.pathExtension)
        out["mime"] = type?.preferredMIMEType ?? "application/octet-stream"
        if let data = data {
            if data.count > maxBytes {
                out["error"] = "too big"
            } else {
                out["size"] = data.count
                out["b64"] = data.base64EncodedString()
                let n = data.count
                Task { @MainActor in shared?.log("received \(name) (\(n) bytes)") }
            }
        } else {
            out["error"] = coordError == nil ? "too big or unreadable" : "unreadable"
            let why = coordError?.localizedDescription ?? "no data"
            Task { @MainActor in shared?.log("couldn't read \(name): \(why)") }
        }
        // A copy iOS made for us in Documents/Inbox is not needed once read.
        if url.path.contains("/Documents/Inbox/") { try? FileManager.default.removeItem(at: url) }
        return out
    }

    private static weak var shared: WebViewController?

    // Hand waiting files to the page once its script is there.
    private func flush() {
        guard pageReady, !pending.isEmpty else { return }
        let batch = pending
        guard let data = try? JSONSerialization.data(withJSONObject: batch),
              let json = String(data: data, encoding: .utf8) else { pending.removeAll(); return }
        let js = "(function(l){ if (typeof window.__swimIOSFiles !== 'function') return 'no'; window.__swimIOSFiles(l); return 'ok'; })(\(json))"
        web.evaluateJavaScript(js) { [weak self] result, _ in
            guard let self = self, (result as? String) == "ok" else { return }
            self.pending.removeFirst(min(batch.count, self.pending.count))
            self.log("handed \(batch.count) file(s) to the page")
        }
    }

    // MARK: - What the page asks for

    func userContentController(_ ucc: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, message.frameInfo.securityOrigin.host == homeHost,
              let body = message.body as? [String: Any], let cmd = body["cmd"] as? String else { return }
        switch cmd {
        case "ready":
            pageReady = true
            log("page ready: \(web.url?.absoluteString ?? "")")
            flush()
        case "share":
            share(name: body["name"] as? String ?? "Swim Meet Studio file", b64: body["b64"] as? String ?? "")
        case "print":
            printHtml(title: body["title"] as? String ?? "Swim Meet Studio", html: body["html"] as? String ?? "")
        case "awake":
            let on = body["on"] as? Bool ?? false
            UIApplication.shared.isIdleTimerDisabled = on
            log("keep screen on: \(on)")
        case "haptic":
            haptic(ms: (body["ms"] as? NSNumber)?.doubleValue ?? 10)
        case "log":
            #if DEBUG
            log("page: \(body["text"] as? String ?? "")")
            #endif
        default:
            break
        }
    }

    // An export: saved in Files (On My iPhone > Swim Meet Studio), then the Share sheet.
    private func share(name: String, b64: String) {
        guard let data = Data(base64Encoded: b64) else { log("share: bad data"); return }
        let safe = name.replacingOccurrences(of: "/", with: "-").replacingOccurrences(of: ":", with: "-")
        let docs = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
        var url = docs.appendingPathComponent(safe.isEmpty ? "Swim Meet Studio file" : safe)
        var n = 2
        let base = url.deletingPathExtension().lastPathComponent, ext = url.pathExtension
        while FileManager.default.fileExists(atPath: url.path) {
            url = docs.appendingPathComponent("\(base) \(n)" + (ext.isEmpty ? "" : ".\(ext)"))
            n += 1
        }
        do { try data.write(to: url, options: .atomic) } catch { log("share: couldn't save: \(error)"); return }
        log("saved \(url.lastPathComponent) (\(data.count) bytes)")
        let sheet = UIActivityViewController(activityItems: [url], applicationActivities: nil)
        sheet.popoverPresentationController?.sourceView = view
        sheet.popoverPresentationController?.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 1, height: 1)
        sheet.popoverPresentationController?.permittedArrowDirections = []
        present(sheet, animated: true) { self.log("share sheet shown") }
    }

    // Heat sheets, results, lane timer sheets and labels: AirPrint (also Save to PDF from the print screen).
    private func printHtml(title: String, html: String) {
        let pv = WKWebView(frame: CGRect(x: 0, y: 0, width: 800, height: 1100), configuration: WKWebViewConfiguration())
        let loader = PrintLoader { [weak self] loaded in
            guard let self = self else { return }
            let info = UIPrintInfo(dictionary: nil)
            info.outputType = .general
            info.jobName = title
            let pc = UIPrintInteractionController.shared
            pc.printInfo = info
            pc.printFormatter = loaded.viewPrintFormatter()
            pc.present(from: CGRect(x: self.view.bounds.midX, y: self.view.bounds.midY, width: 1, height: 1),
                       in: self.view, animated: true) { _, _, _ in
                self.printView = nil
                self.printDelegate = nil
            }
            self.log("print screen shown: \(title)")
        }
        pv.navigationDelegate = loader
        printView = pv
        printDelegate = loader
        pv.loadHTMLString(html, baseURL: startURL)
    }

    private func haptic(ms: Double) {
        if ms <= 8 {
            UISelectionFeedbackGenerator().selectionChanged()
        } else if ms <= 25 {
            UIImpactFeedbackGenerator(style: .light).impactOccurred()
        } else {
            UIImpactFeedbackGenerator(style: .heavy).impactOccurred()
        }
        log("haptic \(Int(ms))")
    }

    // MARK: - Links

    private func isHome(_ u: URL) -> Bool {
        let scheme = u.scheme?.lowercased() ?? ""
        #if DEBUG
        let okScheme = scheme == "https" || scheme == "http"
        #else
        let okScheme = scheme == "https"
        #endif
        return okScheme && u.host?.lowercased() == homeHost.lowercased()
    }

    // Links off the site open in Safari (in the app) or the right app (mail, phone, texts).
    private func openOutside(_ u: URL) {
        let scheme = u.scheme?.lowercased() ?? ""
        if scheme == "http" || scheme == "https" {
            let safari = SFSafariViewController(url: u)
            present(safari, animated: true)
        } else if ["mailto", "tel", "sms"].contains(scheme) {
            UIApplication.shared.open(u)
        }
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let u = action.request.url else { decisionHandler(.cancel); return }
        let scheme = u.scheme?.lowercased() ?? ""
        // Frames inside the page (sign-in helpers and the like) load as the page wants.
        if action.targetFrame != nil && action.targetFrame?.isMainFrame == false { decisionHandler(.allow); return }
        if scheme == "about" || scheme == "blob" || scheme == "data" || isHome(u) { decisionHandler(.allow); return }
        if action.targetFrame == nil { decisionHandler(.cancel); openOutside(u); return }
        decisionHandler(.cancel)
        openOutside(u)
    }

    // target=_blank links
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let u = action.request.url { openOutside(u) }
        return nil
    }

    func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
        pageReady = false
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        let e = error as NSError
        if e.code == NSURLErrorCancelled { return }
        log("page failed: \(e.localizedDescription)")
        showOffline()
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        let e = error as NSError
        if e.code == NSURLErrorCancelled { return }
        log("page failed after start: \(e.localizedDescription)")
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        log("page process ended, reloading")
        webView.reload()
    }

    private func showOffline() {
        let html = """
        <!DOCTYPE html><meta name=viewport content='width=device-width,initial-scale=1'>
        <body style="font-family:-apple-system,sans-serif;color:#0A1626;text-align:center;padding:80px 24px">
        <h2>No connection</h2><p style='font-size:18px'>Swim Meet Studio needs the internet to open.</p>
        <a href='\(startURL.absoluteString)' style='display:inline-block;margin-top:16px;padding:16px 28px;
        background:#1E88E5;color:#fff;border-radius:12px;font-size:20px;font-weight:800;text-decoration:none'>Try again</a></body>
        """
        web.loadHTMLString(html, baseURL: startURL)
    }

    // MARK: - alert(), confirm() and prompt() from the page

    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        let a = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        a.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler() })
        presentOrSkip(a) { completionHandler() }
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let a = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        a.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in completionHandler(false) })
        a.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler(true) })
        presentOrSkip(a) { completionHandler(false) }
    }

    func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String, defaultText: String?,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (String?) -> Void) {
        let a = UIAlertController(title: nil, message: prompt, preferredStyle: .alert)
        a.addTextField { $0.text = defaultText }
        a.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in completionHandler(nil) })
        a.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler(a.textFields?.first?.text) })
        presentOrSkip(a) { completionHandler(nil) }
    }

    private func presentOrSkip(_ a: UIAlertController, skip: () -> Void) {
        guard presentedViewController == nil, view.window != nil else { skip(); return }
        present(a, animated: true)
    }

    // MARK: - Log (test copy writes it to a file the simulator check reads)

    func log(_ s: String) {
        NSLog("Swimmeet: %@", s)
        #if DEBUG
        DebugCheck.shared.write(s)
        #endif
    }

    #if DEBUG
    func runInPage(_ js: String) { web.evaluateJavaScript(js, completionHandler: nil) }
    #endif
}

// Keeps the page from holding on to the controller.
private final class WeakHandler: NSObject, WKScriptMessageHandler {
    weak var target: WKScriptMessageHandler?
    init(_ t: WKScriptMessageHandler) { target = t }
    func userContentController(_ ucc: WKUserContentController, didReceive message: WKScriptMessage) {
        target?.userContentController(ucc, didReceive: message)
    }
}

// Waits for a printout to finish loading before the print screen opens.
private final class PrintLoader: NSObject, WKNavigationDelegate {
    private var done = false
    private let ready: (WKWebView) -> Void
    init(_ ready: @escaping (WKWebView) -> Void) { self.ready = ready }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        guard !done else { return }
        done = true
        ready(webView)
    }
}
