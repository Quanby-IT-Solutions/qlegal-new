package com.quanbyit.qlegal

import android.view.WindowManager
import io.flutter.embedding.android.FlutterFragmentActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel

/**
 * HRD-1 / SEC-06 — the Android half of the screen-capture matrix.
 *
 * `FLAG_SECURE` blocks screenshots and screen recording and blanks the app-switcher
 * preview. There is no iOS counterpart, which is the documented gap in
 * `docs/security/hrd-1-screenshot-matrix.md`.
 *
 * The flag is set and cleared by [QProtectedSurface]'s lifecycle rather than held for the
 * whole session: leaving it on would stop a user screenshotting a help article, and for a
 * senior user the screenshot is the help channel (SF-27).
 */
/**
 * **A `FlutterFragmentActivity`, which `local_auth` requires** (`WN-143`).
 *
 * The biometric prompt is a `BiometricPrompt`, and that is a fragment: against a plain
 * `FlutterActivity` the plugin throws `no_fragment_activity` the first time a user taps
 * unlock — at runtime, on a device, not at build time. Changing the base class is the
 * documented requirement and costs nothing else here.
 */
class MainActivity : FlutterFragmentActivity() {
    private companion object {
        const val CHANNEL = "ph.qlegal.mobile/screen_capture"
    }

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)

        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, CHANNEL)
            .setMethodCallHandler { call, result ->
                when (call.method) {
                    "setSecure" -> {
                        val secure = call.argument<Boolean>("secure") ?: false
                        // On the UI thread: window flags are not thread-safe, and the
                        // channel handler is not guaranteed to be on it.
                        runOnUiThread {
                            if (secure) {
                                window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
                            } else {
                                window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
                            }
                        }
                        result.success(null)
                    }
                    else -> result.notImplemented()
                }
            }
    }
}
