import Foundation
import WebKit

final class LocalBundleSchemeHandler: NSObject, WKURLSchemeHandler {
    private let taskLock = NSLock()
    private var activeTasks = Set<ObjectIdentifier>()

    func webView(_ webView: WKWebView, start urlSchemeTask: WKURLSchemeTask) {
        guard let url = urlSchemeTask.request.url else {
            respondText(task: urlSchemeTask, statusCode: 400, body: "Invalid URL")
            return
        }

        let rawPath = url.path

        if rawPath == "/api/health" {
            let data = SQLiteDatabase.shared.healthCheckData()
            respond(
                task: urlSchemeTask,
                url: url,
                statusCode: 200,
                mimeType: "application/json; charset=utf-8",
                data: data
            )
            return
        }

        if rawPath.hasPrefix("/api/") {
            let taskKey = ObjectIdentifier(urlSchemeTask)
            taskLock.lock()
            activeTasks.insert(taskKey)
            taskLock.unlock()

            let method = urlSchemeTask.request.httpMethod ?? "GET"
            let pathWithQuery: String
            if let query = url.query, !query.isEmpty {
                pathWithQuery = "\(rawPath)?\(query)"
            } else {
                pathWithQuery = rawPath
            }
            let bodyJson = urlSchemeTask.request.httpBody.flatMap { String(data: $0, encoding: .utf8) }

            SQLiteDatabase.shared.handleRequest(method: method, path: pathWithQuery, bodyJson: bodyJson) { [weak self] status, jsonString in
                DispatchQueue.main.async {
                    guard let self = self else { return }
                    self.taskLock.lock()
                    let isActive = self.activeTasks.remove(taskKey) != nil
                    self.taskLock.unlock()
                    guard isActive else { return }

                    self.respond(
                        task: urlSchemeTask,
                        url: url,
                        statusCode: status,
                        mimeType: "application/json; charset=utf-8",
                        data: Data(jsonString.utf8)
                    )
                }
            }
            return
        }

        guard let bundleRoot = Bundle.main.url(forResource: "WebBundle", withExtension: nil)?.standardizedFileURL else {
            respondText(task: urlSchemeTask, statusCode: 500, body: "Missing WebBundle")
            return
        }

        var relativePath = rawPath.removingPercentEncoding ?? rawPath
        while relativePath.hasPrefix("/") {
            relativePath.removeFirst()
        }
        if relativePath.isEmpty {
            relativePath = "index.html"
        }

        let baseDirPath = bundleRoot.path
        let candidateURL = bundleRoot.appendingPathComponent(relativePath).standardizedFileURL
        let candidatePath = candidateURL.path

        guard candidatePath == baseDirPath || candidatePath.hasPrefix(baseDirPath + "/") else {
            respondText(task: urlSchemeTask, statusCode: 403, body: "Forbidden")
            return
        }

        let fileManager = FileManager.default
        var isDirectory: ObjCBool = false
        if fileManager.fileExists(atPath: candidatePath, isDirectory: &isDirectory),
           !isDirectory.boolValue,
           let data = try? Data(contentsOf: candidateURL) {
            let mimeType = Self.mimeType(forPathExtension: candidateURL.pathExtension)
            respond(task: urlSchemeTask, url: url, statusCode: 200, mimeType: mimeType, data: data)
            return
        }

        let pathExt = URL(fileURLWithPath: relativePath).pathExtension
        if pathExt.isEmpty {
            let indexURL = bundleRoot.appendingPathComponent("index.html").standardizedFileURL
            if let indexData = try? Data(contentsOf: indexURL) {
                respond(
                    task: urlSchemeTask,
                    url: url,
                    statusCode: 200,
                    mimeType: "text/html; charset=utf-8",
                    data: indexData
                )
                return
            }
        }

        respondText(task: urlSchemeTask, statusCode: 404, body: "Not Found")
    }

    func webView(_ webView: WKWebView, stop urlSchemeTask: WKURLSchemeTask) {
        let taskKey = ObjectIdentifier(urlSchemeTask)
        taskLock.lock()
        activeTasks.remove(taskKey)
        taskLock.unlock()
    }

    private func respond(
        task: WKURLSchemeTask,
        url: URL,
        statusCode: Int,
        mimeType: String,
        data: Data
    ) {
        let headers: [String: String] = [
            "Content-Type": mimeType,
            "Content-Length": "\(data.count)",
            "Access-Control-Allow-Origin": "*",
            "Cache-Control": "no-cache"
        ]
        guard let response = HTTPURLResponse(
            url: url,
            statusCode: statusCode,
            httpVersion: "HTTP/1.1",
            headerFields: headers
        ) else {
            task.didFailWithError(NSError(domain: "LocalBundleSchemeHandler", code: statusCode))
            return
        }
        task.didReceive(response)
        task.didReceive(data)
        task.didFinish()
    }

    private func respondText(task: WKURLSchemeTask, statusCode: Int, body: String) {
        let fallbackURL = task.request.url ?? URL(string: "app://localhost/")!
        respond(
            task: task,
            url: fallbackURL,
            statusCode: statusCode,
            mimeType: "text/plain; charset=utf-8",
            data: Data(body.utf8)
        )
    }

    private static func mimeType(forPathExtension ext: String) -> String {
        switch ext.lowercased() {
        case "html", "htm":
            return "text/html; charset=utf-8"
        case "js", "mjs":
            return "application/javascript; charset=utf-8"
        case "css":
            return "text/css; charset=utf-8"
        case "json":
            return "application/json; charset=utf-8"
        case "svg":
            return "image/svg+xml"
        case "png":
            return "image/png"
        case "jpg", "jpeg":
            return "image/jpeg"
        case "webp":
            return "image/webp"
        case "gif":
            return "image/gif"
        case "ico":
            return "image/x-icon"
        case "woff":
            return "font/woff"
        case "woff2":
            return "font/woff2"
        case "ttf":
            return "font/ttf"
        case "otf":
            return "font/otf"
        case "mp3":
            return "audio/mpeg"
        case "wav":
            return "audio/wav"
        case "txt":
            return "text/plain; charset=utf-8"
        case "webmanifest":
            return "application/manifest+json; charset=utf-8"
        default:
            return "application/octet-stream"
        }
    }
}
