import Foundation

enum AppConfig {
    static let apiBaseURL = URL(string: "http://localhost:4000/api/v1")!
    static let socketURL = URL(string: "http://localhost:4000")!
}

struct UserModel: Codable, Identifiable {
    let id: String
    let phone: String?
    let displayName: String
    let role: String
    let status: String
    let verificationStatus: String
    let isPremium: Bool
    let city: String?
}

struct AuthResponse: Codable {
    let accessToken: String
    let refreshToken: String
    let user: UserModel
}

struct SendOtpResponse: Codable {
    let sent: Bool
    let devOtpHint: String?
}

struct TicketTierModel: Codable, Identifiable {
    let id: String
    let name: String
    let priceInPaise: Int
    let availableSeats: Int
}

struct EventModel: Codable, Identifiable {
    let id: String
    let title: String
    let category: String
    let venueName: String
    let city: String
    let distanceKm: Double?
    let ticketTiers: [TicketTierModel]
}

struct EventsResponse: Codable {
    let events: [EventModel]
}

struct CelebrityMediaModel: Codable, Identifiable {
    let id: String
    let mediaType: String
    let mediaUrl: String
    let caption: String?
}

struct CelebrityModel: Codable, Identifiable {
    let id: String
    let stageName: String
    let category: String
    let bio: String
    let availability: String
    let acceptsAudioCalls: Bool
    let acceptsVideoCalls: Bool
    let media: [CelebrityMediaModel]
}

struct CelebritiesResponse: Codable {
    let celebrities: [CelebrityModel]
}

struct RtcTokenModel: Codable {
    let token: String
    let serverUrl: String
}

struct CallSessionModel: Codable {
    let id: String
    let callType: String
    let rtcRoomId: String
}

struct CelebrityCallResponse: Codable {
    let session: CallSessionModel
    let rtc: RtcTokenModel
}

struct SupportTicketModel: Codable, Identifiable {
    let id: String
    let subject: String
    let status: String
}

struct SupportTicketsResponse: Codable {
    let tickets: [SupportTicketModel]
}

struct SupportMessageModel: Codable, Identifiable {
    let id: String
    let body: String
}

struct SupportMessagesResponse: Codable {
    let messages: [SupportMessageModel]
}

struct SupportAudioResponse: Codable {
    let roomId: String
    let rtc: RtcTokenModel
}

final class ApiClient {
    static let shared = ApiClient()
    var accessToken: String?

    private init() {}

    func request<T: Decodable>(_ path: String, method: String = "GET", body: [String: Any]? = nil) async throws -> T {
        let url = AppConfig.apiBaseURL.appendingPathComponent(path)
        var req = URLRequest(url: url)
        req.httpMethod = method
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        if let token = accessToken {
            req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        }
        if let body {
            req.httpBody = try JSONSerialization.data(withJSONObject: body)
        }

        let (data, response) = try await URLSession.shared.data(for: req)
        guard let http = response as? HTTPURLResponse, (200...299).contains(http.statusCode) else {
            let errObj = try? JSONSerialization.jsonObject(with: data) as? [String: Any]
            let msg = errObj?["error"] as? String ?? "Request failed"
            throw NSError(domain: "ApiClient", code: 1, userInfo: [NSLocalizedDescriptionKey: msg])
        }
        return try JSONDecoder().decode(T.self, from: data)
    }
}
