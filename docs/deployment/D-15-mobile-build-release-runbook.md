# D-15 — Mobile build, signing and release runbook

**Owner:** REL-1 · **TOR:** TS-06, TS-07, TS-08; NFR-REL-03, NFR-REL-04; D-06, D-07, D-08, D-15 · **Status:** v1 (M0)

This runbook is written to be executed by a Client engineer **without Developer assistance** (TOR
Sec. 7.1 D-15, OBJ-07). If any step here needs someone from the Developer team to explain it, that is a
defect in this document — raise it and it gets fixed.

Everything below assumes a clean checkout of the Client's repository and nothing else.

---

## 1. What ships, and from where

| Artifact | Produced by | Distributed to |
|---|---|---|
| `app-release.aab` | `.github/workflows/mobile-release.yml`, job `android` | Google Play **internal testing** |
| `app-release.apk` | same job | Direct install for device testing |
| `Runner.ipa` | `.github/workflows/mobile-release.yml`, job `ios` | **TestFlight** |

Quality gates run in a separate workflow, `.github/workflows/mobile-ci.yml`, on every pull request.
**A red pipeline is grounds for rejecting a submission (TOR Sec. 9.1)** — the gates are therefore
merge-blocking, not advisory.

---

## 2. Source control and the branch/PR workflow (TS-06)

Work lives in the Client's monorepo. The agreed workflow:

| Branch | Purpose | Merges from | Configuration |
|---|---|---|---|
| `dev` | Integration | feature branches | `config/dev.json` |
| `staging` | Pre-release verification, milestone builds | `dev` | `config/staging.json` |
| `production` | Released code | `staging` | `config/production.json` |

- One branch per ticket, named after it (`REL-1-ci-pipeline`, `ONB-3-choose-an-option`).
- Every change reaches `dev` through a pull request. No direct pushes.
- A pull request may merge only when **Mobile CI is green** and it carries the Standard DoD evidence
  (TICKETS §3): 100/150/200% screenshots, screen-reader pass, RTM row updated.
- Release candidates are tagged `mobile-v<milestone>.<n>` on `staging` or `production`. Pushing that tag
  runs the release lane and distributes (see §5).

---

## 3. Local build

### 3.1 Toolchain

| Tool | Version | Why this version |
|---|---|---|
| Flutter | pinned in `apps/mobile/.flutter-version` (**3.44.9**) | CI installs exactly this tag; local and CI must agree |
| Dart | bundled with Flutter | — |
| JDK | **21** | Gradle 8.12 and the Kotlin plugin in Flutter 3.44.9 abort on JDK 25 — D-01 finding E-01 |
| Xcode | 15+ with command-line tools | iOS builds only |
| CocoaPods | current | iOS builds only |
| Node.js | 22+ | runs the quality gates |

```bash
java -version                       # must report 21.x
flutter --version                   # must match apps/mobile/.flutter-version
flutter config --jdk-dir /path/to/jdk-21   # if the default JDK is not 21
```

> The JDK path is **deliberately not committed** as `org.gradle.java.home`: that would hard-code one
> machine's filesystem layout for the whole team.

### 3.2 First build

```bash
pnpm install
cd apps/mobile
flutter pub get --enforce-lockfile          # fails rather than silently upgrading (TS-07)
flutter run --dart-define-from-file=config/dev.json
```

### 3.3 Run everything the pipeline runs

```bash
pnpm mobile:verify        # format, analyzer gate, tests, coverage gate, release gate, SBOM
pnpm mobile:gates:test    # the gates' own tests
```

If those two commands are green locally, Mobile CI will be green — they are the same commands.

---

## 4. Environments and configuration (TS-08)

Configuration is **injected at build time**, never bundled as an asset and never read from a file at
runtime:

```bash
flutter build appbundle --release --dart-define-from-file=config/production.json
```

| Environment | File | Consumed by |
|---|---|---|
| Development | `apps/mobile/config/dev.json` | local runs, PR builds |
| Staging | `apps/mobile/config/staging.json` | milestone builds, internal testing |
| Production | `apps/mobile/config/production.json` | store releases |

`lib/core/config/app_config.dart` reads these with `String.fromEnvironment`, so each build compiles its
own environment in as constants.

**These files are public.** They are compiled into the binary and are recoverable from a released
`.apk`/`.ipa`. Only non-sensitive configuration belongs in them — base URLs, API version, environment
name. Anything credential-shaped goes in the secret store (§6) and `pnpm --filter @repo/mobile
gate:release` fails the build if it does not.

> Staging and production hostnames are placeholders until the Client confirms environment URLs
> (D-01 access item A-02). They are configuration, not credentials, and are corrected in place.

---

## 5. Release lanes

### 5.1 Manual (recommended for milestone builds)

GitHub → **Actions** → **Mobile Release** → **Run workflow**:

| Input | Meaning |
|---|---|
| `environment` | `staging` or `production` — selects the config file compiled in |
| `distribute` | Off = build and keep artifacts. On = also upload to TestFlight and Play internal |
| `platforms` | `both`, `android` or `ios` |

