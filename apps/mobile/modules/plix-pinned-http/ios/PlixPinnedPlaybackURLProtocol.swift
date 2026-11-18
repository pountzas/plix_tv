import CryptoKit
import Foundation

final class PlixPinnedPlaybackURLProtocol: URLProtocol {
  private var dataTask: URLSessionDataTask?
  private var pinSession: URLSession?

  override class func canInit(with request: URLRequest) -> Bool {
    guard let url = request.url, url.host == "127.0.0.1" else {
      return false
    }
    return url.path.hasPrefix("/plix-playback/")
  }

  override class func canonicalRequest(for request: URLRequest) -> URLRequest {
    request
  }

  override func startLoading() {
    guard let url = request.url else {
      client?.urlProtocolDidFinishWithError(self, error: URLError(.badURL))
      return
    }
    let parts = url.pathComponents
    guard parts.count >= 3, parts[1] == "plix-playback" else {
      client?.urlProtocolDidFinishWithError(self, error: URLError(.fileDoesNotExist))
      return
    }
    let routeId = parts[2]
    guard let route = PinnedPlaybackRegistry.shared.route(for: routeId) else {
      client?.urlProtocolDidFinishWithError(self, error: URLError(.fileDoesNotExist))
      return
    }
    var upstream = URLRequest(url: route.upstreamUrl)
    upstream.httpMethod = "GET"
    route.headers.forEach { upstream.setValue($1, forHTTPHeaderField: $0) }
    if let range = request.value(forHTTPHeaderField: "Range") {
      upstream.setValue(range, forHTTPHeaderField: "Range")
    }
    let delegate = PinnedPlaybackSessionDelegate(
      expectedSha256: route.certSha256,
      onReceiveResponse: { [weak self] response in
        guard let self else { return }
        self.client?.urlProtocol(self, didReceive: response, cacheStoragePolicy: .notAllowed)
      },
      onReceiveData: { [weak self] data in
        guard let self else { return }
        self.client?.urlProtocol(self, didLoad: data)
      },
      onComplete: { [weak self] error in
        guard let self else { return }
        if let error {
          self.client?.urlProtocolDidFinishWithError(self, error: error)
        } else {
          self.client?.urlProtocolDidFinishLoading(self)
        }
      },
    )
    let session = URLSession(configuration: .ephemeral, delegate: delegate, delegateQueue: nil)
    pinSession = session
    dataTask = session.dataTask(with: upstream)
    dataTask?.resume()
  }

  override func stopLoading() {
    dataTask?.cancel()
    pinSession?.invalidateAndCancel()
    dataTask = nil
    pinSession = nil
  }
}

private final class PinnedPlaybackSessionDelegate: NSObject, URLSessionDataDelegate {
  private let expectedSha256: String
  private let onReceiveResponse: (URLResponse) -> Void
  private let onReceiveData: (Data) -> Void
  private let onComplete: (Error?) -> Void

  init(
    expectedSha256: String,
    onReceiveResponse: @escaping (URLResponse) -> Void,
    onReceiveData: @escaping (Data) -> Void,
    onComplete: @escaping (Error?) -> Void,
  ) {
    self.expectedSha256 = expectedSha256
    self.onReceiveResponse = onReceiveResponse
    self.onReceiveData = onReceiveData
    self.onComplete = onComplete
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
    if got != expectedSha256 {
      completionHandler(.cancelAuthenticationChallenge, nil)
      return
    }
    completionHandler(.useCredential, URLCredential(trust: trust))
  }

  func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive response: URLResponse) {
    onReceiveResponse(response)
  }

  func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive data: Data) {
    onReceiveData(data)
  }

  func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
    onComplete(error)
  }
}

private func leafSha256Hex(_ certificate: SecCertificate) -> String? {
  let data = SecCertificateCopyData(certificate) as Data
  let digest = SHA256.hash(data: data)
  return digest.map { String(format: "%02x", $0) }.joined()
}