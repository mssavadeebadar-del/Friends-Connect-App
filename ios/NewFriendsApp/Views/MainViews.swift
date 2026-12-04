import CoreLocation
import SocketIO
import SwiftUI

struct ActiveCallItem: Identifiable {
    let id = UUID()
    let sessionId: String?
    let title: String
    let subtitle: String
    let serverUrl: String
    let token: String
    let enableVideo: Bool
}

final class LocationObserver: NSObject, ObservableObject, CLLocationManagerDelegate {
    private let manager = CLLocationManager()
    @Published var coordinate: CLLocationCoordinate2D?

    override init() {
        super.init()
        manager.delegate = self
        manager.requestWhenInUseAuthorization()
        manager.startUpdatingLocation()
    }

    func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        coordinate = locations.last?.coordinate
        manager.stopUpdatingLocation()
    }
}

struct OtpLoginView: View {
    let onAuthenticated: (UserModel) -> Void

    @State private var phone = "+91"
    @State private var otp = ""
    @State private var displayName = ""
    @State private var role = "NORMAL_USER"
    @State private var otpSent = false
    @State private var status = ""

    var body: some View {
        VStack(spacing: 16) {
            Text("New Friends App")
                .font(.largeTitle.bold())
            Text("Random Audio Friends, Nearby Events & Celebrity Video Calls")
                .font(.caption)
                .foregroundColor(.secondary)

            Picker("Account Type", selection: $role) {
                Text("User").tag("NORMAL_USER")
                Text("Organization").tag("ORGANIZATION")
                Text("Celebrity").tag("CELEBRITY")
            }
            .pickerStyle(.segmented)

            TextField("Mobile Number", text: $phone)
                .textFieldStyle(.roundedBorder)
            TextField("Display Name", text: $displayName)
                .textFieldStyle(.roundedBorder)

            if !otpSent {
                Button("Send OTP") {
                    Task {
                        do {
                            let res: SendOtpResponse = try await ApiClient.shared.request(
                                "auth/otp/send",
                                method: "POST",
                                body: ["phone": phone]
                            )
                            otpSent = true
                            status = "OTP Sent \(res.devOtpHint.map { "(Dev: \($0))" } ?? "")"
                        } catch {
                            status = error.localizedDescription
                        }
                    }
                }
                .buttonStyle(.borderedProminent)
            } else {
                TextField("6-Digit OTP", text: $otp)
                    .textFieldStyle(.roundedBorder)
                Button("Verify & Continue") {
                    Task {
                        do {
                            let res: AuthResponse = try await ApiClient.shared.request(
                                "auth/otp/verify",
                                method: "POST",
                                body: [
                                    "phone": phone,
                                    "otp": otp,
                                    "role": role,
                                    "displayName": displayName
                                ]
                            )
                            ApiClient.shared.accessToken = res.accessToken
                            onAuthenticated(res.user)
                        } catch {
                            status = error.localizedDescription
                        }
                    }
                }
                .buttonStyle(.borderedProminent)
            }

            if !status.isEmpty {
                Text(status).font(.footnote).foregroundColor(.indigo)
            }
        }
        .padding(24)
    }
}

struct MainTabView: View {
    let user: UserModel
    let onLogout: () -> Void

    @StateObject private var location = LocationObserver()
    @State private var events: [EventModel] = []
    @State private var celebrities: [CelebrityModel] = []
    @State private var activeCall: ActiveCallItem?
    @State private var waitingRandom = false
    @State private var statusBanner = ""
    @State private var isPremium: Bool
    @State private var socketManager: SocketManager?
    @State private var socket: SocketIOClient?

    init(user: UserModel, onLogout: @escaping () -> Void) {
        self.user = user
        self.onLogout = onLogout
        _isPremium = State(initialValue: user.isPremium)
    }

