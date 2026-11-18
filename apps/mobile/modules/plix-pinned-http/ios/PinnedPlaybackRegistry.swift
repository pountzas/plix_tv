import CryptoKit
import Foundation
import Network

private struct PinnedPlaybackRoute {
  let upstreamUrl: URL
  let headers: [String: String]
  let certSha256: String
}

final class PinnedPlaybackProxy {
  static let shared = PinnedPlaybackProxy()

  private let queue = DispatchQueue(label: "plix.pinned-playback-proxy")
  private var routes: [String: PinnedPlaybackRoute] = [:]
  private var listener: NWListener?
  private var listeningPort: UInt16 = 0
  private let lock = NSLock()

  func localUrl(upstreamUrl: String, headers: [String: String], certSha256: String?) throws -> String {
    let pin = certSha256?.trimmingCharacters(in: .whitespacesAndNewlines).lowercased() ?? ""
    guard !pin.isEmpty, let url = URL(string: upstreamUrl) else {
      throw NSError(
        domain: "PlixPinnedHttp",
        code: 2,
        userInfo: [NSLocalizedDescriptionKey: "cert pin required for pinned playback"],
      )
    }
    try ensureListener()
    let id = UUID().uuidString
    lock.lock()
    routes[id] = PinnedPlaybackRoute(upstreamUrl: url, headers: headers, certSha256: pin)
    lock.unlock()
    let port = listeningPort
    guard port > 0 else {
      throw NSError(
        domain: "PlixPinnedHttp",
        code: 3,
        userInfo: [NSLocalizedDescriptionKey: "playback proxy not listening"],
      )
    }
    return "http://127.0.0.1:\(port)/\(id)"
  }

  private func route(for id: String) -> PinnedPlaybackRoute? {
    lock.lock()
    defer { lock.unlock() }
    return routes[id]
  }

  private func ensureListener() throws {
    if listener != nil, listeningPort > 0 {
      return
    }
    let parameters = NWParameters.tcp
    parameters.acceptLocalOnly = true
    parameters.requiredInterfaceType = .loopback
    let listener = try NWListener(using: parameters, on: .any)
    let ready = DispatchSemaphore(value: 0)
    listener.stateUpdateHandler = { [weak self] state in
      switch state {
      case .ready:
        if let port = listener.port?.rawValue, port > 0 {
          self?.listeningPort = port
          ready.signal()
        }
      case .failed(let error):
        NSLog("Plix pinned playback listener failed: \(error)")
      default:
        break
      }
    }
    listener.newConnectionHandler = { [weak self] connection in
      self?.handle(connection)
    }
    listener.start(queue: queue)
    self.listener = listener
    if ready.wait(timeout: .now() + 2) == .timedOut || listeningPort == 0 {
      throw NSError(
        domain: "PlixPinnedHttp",
        code: 4,
        userInfo: [NSLocalizedDescriptionKey: "playback proxy failed to bind"],
      )
    }
  }

  private func handle(_ connection: NWConnection) {
    connection.start(queue: queue)
    receiveRequest(on: connection, buffer: Data())
  }

  private func receiveRequest(on connection: NWConnection, buffer: Data) {
    connection.receive(minimumIncompleteLength: 1, maximumLength: 65_536) { [weak self] data, _, isComplete, error in
      guard let self else { return }
      if let error {
        connection.cancel()
        NSLog("Plix playback proxy read error: \(error)")
        return
      }
      var next = buffer
      if let data {
        next.append(data)
      }
      guard let headerEnd = next.range(of: Data("\r\n\r\n".utf8)) else {
        if isComplete {
          connection.cancel()
          return
        }
        self.receiveRequest(on: connection, buffer: next)
        return
      }
      let headerData = next.subdata(in: 0..<headerEnd.lowerBound)
      guard let headerText = String(data: headerData, encoding: .utf8) else {
        self.sendTextResponse(connection, status: 400, body: "bad request")
        return
      }
      guard
        let parsed = Self.parseRequest(headerText),
        let route = self.route(for: parsed.routeId)
      else {
        self.sendTextResponse(connection, status: 404, body: "unknown route")
        return
      }
      self.fetchUpstream(
        route: route,
        range: parsed.range,
        connection: connection,
      )
    }
  }

  private static func parseRequest(_ headers: String) -> (routeId: String, range: String?)? {
    let lines = headers.split(separator: "\r\n", omittingEmptySubsequences: false)
    guard let requestLine = lines.first else { return nil }
    let parts = requestLine.split(separator: " ")
    guard parts.count >= 2 else { return nil }
    let path = String(parts[1])
    let routeId = path.trimmingCharacters(in: CharacterSet(charactersIn: "/")).components(separatedBy: "?").first ?? ""
    guard !routeId.isEmpty else { return nil }
    var range: String?
    for line in lines.dropFirst() {
      let lower = line.lowercased()
      if lower.hasPrefix("range:") {
        range = String(line.dropFirst("range:".count)).trimmingCharacters(in: .whitespaces)
      }
    }
    return (routeId, range)
  }

  private func fetchUpstream(route: PinnedPlaybackRoute, range: String?, connection: NWConnection) {
    var upstream = URLRequest(url: route.upstreamUrl)
    upstream.httpMethod = "GET"
    route.headers.forEach { upstream.setValue($1, forHTTPHeaderField: $0) }
    if let range {
      upstream.setValue(range, forHTTPHeaderField: "Range")
    }
    let streamer = UpstreamHttpStreamer(connection: connection)
    let delegate = PinnedUpstreamSessionDelegate(
      expectedSha256: route.certSha256,
      streamer: streamer,
    )
    let session = URLSession(configuration: .ephemeral, delegate: delegate, delegateQueue: nil)
    delegate.retainSession(session)
    let task = session.dataTask(with: upstream)
    task.resume()
  }

