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
        // Client settling it on `ph.qlegal.app`, and `WN-164` correcting it to
        // `com.quanbyit.qlegal` — reverse-DNS of `quanbyit.com`, the domain the deployed hosts
        // actually sit on. `WN-257` moved it back to `ph.qlegal.app` to match the Play listing;
        // **`WN-258` reverses that on the Client's instruction** and this is the settled value.
        //
        // The deciding constraint is Google sign-in, not the store. Google matches an Android
        // OAuth client against the *installed* package name, the Client's console has registered
        // `com.quanbyit.qlegal`, and no code change can make a build installed under one id
        // authenticate against a client registered for another. The id follows the credential.
        //
        // `namespace` above is the same string again, which is now a coincidence rather than a
        // requirement: it names the Kotlin package, not the installed app, and Android supports
        // the two differing — as they did between WN-257 and this note.
        //
        // **What this costs:** Play accepted 1.0.1+3 under `ph.qlegal.app` on 2026-09-22 and an
        // application id cannot be changed on an existing listing. That listing is abandoned; a
        // new one is created under this id, and internal testers on the old build are stranded
        // on it — it will never receive another update. The Client was shown this and chose it.
        //
        // Still a build-time override (`-PqlegalApplicationId=...`) so CI can vary it per
        // environment without a code change — **and the release lane passes one.** The
        // `ANDROID_APPLICATION_ID` repository secret wins over this default, so a CI build keeps
        // producing the old id until that secret is updated too (mobile-release.yml:166).
        applicationId = (project.findProperty("qlegalApplicationId") as String?) ?: "com.quanbyit.qlegal"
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
