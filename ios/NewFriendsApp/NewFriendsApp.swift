import SwiftUI

@main
struct NewFriendsApp: App {
    @State private var currentUser: UserModel?

    var body: some Scene {
        WindowGroup {
            if let user = currentUser {
                MainTabView(user: user) {
                    ApiClient.shared.accessToken = nil
                    currentUser = nil
                }
            } else {
                OtpLoginView { user in
                    currentUser = user
                }
            }
        }
    }
}