    var body: some View {
        TabView {
            // 1. Random Friends Connect (Audio-Only)
            NavigationStack {
                VStack(spacing: 20) {
                    Text("Connect Randomly with Online Friends")
                        .font(.title3.bold())
                    Text("Audio Call Only • Encrypted Live Voice")
                        .font(.caption)
                        .foregroundColor(.secondary)

                    Button(waitingRandom ? "Waiting for Friend... (Cancel)" : "Connect Random Friend") {
                        if waitingRandom {
                            socket?.emit("random:leave")
                            waitingRandom = false
                        } else {
                            socket?.emit("random:join")
                        }
                    }
                    .buttonStyle(.borderedProminent)
                }
                .navigationTitle("Friends Audio")
                .toolbar {
                    Button("Logout", action: onLogout)
                }
            }
            .tabItem { Label("Friends", systemImage: "phone.fill") }

            // 2. Location-Based Events
            NavigationStack {
                List(events) { ev in
                    VStack(alignment: .leading, spacing: 6) {
                        Text(ev.title).font(.headline)
                        Text("\(ev.venueName), \(ev.city)").font(.caption).foregroundColor(.secondary)
                        if let tier = ev.ticketTiers.first {
                            Button("Book \(tier.name) (₹\(tier.priceInPaise / 100))") {
                                Task {
                                    let _: [String: String]? = try? await ApiClient.shared.request(
                                        "events/\(ev.id)/book",
                                        method: "POST",
                                        body: ["tierId": tier.id, "quantity": 1]
                                    )
                                    statusBanner = "Ticket booked for \(ev.title)!"
                                }
                            }
                            .buttonStyle(.bordered)
                        }
                    }
                }
                .navigationTitle("Nearby Events")
            }
            .tabItem { Label("Events", systemImage: "calendar") }

            // 3. Celebrities (Photos, Videos, Premium Audio & Video Call)
            NavigationStack {
                List {
                    if !isPremium {
                        Button("Upgrade to Premium (Unlock Audio & Video Calls)") {
                            Task {
                                let _: [String: String]? = try? await ApiClient.shared.request(
                                    "subscriptions/checkout",
                                    method: "POST",
                                    body: ["planCode": "PREMIUM_MONTHLY", "provider": "APPLE_IAP"]
                                )
                                isPremium = true
                                statusBanner = "Premium activated!"
                            }
                        }
                        .buttonStyle(.borderedProminent)
                    }

                    ForEach(celebrities) { celeb in
                        VStack(alignment: .leading, spacing: 8) {
                            Text("\(celeb.stageName) • \(celeb.availability)").font(.headline)
                            Text(celeb.bio).font(.caption)
                            HStack {
                                Button("Audio Call") {
                                    startCelebrityCall(celeb, mode: "AUDIO")
                                }
                                .buttonStyle(.bordered)

                                Button("Video Call") {
                                    startCelebrityCall(celeb, mode: "VIDEO")
                                }
                                .buttonStyle(.borderedProminent)
                            }
                        }
                        .padding(.vertical, 4)
                    }
                }
                .navigationTitle("Celebrities")
            }
            .tabItem { Label("Celebrities", systemImage: "video.fill") }

            // 4. Customer Support (Text Chat & Audio Call)
            SupportView { rtc in
                activeCall = ActiveCallItem(
                    sessionId: nil,
                    title: "Customer Care",
                    subtitle: "Audio-Only Support",
                    serverUrl: rtc.serverUrl,
                    token: rtc.token,
                    enableVideo: false
                )
            }
            .tabItem { Label("Support", systemImage: "headphones") }
        }
        .fullScreenCover(item: $activeCall) { call in
            RtcCallView(
                title: call.title,
                subtitle: call.subtitle,
                serverUrl: call.serverUrl,
                token: call.token,
                enableVideo: call.enableVideo
            ) {
                activeCall = nil
            }
        }
        .task {
            await loadData()
            connectSocket()
        }
    }

    private func loadData() async {
        let lat = location.coordinate?.latitude
        let lng = location.coordinate?.longitude
        let path = (lat != nil && lng != nil) ? "events?lat=\(lat!)&lng=\(lng!)&radiusKm=100" : "events"
        if let evRes: EventsResponse = try? await ApiClient.shared.request(path) {
            events = evRes.events
        }
        if let celRes: CelebritiesResponse = try? await ApiClient.shared.request("celebrities") {
            celebrities = celRes.celebrities
        }
    }

