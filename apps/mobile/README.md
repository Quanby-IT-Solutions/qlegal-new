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

## ENP appointments

Run against the deployed staging API:

```sh
flutter run -d <simulator-id> --dart-define-from-file=config/staging.json
```

Sign in with an existing ENP account. The first navigation tab becomes
**Appointments**, with Document reviews selected initially. The role and module
availability come from the authenticated profile, not a local role switch.

- Document reviews: date/status filters, counts, document preview/export, client
  messages, server Qredit estimates, exclusive approval, quotes, and rejection.
- Sessions: status counts and pagination, details/documents, confirmation,
  document quotes, cancellation, and access to the existing session lobby.
- In-person sessions: project details, signer progress, document preview, and
  the existing signing entry for projects that already have an appointment.
  Draft project plotting/preparation still takes place in the web portal.

Quotes support fees, eDST counts, live/pre-signed signing, participant roles,
shared signer schedules, recording preference, and firm availability times.
Refresh after changes made in the web portal; returning from an action or
resuming the app also refreshes the visible list.

All calls reuse the mobile authenticated API client and the selected build-time
configuration. This feature needs no database or schema setup.

Focused checks (use fixtures; do not mutate staging records):

```sh
flutter test test/features/enp
flutter analyze lib/features/enp lib/core/theme/enp_theme.dart
```