### 5.2 Tag push

```bash
git tag mobile-v2.1 && git push origin mobile-v2.1
```

A tag push builds **and distributes**. Version naming is `mobile-v<milestone>.<sequence>`.

### 5.3 What each run guarantees

- Dependencies resolved with `--enforce-lockfile` from the committed `pubspec.lock`.
- The Flutter SDK cloned at the exact tag in `.flutter-version`; JDK 21 selected explicitly.
- Build number set from the workflow run number, so two runs are distinguishable to the stores while
  the inputs are identical.
- Every artifact scanned for credential-bearing files before it leaves the runner (TS-08).
- SHA-256 of every artifact recorded in the run summary.

---

## 6. Signing and secrets

**Signing material is Client-owned** (TOR Sec. 10.1.4; D-01 access item **A-13**). It never enters the
repository — `.gitignore` refuses the file types and `gate:release` fails the build if one is committed
anyway.

### 6.1 Repository secrets

Settings → Secrets and variables → Actions:

| Secret | Used for | How to produce it |
|---|---|---|
| `ANDROID_KEYSTORE_BASE64` | Android signing | `base64 -i upload-keystore.jks \| pbcopy` |
| `ANDROID_KEYSTORE_PASSWORD` | Android signing | keystore password |
| `ANDROID_KEY_ALIAS` | Android signing | key alias inside the keystore |
| `ANDROID_KEY_PASSWORD` | Android signing | key password |
| `ANDROID_APPLICATION_ID` | Android identity | the Play application ID — see §6.4 |
| `PLAY_SERVICE_ACCOUNT_JSON` | Play upload | Play Console → API access → service account key (role: *Release manager*) |
| `IOS_CERTIFICATE_BASE64` | iOS signing | exported `.p12` distribution certificate, base64 |
| `IOS_CERTIFICATE_PASSWORD` | iOS signing | password set when exporting the `.p12` |
| `IOS_PROVISIONING_PROFILE_BASE64` | iOS signing | App Store provisioning profile, base64 |
| `IOS_TEAM_ID` | iOS signing | Apple Developer team identifier |
| `APP_STORE_CONNECT_KEY_ID` | TestFlight upload | App Store Connect → Users and Access → Integrations |
| `APP_STORE_CONNECT_ISSUER_ID` | TestFlight upload | same page |
| `APP_STORE_CONNECT_PRIVATE_KEY` | TestFlight upload | the `.p8` file's contents |

### 6.2 Creating the Android upload keystore

```bash
keytool -genkey -v -keystore upload-keystore.jks -storetype JKS \
  -keyalg RSA -keysize 2048 -validity 10000 -alias upload
```

Store the file in the Client's secret manager. **If it is lost, the app can never be updated on Google
Play under the same listing** unless Play App Signing key rotation is available — back it up before the
first release.

### 6.3 Signing a release locally

Create `apps/mobile/android/key.properties` (git-ignored):

```properties
storeFile=/absolute/path/to/upload-keystore.jks
storePassword=…
keyAlias=upload
keyPassword=…
```

Then:

```bash
cd apps/mobile
flutter build appbundle --release \
  --dart-define-from-file=config/production.json \
  --android-project-arg=qlegalApplicationId=<the Play application ID>
```

Without that file — or the equivalent `ANDROID_KEYSTORE_*` environment variables — the release build
**falls back to the debug key and says so in the build log**. That artifact is a compile check, not a
distributable build.

Confirm which key was actually used — never assume from the absence of an error:

```bash
$ANDROID_HOME/build-tools/<version>/apksigner verify --print-certs \
  build/app/outputs/flutter-apk/app-release.apk
```

The certificate DN it prints must be the Client's upload certificate. If it reads
`CN=Android Debug`, the signing material was not picked up.

### 6.4 Application ID — open

`applicationId` is still the Flutter template default, `com.example.mobile`. Google Play **rejects**
`com.example.*`, and the identifier is permanent once published, so it is bound to the Client's store
account rather than a Developer choice. It is supplied at build time via `qlegalApplicationId` /
`ANDROID_APPLICATION_ID`, and the release lane refuses to distribute until it is set. Raised in writing
as **WN-006** (`docs/governance/written-notes.md`).

---

## 7. Quality gates — what fails a build and why

| Gate | Requirement | Command | Fails when |
|---|---|---|---|
| Format | NFR-REL-03 | `dart format --set-exit-if-changed .` | any file is unformatted |
| Analyzer | NFR-REL-03 | `pnpm --filter @repo/mobile gate:analyze` | any error, or any warning/info beyond `analysis_baseline.json` |
| Coverage | NFR-REL-04 | `pnpm --filter @repo/mobile gate:coverage` | business-logic coverage regresses; an onboarding screen has no widget test; the primary-journey integration test is missing once onboarding exists |
| Release | TS-07, TS-08 | `pnpm --filter @repo/mobile gate:release` | a secret-bearing file is bundled, committed, or present in the artifact; an environment config is missing |
| SBOM | TS-07, HRD-2 | `pnpm --filter @repo/mobile gate:sbom` | a dependency is not pinned to an exact version + hash |

