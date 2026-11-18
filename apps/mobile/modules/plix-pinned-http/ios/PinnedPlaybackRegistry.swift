import Foundation

struct PinnedPlaybackRoute {
  let upstreamUrl: URL
  let headers: [String: String]
  let certSha256: String
}

final class PinnedPlaybackRegistry {
  static let shared = PinnedPlaybackRegistry()
  private var routes: [String: PinnedPlaybackRoute] = [:]
  private let lock = NSLock()

  func register(id: String, upstreamUrl: URL, headers: [String: String], certSha256: String) {
    lock.lock()
    routes[id] = PinnedPlaybackRoute(upstreamUrl: upstreamUrl, headers: headers, certSha256: certSha256)
    lock.unlock()
  }

  func route(for id: String) -> PinnedPlaybackRoute? {
    lock.lock()
    defer { lock.unlock() }
    return routes[id]
  }

  func localUrl(upstreamUrl: String, headers: [String: String], certSha256: String?) throws -> String {
    let pin = certSha256?.trimmingCharacters(in: .whitespacesAndNewlines).lowercased() ?? ""
    guard !pin.isEmpty, let url = URL(string: upstreamUrl) else {
      throw NSError(
        domain: "PlixPinnedHttp",
        code: 2,
        userInfo: [NSLocalizedDescriptionKey: "cert pin required for pinned playback"],
      )
    }
    let id = UUID().uuidString
    register(id: id, upstreamUrl: url, headers: headers, certSha256: pin)
    return "http://127.0.0.1/plix-playback/\(id)"
  }
}