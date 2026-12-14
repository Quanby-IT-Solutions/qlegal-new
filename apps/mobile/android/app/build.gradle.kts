import java.util.Properties

// REL-1 / TS-07 — release signing.
//
// Signing material never enters source control (TS-08). It is supplied either by
// `android/key.properties` (a developer's local file, git-ignored) or by environment variables
// exported from the CI secret store.
//
// SHIP-4: when neither is present, a release build FAILS. It used to fall back to the debug key
// with a `logger.warn`, which runs at configuration time and which Flutter's output filter hides,
// so a debug-signed `.aab` looked fine until Play rejected it as "signed in debug mode". The
// debug fallback is still there for `flutter run --release` on a dev machine, behind an explicit
// opt-in: `ORG_GRADLE_PROJECT_allowDebugSignedRelease=true` in the environment (or
// `-PallowDebugSignedRelease=true`). The CI release lane sets it only when its preflight found no
// signing material, which is the run that produces unsigned verification artifacts.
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
val allowDebugSignedRelease =
    (project.findProperty("allowDebugSignedRelease") as String?)?.trim()?.lowercase() == "true"

plugins {
    id("com.android.application")
    // The Flutter Gradle Plugin must be applied after the Android Gradle plugin.
    // With android.builtInKotlin=false, FGP applies kotlin-android when KGP is on the
    // classpath from settings.gradle.kts — do not apply it here (AGP 9 / Flutter 3.50).
    id("dev.flutter.flutter-gradle-plugin")
}

android {
    namespace = "com.quanbyit.qlegal"
    compileSdk = flutter.compileSdkVersion
    ndkVersion = flutter.ndkVersion

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17

        // NOT-1 / `WN-149`. `flutter_local_notifications` schedules against java.time, which
        // does not exist below API 26 in the platform itself — desugaring back-ports it.
        // The build fails outright without this rather than misbehaving at runtime, which
        // is the good kind of requirement.
        isCoreLibraryDesugaringEnabled = true
    }

    defaultConfig {
        // REL-1: the application ID is a permanent, store-bound identifier tied to the Client's
        // Google Play account. `WN-006` raised it as a Client decision and kept the Flutter
        // placeholder so it could not be mistaken for a settled value; `WN-163` records the
        // Client settling it, and `WN-164` correcting it to `com.quanbyit.qlegal` — reverse-DNS
        // of `quanbyit.com`, the domain the deployed hosts actually sit on and where the
        // deep-link association files must therefore be served.
        //
        // Still a build-time override (`-PqlegalApplicationId=...`) so CI can vary it per
        // environment without a code change. It becomes irreversible at the FIRST STORE
        // SUBMISSION, not now: changing it after release means a new listing and every
        // existing install stranded.
        applicationId = (project.findProperty("qlegalApplicationId") as String?) ?: "com.quanbyit.qlegal"
        // You can update the following values to match your application needs.
        // For more information, see: https://flutter.dev/to/review-gradle-config.
        // TS-02: Android 8.0 (API 26) is the contractual minimum. Set explicitly rather than
        // inheriting flutter.minSdkVersion, which resolves to 24 and would silently claim support
        // for a platform version outside the approved device matrix (TS-03).
        // See docs/governance/decisions/TS-02-platform-targets.md — asserted by `pnpm gov:check`.
        minSdk = 26
        // QA D5: the https host whose QSIGN signing links open the app (App Links). Defaults
        // to the deployed web+API host; production overrides it with
        // `-PnotarioAppLinkHost=...`. OWNER DECISION: the production host, which must serve
        // /.well-known/assetlinks.json for this applicationId.
        manifestPlaceholders["appLinkHost"] =
            (project.findProperty("notarioAppLinkHost") as String?) ?: "merged-notarioph.quanbyit.com"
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
            // The debug config is assigned when material is absent so that configuration (which
            // runs for debug builds too) never fails; the guard below refuses the release tasks.
            signingConfig = if (releaseSigningConfigured) {
                signingConfigs.getByName("release")
            } else {
                signingConfigs.getByName("debug")
            }
        }
    }
}

// SHIP-4: refuse a release package or bundle without release signing, unless opted in. Checked
// against the task graph, so debug builds and `flutter test` are untouched.
gradle.taskGraph.whenReady {
    val signsARelease = allTasks.any { it.project == project && (it.name == "packageRelease" || it.name == "signReleaseBundle") }
    if (signsARelease && !releaseSigningConfigured && !allowDebugSignedRelease) {
        throw GradleException(
            "SHIP-4: no release signing material. Provide android/key.properties (storeFile, " +
                "storePassword, keyAlias, keyPassword) or the ANDROID_KEYSTORE_PATH, " +
                "ANDROID_KEYSTORE_PASSWORD, ANDROID_KEY_ALIAS and ANDROID_KEY_PASSWORD environment " +
                "variables. A debug-signed release is rejected by Google Play. For a local " +
                "non-distributable release build, set ORG_GRADLE_PROJECT_allowDebugSignedRelease=true."
        )
    }
    if (signsARelease && !releaseSigningConfigured) {
        logger.warn("SHIP-4: release signed with the DEBUG key (allowDebugSignedRelease); this artifact cannot be distributed.")
    }
}

kotlin {
    compilerOptions {
        jvmTarget = org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17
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
