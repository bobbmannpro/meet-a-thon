// What the swimmeet.studio page gets inside the iPhone app (2026-12-16).
//
// The website already knows how to work inside the Android app through
// window.SwimmeetAndroid (files handed over by the phone, saving and sharing
// exports, printing, keeping the screen on). The iPhone app hands the page the
// same object, so the website needs no change for it:
//   takeFiles()                 meet files opened with the app, as JSON [{name, mime, size, b64}]
//   shareFile(name, mime, b64)  save an export to Files and open the Share sheet
//   printHtml(title, html)      AirPrint (also Save to PDF)
//   keepAwake(on)               lane timer keeps the screen on
//   version()                   app version
// navigator.vibrate (lane timer STOP, drag and drop) becomes a real iPhone tap feeling.
// Runs only on pages from the app's own site.
import Foundation

enum PageScript {
    static func source(host: String, version: String) -> String {
        let hostJS = jsString(host)
        let versionJS = jsString(version)
        return """
        (function () {
          if (location.hostname !== \(hostJS)) return;
          if (window.SwimmeetIOS) return;
          var send = function (m) { try { window.webkit.messageHandlers.swimmeet.postMessage(m); } catch (e) {} };
          var waiting = [];
          // The app calls this with files opened from Files, Mail, AirDrop or Share.
          Object.defineProperty(window, "__swimIOSFiles", { value: function (list) {
            for (var i = 0; i < list.length; i++) waiting.push(list[i]);
            window.dispatchEvent(new Event("swimmeet-android-files"));
          } });
          var app = {
            platform: "ios",
            version: function () { return \(versionJS); },
            takeFiles: function () { return JSON.stringify(waiting.splice(0, waiting.length)); },
            shareFile: function (name, mime, b64) { send({ cmd: "share", name: String(name || "Swim Meet Studio file"), mime: String(mime || ""), b64: String(b64 || "") }); return "shared"; },
            printHtml: function (title, html) { send({ cmd: "print", title: String(title || "Swim Meet Studio"), html: String(html || "") }); },
            keepAwake: function (on) { send({ cmd: "awake", on: !!on }); }
          };
          window.SwimmeetIOS = app;
          window.SwimmeetAndroid = app;   // the name the website checks for "inside the phone app"
          navigator.vibrate = function (p) {
            var ms = Array.isArray(p) ? (p[0] || 0) : (p || 0);
            if (ms > 0) send({ cmd: "haptic", ms: ms });
            return true;
          };
          // Inside the app there is nothing to install, so the "Add to Home Screen" bar stays away.
          try { localStorage.setItem("swim-installed", "1"); } catch (e) {}
          \(debugHooks)
          send({ cmd: "ready" });
        })();
        """
    }

    #if DEBUG
    // Test copy only: the page's console goes to the app's log, which the simulator check reads.
    private static let debugHooks = """
    ["log", "warn", "error"].forEach(function (k) {
            var real = console[k];
            console[k] = function () {
              try { send({ cmd: "log", text: k + ": " + Array.prototype.map.call(arguments, function (a) { return typeof a === "string" ? a : (function () { try { return JSON.stringify(a); } catch (e) { return String(a); } })(); }).join(" ") }); } catch (e) {}
              return real.apply(console, arguments);
            };
          });
          window.addEventListener("error", function (e) { send({ cmd: "log", text: "page error: " + e.message }); });
    """
    #else
    private static let debugHooks = ""
    #endif

    static func jsString(_ s: String) -> String {
        let data = try? JSONSerialization.data(withJSONObject: [s])
        let arr = data.flatMap { String(data: $0, encoding: .utf8) } ?? "[\"\"]"
        return String(arr.dropFirst().dropLast())
    }
}