### 7.1 The analyzer baseline

`apps/mobile/analysis_baseline.json` records the analyzer issues that already existed in the Turbo
Template scaffolding (risk R-12) so that "zero **new** warnings" is enforceable today. It may shrink,
never grow:

```bash
pnpm --filter @repo/mobile gate:analyze:update   # only after actually fixing issues
```

The updater refuses to record an `ERROR`: NFR-REL-03 permits zero errors unconditionally.

### 7.2 The coverage ratchet

`apps/mobile/coverage_gate.json` holds `target: 70` (the contractual number, NFR-REL-04) and `floor`
(what the build must not drop below today). The floor only ever rises. The gap between floor and target
is a live obligation owed by M2, tracked as risk **R-14** — it is a convergence mechanism, not a
substitute for the requirement.

---

## 8. Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `java.lang.IllegalArgumentException: 25.0.2` during Gradle configuration | JDK 25 (Android Studio's bundled JDK) | Install JDK 21, `flutter config --jdk-dir …` (D-01 E-01) |
| `Using bridging headers with module interfaces is unsupported` | `BUILD_LIBRARY_FOR_DISTRIBUTION` propagated to the app target by CocoaPods | Already fixed by `ios/Podfile`'s `post_install`; run `pod install` again (D-01 E-02) |
| iOS: `input file 'FlutterGeneratedPluginSwiftPackage/Package.swift' was modified during the build` | A dependency change left a stale ephemeral Swift package from the previous build | `flutter clean && flutter pub get --enforce-lockfile`, then rebuild. CI checks out fresh every run, so this is a local-state failure only |
| `flutter pub get --enforce-lockfile` fails | `pubspec.yaml` changed without regenerating the lockfile | `flutter pub get` locally, commit the updated `pubspec.lock` |
| Analyzer gate fails on untouched code | someone regenerated the baseline while issues were unfixed | `git diff apps/mobile/analysis_baseline.json` — the baseline may shrink, never grow |
| Play upload: `Package not found` | `ANDROID_APPLICATION_ID` does not match a Play listing | See §6.4 |
| Play upload: `403 The caller does not have permission` | service account lacks the *Release manager* role | Grant it in Play Console → Users and permissions |
| TestFlight upload: `No suitable application records were found` | bundle identifier has no App Store Connect record | Create the app record first |

---

## 9. Handover verification — the Client engineer's checklist

Run these in order on a machine that has never built this app. Each step is expected to succeed with no
Developer involvement.

- [ ] Clone the repository; install Flutter at the version in `apps/mobile/.flutter-version` and JDK 21.
- [ ] `pnpm install` and `cd apps/mobile && flutter pub get --enforce-lockfile`.
- [ ] `pnpm mobile:verify` — all gates green.
- [ ] `pnpm mobile:gates:test` — all gate self-tests green.
- [ ] `flutter run --dart-define-from-file=config/dev.json` on a device.
- [ ] `flutter build appbundle --release --dart-define-from-file=config/staging.json` succeeds.
- [ ] Confirm the injected environment reached the artifact:
      `unzip -p build/app/outputs/bundle/release/app-release.aab base/lib/arm64-v8a/libapp.so | strings | grep staging`
- [ ] Sign a local release build via §6.3 and confirm the certificate with
      `apksigner verify --print-certs` — the DN must be the Client's upload certificate.
- [ ] Add the §6.1 secrets; run **Mobile Release** with `distribute` off — artifacts appear.
- [ ] Re-run with `distribute` on — the build appears in Play internal testing and TestFlight.

**Anything on this list that cannot be completed is a REL-1 defect, not a Client problem.**

---

## 10. Known limitations at v1

| # | Limitation | Effect | Unblocked by |
|---|---|---|---|
| 1 | Apple Developer and Google Play accounts not provisioned | Store distribution cannot be demonstrated; the lanes produce unsigned artifacts and say so. The **signing mechanism itself is verified** — both the `ANDROID_KEYSTORE_*` (CI) and `key.properties` (local) paths were proven with a throwaway key, `apksigner verify` reporting `Verifies`. What is missing is the Client's key, not the pipeline | D-01 access item **A-13** |
| 2 | `applicationId` is `com.example.mobile` | Play would reject the upload | **WN-006** — Client confirms the identifier |
| 3 | Device-matrix test lanes (TS-03) not configured | No automated per-device run | Annex E open item **#4** — no matrix may be assumed (risk R-08) |
| 4 | Business-logic coverage below the contractual 70% | Gate holds a ratchet floor instead of the target | Risk **R-14**; converges as Wave 1 tickets land |
| 5 | Byte-identical artifacts are not claimed | Archive timestamps differ between runs | Inherent to the Android/iOS packagers; reproducibility is guaranteed at the level of inputs — pinned SDK, JDK, lockfile and configuration |
