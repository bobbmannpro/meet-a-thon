// Test copy only (Debug builds): helpers for the simulator check in ios/test/.
// Never in the App Store build.
#if DEBUG
import UIKit
import UniformTypeIdentifiers

final class DebugCheck {
    static let shared = DebugCheck()
    private let queue = DispatchQueue(label: "swimmeet.debuglog")
    private let lib = FileManager.default.urls(for: .libraryDirectory, in: .userDomainMask)[0]
    private var logURL: URL { lib.appendingPathComponent("swim-check.log") }
    private weak var page: WebViewController?
    private var timer: Timer?

    func write(_ s: String) {
        let line = "\(Date().timeIntervalSince1970) \(s)\n"
        queue.async {
            if let h = try? FileHandle(forWritingTo: self.logURL) {
                h.seekToEndOfFile(); h.write(Data(line.utf8)); try? h.close()
            } else {
                try? Data(line.utf8).write(to: self.logURL)
            }
        }
    }

    func start(page: WebViewController) {
        self.page = page
        // Which file endings iOS now links to Swim Meet Studio's meet file types.
        for ext in ["hy3", "cl2", "sd3", "hyv", "ev3", "zip"] {
            write("type \(ext) = \(UTType(filenameExtension: ext)?.identifier ?? "none")")
        }
        let drop = lib.appendingPathComponent("TestDrop")
        try? FileManager.default.createDirectory(at: drop, withIntermediateDirectories: true)
        // The check puts a meet file (or a .cmd file) here; the app takes it like a file opened from Files.
        timer = Timer.scheduledTimer(withTimeInterval: 1.5, repeats: true) { [weak self] _ in self?.poll(drop) }
    }

    private func poll(_ drop: URL) {
        guard let page = page,
              let items = try? FileManager.default.contentsOfDirectory(at: drop, includingPropertiesForKeys: nil),
              !items.isEmpty else { return }
        let taken = lib.appendingPathComponent("TestTaken")
        try? FileManager.default.createDirectory(at: taken, withIntermediateDirectories: true)
        var files: [URL] = []
        for u in items.sorted(by: { $0.lastPathComponent < $1.lastPathComponent }) {
            if u.lastPathComponent.hasPrefix(".") { continue }
            if u.pathExtension == "cmd" {
                let cmd = (try? String(contentsOf: u, encoding: .utf8))?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
                try? FileManager.default.removeItem(at: u)
                run(cmd, page: page)
                continue
            }
            let dest = taken.appendingPathComponent(u.lastPathComponent)
            try? FileManager.default.removeItem(at: dest)
            if (try? FileManager.default.moveItem(at: u, to: dest)) != nil { files.append(dest) }
        }
        if !files.isEmpty { page.receive(files, how: "test") }
    }

    private func run(_ cmd: String, page: WebViewController) {
        write("cmd \(cmd)")
        switch cmd {
        case "share":
            page.runInPage("window.SwimmeetAndroid.shareFile('Results - Test Meet.txt', 'text/plain', btoa('Swim Meet Studio self test'))")
        case "print":
            page.runInPage("window.SwimmeetAndroid.printHtml('Heat sheet - Test Meet', '<h1>Heat sheet</h1><p>Event 1 Girls 8 & Under 25 Free</p>')")
        case "haptic":
            page.runInPage("navigator.vibrate(60)")
        case "awake":
            page.runInPage("window.SwimmeetAndroid.keepAwake(true)")
        case "dismiss":
            page.presentedViewController?.dismiss(animated: false)
            UIPrintInteractionController.shared.dismiss(animated: false)
        case "check":
            page.runInPage("console.log('bridge: ' + typeof window.SwimmeetAndroid + ' ' + window.SwimmeetAndroid.version() + ', installed flag ' + localStorage.getItem('swim-installed'))")
        default:
            break
        }
    }
}
#endif
