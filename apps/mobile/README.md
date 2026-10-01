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
