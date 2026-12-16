package com.quanbyit.qlegal

import android.content.ClipData
import android.content.ClipDescription
import android.content.ClipboardManager
import android.content.ContentValues
import android.content.Context
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.os.PersistableBundle
import android.provider.MediaStore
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

        /**
         * DOC-3 / FR-DEL-03 — putting a saved document in the phone's Downloads folder.
         *
         * Android has no counterpart to iOS's `UIFileSharingEnabled`: app storage is
         * private and stays private, so a download written there is on the device and
         * unreachable — reported as "i dont see the downloaded file on my phone". The
         * system Downloads folder is the one place a person goes looking, and on API 29
         * and up `MediaStore` writes there with no permission at all.
         */
        const val DOWNLOADS_CHANNEL = "ph.qlegal.mobile/device_downloads"

        /**
         * MQA-6 — a copied document password must not show in the keyboard's clipboard
         * strip. Android 13 hides the preview of a clip marked sensitive; the extra's key
         * is spelled out for 12L and below, where the constant does not exist yet.
         */
        const val CLIPBOARD_CHANNEL = "ph.qlegal.mobile/clipboard"

        /**
         * The QSIGN signing web view's session cookie. `webview_flutter_android` passes
         * the bare host to `CookieManager.setCookie` and adds no `Secure`, so Android
         * rejected the `__Secure-` session cookie; this sets it with a real URL.
         */
        const val WEBVIEW_COOKIES_CHANNEL = "ph.qlegal.mobile/webview_cookies"

        /** Invite QR (spec §4.13): raise/restore window brightness while the QR is shown. */
        const val BRIGHTNESS_CHANNEL = "ph.notario/screen_brightness"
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

        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, CLIPBOARD_CHANNEL)
            .setMethodCallHandler { call, result ->
                when (call.method) {
                    "copySensitive" -> {
                        val text = call.argument<String>("text")
                        if (text == null) {
                            result.error("invalid", "copySensitive needs text", null)
                            return@setMethodCallHandler
                        }
                        val clip = ClipData.newPlainText("", text)
                        clip.description.extras = PersistableBundle().apply {
                            val key = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                                ClipDescription.EXTRA_IS_SENSITIVE
                            } else {
                                "android.content.extra.IS_SENSITIVE"
                            }
                            putBoolean(key, true)
                        }
                        val clipboard =
                            getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                        clipboard.setPrimaryClip(clip)
                        result.success(null)
                    }
                    else -> result.notImplemented()
                }
            }

        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, DOWNLOADS_CHANNEL)
            .setMethodCallHandler { call, result ->
                when (call.method) {
                    "saveToDownloads" -> {
                        val name = call.argument<String>("fileName")
                        val bytes = call.argument<ByteArray>("bytes")
                        if (name.isNullOrBlank() || bytes == null) {
                            result.error(
                                "invalid",
                                "saveToDownloads needs a fileName and bytes",
                                null,
                            )
                            return@setMethodCallHandler
                        }
                        try {
                            result.success(saveToDownloads(name, bytes))
                        } catch (error: Exception) {
                            // Answered rather than thrown: the app-private copy has
                            // already been written, so failing to *publish* a second copy
                            // is not a failed download. Dart reports null as "kept in the
                            // app" rather than as an error.
                            result.success(null)
                        }
                    }
                    else -> result.notImplemented()
                }
            }

        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, WEBVIEW_COOKIES_CHANNEL)
            .setMethodCallHandler { call, result ->
                when (call.method) {
                    "setSessionCookie" -> {
                        val url = call.argument<String>("url")
                        val cookie = call.argument<String>("cookie")
                        if (url.isNullOrBlank() || cookie.isNullOrBlank()) {
                            result.error(
                                "invalid",
                                "setSessionCookie needs a url and a cookie",
                                null,
                            )
                            return@setMethodCallHandler
                        }
                        try {
                            val cookies = android.webkit.CookieManager.getInstance()
                            cookies.setCookie(url, cookie) { ok ->
                                cookies.flush()
                                result.success(ok)
                            }
                        } catch (error: Exception) {
                            // Never echo the arguments: the cookie is the session.
                            result.error("cookie_failed", error.javaClass.simpleName, null)
                        }
                    }
                    else -> result.notImplemented()
                }
            }

        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, BRIGHTNESS_CHANNEL)
            .setMethodCallHandler { call, result ->
                when (call.method) {
                    "raise" -> {
                        runOnUiThread {
                            val params = window.attributes
                            params.screenBrightness = 1f
                            window.attributes = params
                        }
                        result.success(null)
                    }
                    "restore" -> {
                        runOnUiThread {
                            val params = window.attributes
                            params.screenBrightness =
                                WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE
                            window.attributes = params
                        }
                        result.success(null)
                    }
                    else -> result.notImplemented()
                }
            }
    }

    /**
     * Writes [bytes] into the phone's Downloads folder, and answers where it went.
     *
     * `MediaStore` on API 29 and up, which needs no permission and survives scoped
     * storage. Below that there is no `MediaStore.Downloads`, so the legacy public
     * directory is used — and only when it is already writable, because asking a user for
     * storage permission in order to finish a download they have already been told
     * succeeded is a worse experience than the file simply staying in the app.
     */
    private fun saveToDownloads(fileName: String, bytes: ByteArray): String? {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val values = ContentValues().apply {
                put(MediaStore.Downloads.DISPLAY_NAME, fileName)
                put(MediaStore.Downloads.MIME_TYPE, "application/pdf")
                // Its own folder inside Downloads, so a notarised instrument is not loose
                // among everything else the phone has ever downloaded.
                put(MediaStore.Downloads.RELATIVE_PATH, "Download/NotarioPH")
                put(MediaStore.Downloads.IS_PENDING, 1)
            }
            val resolver = contentResolver
            val target: Uri = resolver.insert(
                MediaStore.Downloads.EXTERNAL_CONTENT_URI,
                values,
            ) ?: return null

            resolver.openOutputStream(target)?.use { it.write(bytes) } ?: return null
            // Cleared last: until it is, the row is invisible to other apps, so a write
            // interrupted half way never surfaces as a truncated document.
            values.clear()
            values.put(MediaStore.Downloads.IS_PENDING, 0)
            resolver.update(target, values, null, null)
            return target.toString()
        }

        val downloads = Environment.getExternalStoragePublicDirectory(
            Environment.DIRECTORY_DOWNLOADS,
        )
        val folder = java.io.File(downloads, "NotarioPH")
        if (!folder.exists() && !folder.mkdirs()) return null
        val file = java.io.File(folder, fileName)
        file.writeBytes(bytes)
        return file.absolutePath
    }
}
