import AVFoundation
import UIKit
import UserNotifications
import WebKit

private final class WeakScriptMessageHandler: NSObject, WKScriptMessageHandler {
    weak var delegate: WKScriptMessageHandler?

    init(delegate: WKScriptMessageHandler) {
        self.delegate = delegate
        super.init()
    }

    func userContentController(
        _ userContentController: WKUserContentController,
        didReceive message: WKScriptMessage
    ) {
        delegate?.userContentController(userContentController, didReceive: message)
    }
}

final class WebViewController: UIViewController, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler {
    private let lightSurfaceColor = UIColor(red: 1.0, green: 0.973, blue: 0.969, alpha: 1.0)
    private let darkSurfaceColor = UIColor(red: 0.106, green: 0.067, blue: 0.071, alpha: 1.0)
    private let reminderNotificationIdentifier = "com.straycat.cookingcat.daily-reminder"

    private let messageHandlerNames = ["theme", "iosApi", "haptics", "tts", "reminder"]
    private let ttsSynthesizer = AVSpeechSynthesizer()

    private var isDarkMode = false
    private var webView: WKWebView!

    override var preferredStatusBarStyle: UIStatusBarStyle {
        isDarkMode ? .lightContent : .darkContent
    }

    deinit {
        ttsSynthesizer.stopSpeaking(at: .immediate)
        if let userContentController = webView?.configuration.userContentController {
            for name in messageHandlerNames {
                userContentController.removeScriptMessageHandler(forName: name)
            }
        }
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = lightSurfaceColor

        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default()
        config.setURLSchemeHandler(LocalBundleSchemeHandler(), forURLScheme: "app")
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        config.defaultWebpagePreferences.allowsContentJavaScript = true

        let contentController = WKUserContentController()
        let weakHandler = WeakScriptMessageHandler(delegate: self)
        for name in messageHandlerNames {
            contentController.add(weakHandler, name: name)
        }

        let themeObserverScript = """
        (function() {
          function notifyTheme() {
            try {
              var isDark = document.documentElement.classList.contains('dark');
              if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.theme) {
                window.webkit.messageHandlers.theme.postMessage(isDark ? 'dark' : 'light');
              }
            } catch (e) {}
          }
          notifyTheme();
          var observer = new MutationObserver(notifyTheme);
          observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
        })();
        """
        contentController.addUserScript(
            WKUserScript(
                source: themeObserverScript,
                injectionTime: .atDocumentEnd,
                forMainFrameOnly: true
            )
        )
        config.userContentController = contentController

        let webView = WKWebView(frame: .zero, configuration: config)
        webView.translatesAutoresizingMaskIntoConstraints = false
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.isOpaque = false
        webView.backgroundColor = .clear
        webView.scrollView.backgroundColor = .clear
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.allowsBackForwardNavigationGestures = false

        view.addSubview(webView)
        NSLayoutConstraint.activate([
            webView.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor),
            webView.bottomAnchor.constraint(equalTo: view.safeAreaLayoutGuide.bottomAnchor),
            webView.leadingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.leadingAnchor),
            webView.trailingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.trailingAnchor)
        ])

        self.webView = webView
        loadApp()
    }

    private func loadApp() {
        if let appURL = URL(string: "app://localhost/") {
            webView.load(URLRequest(url: appURL))
        }
    }

    // MARK: - WKScriptMessageHandler

    func userContentController(
        _ userContentController: WKUserContentController,
        didReceive message: WKScriptMessage
    ) {
        switch message.name {
        case "theme":
            handleThemeMessage(message.body)
        case "iosApi":
            handleIosApiMessage(message.body)
        case "haptics":
            handleHapticsMessage(message.body)
        case "tts":
            handleTtsMessage(message.body)
        case "reminder":
            handleReminderMessage(message.body)
        default:
            break
        }
    }

    private func handleThemeMessage(_ body: Any) {
        guard let mode = body as? String else { return }
        let dark = (mode == "dark")
        guard dark != isDarkMode else { return }
        isDarkMode = dark
        view.backgroundColor = dark ? darkSurfaceColor : lightSurfaceColor
        setNeedsStatusBarAppearanceUpdate()
    }

    private func handleIosApiMessage(_ body: Any) {
        guard let payload = body as? [String: Any] else { return }

        let requestId: String
        if let idStr = payload["requestId"] as? String {
            requestId = idStr
        } else if let idNum = payload["requestId"] as? NSNumber {
            requestId = idNum.stringValue
        } else {
            return
        }

        let method = (payload["method"] as? String) ?? "GET"
        let path = (payload["path"] as? String) ?? "/api/health"

        var bodyJson: String?
        if let rawBody = payload["body"], !(rawBody is NSNull) {
            if let str = rawBody as? String {
                bodyJson = str
            } else if JSONSerialization.isValidJSONObject(rawBody),
                      let data = try? JSONSerialization.data(withJSONObject: rawBody, options: []),
                      let str = String(data: data, encoding: .utf8) {
                bodyJson = str
            }
        }

        SQLiteDatabase.shared.handleRequest(method: method, path: path, bodyJson: bodyJson) { [weak self] status, jsonPayload in
            DispatchQueue.main.async {
                guard let self = self, let webView = self.webView else { return }
                let requestIdLiteral = self.encodeJsonStringLiteral(requestId)
                let safePayload = self.escapeJsonForJsEvaluation(jsonPayload)
                let script = "window.__bepMeoIosResolve && window.__bepMeoIosResolve(\(requestIdLiteral), \(status), \(safePayload));"
                webView.evaluateJavaScript(script, completionHandler: nil)
            }
        }
    }

    private func handleHapticsMessage(_ body: Any) {
        let style: String
        if let dict = body as? [String: Any], let s = dict["style"] as? String {
            style = s
        } else if let s = body as? String {
            style = s
        } else {
            style = "light"
        }

        DispatchQueue.main.async {
            switch style.lowercased() {
            case "light":
                let generator = UIImpactFeedbackGenerator(style: .light)
                generator.prepare()
                generator.impactOccurred()
            case "medium":
                let generator = UIImpactFeedbackGenerator(style: .medium)
                generator.prepare()
                generator.impactOccurred()
            case "heavy":
                let generator = UIImpactFeedbackGenerator(style: .heavy)
                generator.prepare()
                generator.impactOccurred()
            case "success":
                let generator = UINotificationFeedbackGenerator()
                generator.prepare()
                generator.notificationOccurred(.success)
            case "warning":
                let generator = UINotificationFeedbackGenerator()
                generator.prepare()
                generator.notificationOccurred(.warning)
            case "error":
                let generator = UINotificationFeedbackGenerator()
                generator.prepare()
                generator.notificationOccurred(.error)
            default:
                let generator = UIImpactFeedbackGenerator(style: .light)
                generator.prepare()
                generator.impactOccurred()
            }
        }
    }

    private func handleTtsMessage(_ body: Any) {
        let action: String
        let text: String
        let language: String
        let requestedRate: Double?

        if let dict = body as? [String: Any] {
            action = ((dict["action"] as? String) ?? "speak").lowercased()
            text = (dict["text"] as? String) ?? ""
            language = (dict["language"] as? String) ?? "vi-VN"
            if let r = dict["rate"] as? Double, r.isFinite {
                requestedRate = r
            } else if let n = dict["rate"] as? NSNumber {
                requestedRate = n.doubleValue
            } else {
                requestedRate = nil
            }
        } else if let plainText = body as? String {
            action = "speak"
            text = plainText
            language = "vi-VN"
            requestedRate = nil
        } else {
            return
        }

        DispatchQueue.main.async { [weak self] in
            guard let self = self else { return }
            if action == "stop" {
                self.ttsSynthesizer.stopSpeaking(at: .immediate)
                return
            }

            let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
            guard !trimmed.isEmpty else { return }

            if self.ttsSynthesizer.isSpeaking {
                self.ttsSynthesizer.stopSpeaking(at: .immediate)
            }

            do {
                let session = AVAudioSession.sharedInstance()
                try session.setCategory(.playback, options: [.mixWithOthers, .duckOthers])
                try session.setActive(true)
            } catch {
                // Continue even if audio session adjustment fails
            }

            let utterance = AVSpeechUtterance(string: trimmed)
            utterance.voice = AVSpeechSynthesisVoice(language: language)
                ?? AVSpeechSynthesisVoice(language: "vi-VN")

            if let rate = requestedRate, rate > 0 {
                let scaled = Float(rate) * AVSpeechUtteranceDefaultSpeechRate
                utterance.rate = min(
                    max(scaled, AVSpeechUtteranceMinimumSpeechRate),
                    AVSpeechUtteranceMaximumSpeechRate
                )
            } else {
                utterance.rate = AVSpeechUtteranceDefaultSpeechRate
            }

            self.ttsSynthesizer.speak(utterance)
        }
    }

    private func handleReminderMessage(_ body: Any) {
        let dict = body as? [String: Any]
        let action = ((dict?["action"] as? String) ?? "").lowercased()
        let timeString = (dict?["time"] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines)
        let center = UNUserNotificationCenter.current()
        let identifier = reminderNotificationIdentifier

        if action == "cancel" || timeString == nil || timeString?.isEmpty == true {
            center.removePendingNotificationRequests(withIdentifiers: [identifier])
            return
        }

        guard action == "schedule", let time = timeString else { return }
        let parts = time.split(separator: ":", omittingEmptySubsequences: false)
        guard parts.count == 2,
              let hour = Int(parts[0]), (0...23).contains(hour),
              let minute = Int(parts[1]), (0...59).contains(minute) else {
            return
        }

        center.requestAuthorization(options: [.alert, .sound]) { granted, _ in
            guard granted else { return }
            center.removePendingNotificationRequests(withIdentifiers: [identifier])

            let content = UNMutableNotificationContent()
            content.title = "Mèo Bếp Sakura"
            content.body = "Đến giờ vào bếp rồi! Cùng nấu một món cơm nhà ấm áp dưới 15 phút nhé."
            content.sound = .default

            var dateComponents = DateComponents()
            dateComponents.hour = hour
            dateComponents.minute = minute

            let trigger = UNCalendarNotificationTrigger(dateMatching: dateComponents, repeats: true)
            let request = UNNotificationRequest(identifier: identifier, content: content, trigger: trigger)
            center.add(request, withCompletionHandler: nil)
        }
    }

    private func encodeJsonStringLiteral(_ value: String) -> String {
        guard let data = try? JSONSerialization.data(withJSONObject: [value], options: []),
              let arrayStr = String(data: data, encoding: .utf8),
              arrayStr.count >= 2 else {
            return "\"\""
        }
        let inner = String(arrayStr.dropFirst().dropLast())
        return escapeJsonForJsEvaluation(inner)
    }

    private func escapeJsonForJsEvaluation(_ rawJson: String) -> String {
        let trimmed = rawJson.trimmingCharacters(in: .whitespacesAndNewlines)
        let base = trimmed.isEmpty ? "{}" : trimmed
        return base
            .replacingOccurrences(of: "\u{2028}", with: "\\u2028")
            .replacingOccurrences(of: "\u{2029}", with: "\\u2029")
    }

    // MARK: - WKNavigationDelegate

    func webView(
        _ webView: WKWebView,
        decidePolicyFor navigationAction: WKNavigationAction,
        decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
    ) {
        guard let url = navigationAction.request.url else {
            decisionHandler(.allow)
            return
        }

        let scheme = url.scheme?.lowercased() ?? ""
        if scheme == "app" || scheme == "about" {
            decisionHandler(.allow)
            return
        }

        if navigationAction.navigationType == .linkActivated && (scheme == "http" || scheme == "https") {
            UIApplication.shared.open(url)
            decisionHandler(.cancel)
            return
        }

        decisionHandler(.allow)
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        loadApp()
    }

    // MARK: - WKUIDelegate

    func webView(
        _ webView: WKWebView,
        createWebViewWith configuration: WKWebViewConfiguration,
        for navigationAction: WKNavigationAction,
        windowFeatures: WKWindowFeatures
    ) -> WKWebView? {
        if let url = navigationAction.request.url {
            let scheme = url.scheme?.lowercased() ?? ""
            if scheme == "http" || scheme == "https" {
                UIApplication.shared.open(url)
            } else if scheme == "app" {
                webView.load(navigationAction.request)
            }
        }
        return nil
    }

    func webView(
        _ webView: WKWebView,
        runJavaScriptAlertPanelWithMessage message: String,
        initiatedByFrame frame: WKFrameInfo,
        completionHandler: @escaping () -> Void
    ) {
        let alert = UIAlertController(title: "Bếp Mèo Sakura", message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "Đóng", style: .default) { _ in
            completionHandler()
        })
        present(alert, animated: true)
    }

    func webView(
        _ webView: WKWebView,
        runJavaScriptConfirmPanelWithMessage message: String,
        initiatedByFrame frame: WKFrameInfo,
        completionHandler: @escaping (Bool) -> Void
    ) {
        let alert = UIAlertController(title: "Bếp Mèo Sakura", message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "Hủy", style: .cancel) { _ in
            completionHandler(false)
        })
        alert.addAction(UIAlertAction(title: "Đồng ý", style: .default) { _ in
            completionHandler(true)
        })
        present(alert, animated: true)
    }

    func webView(
        _ webView: WKWebView,
        requestMediaCapturePermissionFor origin: WKSecurityOrigin,
        initiatedByFrame frame: WKFrameInfo,
        type: WKMediaCaptureType,
        decisionHandler: @escaping (WKPermissionDecision) -> Void
    ) {
        if origin.protocol.lowercased() == "app" {
            decisionHandler(.grant)
        } else {
            decisionHandler(.prompt)
        }
    }
}
