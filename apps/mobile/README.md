# mobile

A new Flutter project.

## Getting Started

This project is a starting point for a Flutter application.

A few resources to get you started if this is your first Flutter project:

- [Lab: Write your first Flutter app](https://docs.flutter.dev/get-started/codelab)
- [Cookbook: Useful Flutter samples](https://docs.flutter.dev/cookbook)

For help getting started with Flutter development, view the
[online documentation](https://docs.flutter.dev/), which offers tutorials,
samples, guidance on mobile development, and a full API reference.

## ENP portal

Run against the deployed staging API:

```sh
flutter run -d <simulator-id> --dart-define-from-file=config/staging.json
```

Sign in with an existing ENP account. The bottom navigation contains
**Dashboard, Appointments, Notifications, and Help**. There is no ENP sidebar.
Appointment messages open the existing shared messaging screen.
Role and module availability come from the authenticated profile.

- Document reviews: date/status filters, counts, document preview/export, client
  messages, server Qredit estimates, exclusive approval, quotes, and rejection.
- Sessions: status counts and pagination, details/documents, confirmation,
  document quotes, cancellation, and access to the existing session lobby.
- In-person sessions: project details, signer progress, document preview, and
  the existing signing entry for projects that already have an appointment.
  Draft project plotting/preparation still takes place in the web portal.

Quotes support fees, eDST counts, live/pre-signed signing, participant roles,
shared signer schedules, recording preference, and firm availability times.
Document reviews and sessions refresh from authenticated backend events, with a
20-second fallback refresh while the page is visible. Reconnecting, returning
from an action, resuming the app, and pull-to-refresh also update the list.

All calls reuse the mobile authenticated API client and the selected build-time
configuration. This feature needs no database or schema setup.

Focused checks (use fixtures; do not mutate staging records):

```sh
flutter test test/features/enp
flutter analyze lib/features/enp lib/core/theme/enp_theme.dart
```

The ENP dashboard mirrors the mobile web section order, account status, Qredit
balance, document overview, six-month quoted earnings, and upcoming sessions.
It uses the existing `/profile/me`, `/appointments`, `/tokens`, maintenance,
commission application, and LMS endpoints. Failed sections show a retry state.
Certificate PDFs are previewed and shared through the authenticated API.
Profile/commission/Qredit purchases and public verification links open the web
portal; set `WEB_PORTAL_URL` in build defines for a custom web deployment.

## iOS signing (release lane)

`.github/workflows/mobile-release.yml` signs the iOS build **manually**. The committed project stays on
Automatic signing for developers; CI rewrites the Runner target in its own throwaway checkout
(`scripts/mobile/ios-manual-signing.mjs`) and exports with a matching `ExportOptions.plist`
(`signingStyle` manual, `Apple Distribution`, bundle id `com.quanbyit.qlegal` mapped to the profile).
The profile is installed under its UUID so Xcode finds it. Nothing here is committed: all of it comes
from repository secrets.

### Release tags

The lane runs on two tag families. Both sign and distribute; neither ever reaches a production
track or App Review.

| Tag | Builds | Distributes to |
|---|---|---|
| `mobile-v*` (e.g. `mobile-v1.2.3`) | `config/production.json` | TestFlight and Google Play internal testing |
| `mobile-stg-v*` (e.g. `mobile-stg-v1.2.3`) | `config/staging.json` (`stg-notario-qsign.quanbyit.com`) | TestFlight and Google Play internal testing |

**Staging tags are for internal TestFlight testers only. A build from a `mobile-stg-v*` tag must
never be submitted for App Store review or promoted out of Play internal testing** — it talks to
the staging server. Submit only builds from `mobile-v*` tags. `scripts/mobile/release-gate.mjs`
fails the run when a tag builds the other family's environment (a `mobile-v*` tag that built
staging, or a `mobile-stg-v*` tag that built production).

| Secret | What it is |
|---|---|
| `IOS_CERTIFICATE_BASE64` | The Apple Distribution certificate and private key, as a `.p12`, base64-encoded |
| `IOS_CERTIFICATE_PASSWORD` | The `.p12` password |
| `IOS_PROVISIONING_PROFILE_BASE64` | The App Store distribution profile for `com.quanbyit.qlegal`, base64-encoded |
| `IOS_TEAM_ID` | The Apple team id (`CJFB43H22U` for Quanby Solutions Inc.) |
| `APP_STORE_CONNECT_KEY_ID` | App Store Connect API key id |
| `APP_STORE_CONNECT_ISSUER_ID` | App Store Connect issuer id |
| `APP_STORE_CONNECT_PRIVATE_KEY` | The API key `.p8`, pasted as raw text (not base64) |

The profile's name must be **`NotarioPH App Store`**. If the Developer portal profile has another name,
set the repository variable `IOS_PROVISIONING_PROFILE_NAME` to it; the run fails early, naming both,
when the uploaded profile and the expected name differ.

Distribution only needs signing for the platforms being built: an `ios` run needs the iOS secrets,
an `android` run the Android ones, and a run of both (or a tag) needs at least one of them.
