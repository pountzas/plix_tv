import ExpoModulesCore
import Foundation
import CryptoKit

private func leafSha256Hex(_ certificate: SecCertificate) -> String? {
  let data = SecCertificateCopyData(certificate) as Data
  let digest = SHA256.hash(data: data)
  return digest.map { String(format: "%02x", $0) }.joined()
}

public class PlixPinnedHttpModule: Module {
  public func definition() -> ModuleDefinition {
    Name("PlixPinnedHttp")

    OnCreate {
      URLProtocol.registerClass(PlixPinnedPlaybackURLProtocol.self)
    }

    AsyncFunction("fetchAsync") { (url: String, options: [String: Any]) async throws -> [String: Any?] in
      let certSha256 = options["certSha256"] as? String
      let trustOnFirstUse = options["trustOnFirstUse"] as? Bool ?? false
      let method = (options["method"] as? String)?.uppercased() ?? "GET"
      let headers = options["headers"] as? [String: String] ?? [:]
      let body = options["body"] as? String

      guard let requestUrl = URL(string: url) else {
        throw NSError(domain: "PlixPinnedHttp", code: 1, userInfo: [NSLocalizedDescriptionKey: "invalid url"])
      }

      var request = URLRequest(url: requestUrl)
      request.httpMethod = method
      headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
      if let body {
        request.httpBody = body.data(using: .utf8)
      }

      let pinned = certSha256?.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
      let delegate = PinnedSessionDelegate(expectedSha256: pinned, trustOnFirstUse: trustOnFirstUse)
      let session = URLSession(configuration: .ephemeral, delegate: delegate, delegateQueue: nil)

      let (data, response) = try await session.data(for: request)
      let status = (response as? HTTPURLResponse)?.statusCode ?? 0
      let text = String(data: data, encoding: .utf8) ?? ""
      return [
        "status": status,
        "body": text,
        "peerCertSha256": delegate.observedSha256,
      ]
    }

    AsyncFunction("playbackLocalUrlAsync") { (url: String, headers: [String: String], certSha256: String?) async throws -> String in
      try PinnedPlaybackRegistry.shared.localUrl(upstreamUrl: url, headers: headers, certSha256: certSha256)
    }
  }
}

private final class PinnedSessionDelegate: NSObject, URLSessionDelegate {
  let expectedSha256: String?
  let trustOnFirstUse: Bool
  var observedSha256: String?

  init(expectedSha256: String?, trustOnFirstUse: Bool) {
    self.expectedSha256 = expectedSha256
    self.trustOnFirstUse = trustOnFirstUse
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
          let got = leafSha256Hex(leaf)
    else {
      completionHandler(.cancelAuthenticationChallenge, nil)
      return
    }
  observedSha256 = got
    if let expected = expectedSha256, got != expected {
      completionHandler(.cancelAuthenticationChallenge, nil)
      return
    }
    if expectedSha256 == nil && !trustOnFirstUse {
      completionHandler(.cancelAuthenticationChallenge, nil)
      return
    }
    completionHandler(.useCredential, URLCredential(trust: trust))
  }
}