  private func sendTextResponse(_ connection: NWConnection, status: Int, body: String) {
    let payload = Data(body.utf8)
    var header =
      "HTTP/1.1 \(status) \(Self.reasonPhrase(status))\r\n" +
      "Content-Type: text/plain\r\n" +
      "Content-Length: \(payload.count)\r\n" +
      "Connection: close\r\n\r\n"
    connection.send(content: Data(header.utf8), completion: .contentProcessed { _ in
      connection.send(content: payload, completion: .contentProcessed { _ in
        connection.cancel()
      })
    })
  }

  private static func reasonPhrase(_ status: Int) -> String {
    switch status {
    case 200: return "OK"
    case 206: return "Partial Content"
    case 400: return "Bad Request"
    case 404: return "Not Found"
    case 502: return "Bad Gateway"
    default: return "Error"
    }
  }
}

private final class UpstreamHttpStreamer {
  private let connection: NWConnection
  private var headerSent = false
  private let sendLock = NSLock()

  init(connection: NWConnection) {
    self.connection = connection
  }

  func sendResponse(httpResponse: HTTPURLResponse) {
    sendLock.lock()
    defer { sendLock.unlock() }
    guard !headerSent else { return }
    headerSent = true
    var lines = ["HTTP/1.1 \(httpResponse.statusCode) \(PinnedPlaybackProxy.reasonPhraseForStatus(httpResponse.statusCode))"]
    if let mime = httpResponse.value(forHTTPHeaderField: "Content-Type") {
      lines.append("Content-Type: \(mime)")
    } else {
      lines.append("Content-Type: application/octet-stream")
    }
    if let contentRange = httpResponse.value(forHTTPHeaderField: "Content-Range") {
      lines.append("Content-Range: \(contentRange)")
    }
    if let acceptRanges = httpResponse.value(forHTTPHeaderField: "Accept-Ranges") {
      lines.append("Accept-Ranges: \(acceptRanges)")
    }
    if let length = httpResponse.value(forHTTPHeaderField: "Content-Length") {
      lines.append("Content-Length: \(length)")
    }
    lines.append("Connection: close")
    let header = lines.joined(separator: "\r\n") + "\r\n\r\n"
    connection.send(content: Data(header.utf8), completion: .contentProcessed { _ in })
  }

  func sendBody(chunk: Data) {
    connection.send(content: chunk, completion: .contentProcessed { _ in })
  }

  func finish(error: Error?) {
    if let error {
      if !headerSent {
        let message = (error as NSError).localizedDescription
        let payload = Data(message.utf8)
        let header =
          "HTTP/1.1 502 Bad Gateway\r\n" +
          "Content-Type: text/plain\r\n" +
          "Content-Length: \(payload.count)\r\n" +
          "Connection: close\r\n\r\n"
        connection.send(content: Data(header.utf8), completion: .contentProcessed { _ in
          self.connection.send(content: payload, completion: .contentProcessed { _ in
            self.connection.cancel()
          })
        })
      } else {
        connection.cancel()
      }
      return
    }
    connection.send(content: nil, contentContext: .defaultMessage, isComplete: true, completion: .contentProcessed { _ in
      self.connection.cancel()
    })
  }
}

private extension PinnedPlaybackProxy {
  static func reasonPhraseForStatus(_ status: Int) -> String {
    reasonPhrase(status)
  }
}

private final class PinnedUpstreamSessionDelegate: NSObject, URLSessionDataDelegate {
  private let expectedSha256: String
  private let streamer: UpstreamHttpStreamer
  private var session: URLSession?

  init(expectedSha256: String, streamer: UpstreamHttpStreamer) {
    self.expectedSha256 = expectedSha256
    self.streamer = streamer
  }

  func retainSession(_ session: URLSession) {
    self.session = session
  }

  func urlSession(
    _ session: URLSession,
    didReceive challenge: URLAuthenticationChallenge,
    completionHandler: @escaping (URLSession.AuthChallengeDisposition, URLCredential?) -> Void,
  ) {
    guard challenge.protectionSpace.authenticationMethod == NSURLAuthenticationMethodServerTrust,
          let trust = challenge.protectionSpace.serverTrust,
          let chain = SecTrustCopyCertificateChain(trust) as? [SecCertificate],
          let leaf = chain.first,
          let got = PinnedPlaybackProxy.leafSha256Hex(leaf)
    else {
      completionHandler(.cancelAuthenticationChallenge, nil)
      return
    }
    if got != expectedSha256 {
      completionHandler(.cancelAuthenticationChallenge, nil)
      return
    }
    completionHandler(.useCredential, URLCredential(trust: trust))
  }

  func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive response: URLResponse) {
    guard let http = response as? HTTPURLResponse else {
      streamer.finish(error: URLError(.badServerResponse))
      return
    }
    streamer.sendResponse(httpResponse: http)
  }

  func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive data: Data) {
    streamer.sendBody(chunk: data)
  }

  func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
    streamer.finish(error: error)
    self.session?.invalidateAndCancel()
    self.session = nil
  }
}

extension PinnedPlaybackProxy {
  static func leafSha256Hex(_ certificate: SecCertificate) -> String? {
    let data = SecCertificateCopyData(certificate) as Data
    let digest = SHA256.hash(data: data)
    return digest.map { String(format: "%02x", $0) }.joined()
  }
}

typealias PinnedPlaybackRegistry = PinnedPlaybackProxy