    private func startCelebrityCall(_ celeb: CelebrityModel, mode: String) {
        Task {
            do {
                let res: CelebrityCallResponse = try await ApiClient.shared.request(
                    "celebrities/\(celeb.id)/call",
                    method: "POST",
                    body: ["mode": mode]
                )
                activeCall = ActiveCallItem(
                    sessionId: res.session.id,
                    title: celeb.stageName,
                    subtitle: mode == "VIDEO" ? "Celebrity HD Video Call" : "Celebrity Audio Call",
                    serverUrl: res.rtc.serverUrl,
                    token: res.rtc.token,
                    enableVideo: mode == "VIDEO"
                )
            } catch {
                statusBanner = error.localizedDescription
            }
        }
    }

    private func connectSocket() {
        guard let token = ApiClient.shared.accessToken else { return }
        let manager = SocketManager(
            socketURL: AppConfig.socketURL,
            config: [.connectParams(["token": token])]
        )
        let client = manager.defaultSocket
        client.on("random:waiting") { _, _ in waitingRandom = true }
        client.on("random:matched") { data, _ in
            waitingRandom = false
            guard let dict = data.first as? [String: Any],
                  let rtc = dict["rtc"] as? [String: Any],
                  let peer = dict["peer"] as? [String: Any],
                  let token = rtc["token"] as? String,
                  let serverUrl = rtc["serverUrl"] as? String else { return }

            activeCall = ActiveCallItem(
                sessionId: dict["sessionId"] as? String,
                title: "Random Friend: \(peer["displayName"] as? String ?? "Friend")",
                subtitle: "Audio-Only Call",
                serverUrl: serverUrl,
                token: token,
                enableVideo: false
            )
        }
        client.connect()
        socketManager = manager
        socket = client
    }
}

struct SupportView: View {
    let onStartAudio: (RtcTokenModel) -> Void

    @State private var tickets: [SupportTicketModel] = []
    @State private var messages: [SupportMessageModel] = []
    @State private var subject = ""
    @State private var messageText = ""

    var body: some View {
        NavigationStack {
            VStack(spacing: 12) {
                if let active = tickets.first {
                    Button("Call Customer Care (Audio)") {
                        Task {
                            if let res: SupportAudioResponse = try? await ApiClient.shared.request(
                                "support/tickets/\(active.id)/audio-call",
                                method: "POST"
                            ) {
                                onStartAudio(res.rtc)
                            }
                        }
                    }
                    .buttonStyle(.borderedProminent)

                    List(messages) { msg in
                        Text(msg.body)
                    }

                    HStack {
                        TextField("Message...", text: $messageText)
                            .textFieldStyle(.roundedBorder)
                        Button("Send") {
                            Task {
                                let _: [String: String]? = try? await ApiClient.shared.request(
                                    "support/tickets/\(active.id)/messages",
                                    method: "POST",
                                    body: ["body": messageText]
                                )
                                messageText = ""
                                if let res: SupportMessagesResponse = try? await ApiClient.shared.request(
                                    "support/tickets/\(active.id)/messages"
                                ) {
                                    messages = res.messages
                                }
                            }
                        }
                    }
                    .padding(.horizontal)
                } else {
                    TextField("Support Topic", text: $subject).textFieldStyle(.roundedBorder)
                    TextField("Describe your issue", text: $messageText).textFieldStyle(.roundedBorder)
                    Button("Start Support Chat") {
                        Task {
                            let _: [String: String]? = try? await ApiClient.shared.request(
                                "support/tickets",
                                method: "POST",
                                body: ["subject": subject, "initialMessage": messageText]
                            )
                            await loadTickets()
                        }
                    }
                    .buttonStyle(.borderedProminent)
                }
            }
            .padding()
            .navigationTitle("Customer Care")
            .task { await loadTickets() }
        }
    }

    private func loadTickets() async {
        if let res: SupportTicketsResponse = try? await ApiClient.shared.request("support/tickets") {
            tickets = res.tickets
            if let first = tickets.first,
               let msgRes: SupportMessagesResponse = try? await ApiClient.shared.request(
                   "support/tickets/\(first.id)/messages"
               ) {
                messages = msgRes.messages
            }
        }
    }
}
