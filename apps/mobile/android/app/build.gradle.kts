import java.util.Properties

// REL-1 / TS-07 — release signing.
//
// Signing material never enters source control (TS-08). It is supplied either by
// `android/key.properties` (a developer's local file, git-ignored) or by environment variables
// exported from the CI secret store. When neither is present the release build falls back to the
// debug key so that `flutter run --release` still works locally — but that artifact is deliberately
// **not** distributable, and the release pipeline refuses to publish it.
val keystorePropertiesFile = rootProject.file("key.properties")
val keystoreProperties = Properties().apply {
    if (keystorePropertiesFile.exists()) {
        keystorePropertiesFile.inputStream().use { load(it) }
    }
}

fun signingValue(propertyKey: String, environmentKey: String): String? =
    keystoreProperties.getProperty(propertyKey) ?: System.getenv(environmentKey)

val releaseStoreFile = signingValue("storeFile", "ANDROID_KEYSTORE_PATH")
val releaseSigningConfigured = releaseStoreFile != null &&
    signingValue("storePassword", "ANDROID_KEYSTORE_PASSWORD") != null &&
    signingValue("keyAlias", "ANDROID_KEY_ALIAS") != null &&
    signingValue("keyPassword", "ANDROID_KEY_PASSWORD") != null

plugins {
    id("com.android.application")
    id("kotlin-android")
    // The Flutter Gradle Plugin must be applied after the Android and Kotlin Gradle plugins.
    id("dev.flutter.flutter-gradle-plugin")
}

android {
    namespace = "com.quanbyit.qlegal"
    compileSdk = flutter.compileSdkVersion
    ndkVersion = flutter.ndkVersion

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_11
        targetCompatibility = JavaVersion.VERSION_11

        // NOT-1 / `WN-149`. `flutter_local_notifications` schedules against java.time, which
        // does not exist below API 26 in the platform itself — desugaring back-ports it.
        // The build fails outright without this rather than misbehaving at runtime, which
        // is the good kind of requirement.
        isCoreLibraryDesugaringEnabled = true
    }

    kotlinOptions {
        jvmTarget = JavaVersion.VERSION_11.toString()
    }

    defaultConfig {
        // REL-1: the application ID is a permanent, store-bound identifier tied to the Client's
        // Google Play account. `WN-006` raised it as a Client decision and kept the Flutter
        // placeholder so it could not be mistaken for a settled value; `WN-163` records the
        // Client settling it, and `WN-164` correcting it to `com.quanbyit.qlegal` — reverse-DNS
        // of `quanbyit.com`, the domain the deployed hosts actually sit on. `WN-257` records
        // the tech lead ruling for `ph.qlegal.app`, the id the Play listing was created with.
        // `namespace` above stays `com.quanbyit.qlegal`: it names the Kotlin package, not the
        // installed app, and Android supports the two differing.
        //
        // Still a build-time override (`-PqlegalApplicationId=...`) so CI can vary it per
        // environment without a code change. It is now irreversible: the first Play upload
        // (1.0.1+3, 2026-09-22) was accepted under this id, and changing it means a new
        // listing and every existing install stranded.
        applicationId = (project.findProperty("qlegalApplicationId") as String?) ?: "ph.qlegal.app"
        // You can update the following values to match your application needs.
        // For more information, see: https://flutter.dev/to/review-gradle-config.
        // TS-02: Android 8.0 (API 26) is the contractual minimum. Set explicitly rather than
        // inheriting flutter.minSdkVersion, which resolves to 24 and would silently claim support
        // for a platform version outside the approved device matrix (TS-03).
        // See docs/governance/decisions/TS-02-platform-targets.md — asserted by `pnpm gov:check`.
        minSdk = 26
        targetSdk = flutter.targetSdkVersion
        versionCode = flutter.versionCode
        versionName = flutter.versionName
    }

    signingConfigs {
        if (releaseSigningConfigured) {
            create("release") {
                storeFile = file(releaseStoreFile!!)
                storePassword = signingValue("storePassword", "ANDROID_KEYSTORE_PASSWORD")
                keyAlias = signingValue("keyAlias", "ANDROID_KEY_ALIAS")
                keyPassword = signingValue("keyPassword", "ANDROID_KEY_PASSWORD")
            }
        }
    }

    buildTypes {
        release {
            signingConfig = if (releaseSigningConfigured) {
                signingConfigs.getByName("release")
            } else {
                logger.warn(
                    "REL-1/TS-07: no release signing material found (android/key.properties or " +
                        "ANDROID_KEYSTORE_* environment variables). Falling back to the debug key — " +
                        "this artifact cannot be distributed."
                )
                signingConfigs.getByName("debug")
            }
        }
    }
}

flutter {
    source = "../.."
}

dependencies {
    // The back-port the line above switches on. Version tracks the plugin's documented
    // minimum; Gradle fails the build if it is too old, so this cannot rot silently.
    coreLibraryDesugaring("com.android.tools:desugar_jdk_libs:2.1.4")
}
