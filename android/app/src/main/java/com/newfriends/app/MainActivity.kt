package com.newfriends.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.*
import com.newfriends.app.network.ApiClient
import com.newfriends.app.network.UserDto
import com.newfriends.app.ui.MainAppScreen
import com.newfriends.app.ui.OtpLoginScreen

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            MaterialTheme(colorScheme = darkColorScheme()) {
                var currentUser by remember { mutableStateOf<UserDto?>(null) }

                if (currentUser == null) {
                    OtpLoginScreen(onAuthenticated = { currentUser = it })
                } else {
                    MainAppScreen(
                        user = currentUser!!,
                        onLogout = {
                            ApiClient.authToken = null
                            currentUser = null
                        }
                    )
                }
            }
        }
    }
}
