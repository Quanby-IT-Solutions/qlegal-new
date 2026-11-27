# Build-time configuration (TS-08)

Consumed with `--dart-define-from-file`, e.g.

```bash
flutter build appbundle --release --dart-define-from-file=config/production.json
```

`lib/core/config/app_config.dart` reads these through `String.fromEnvironment`, so the values are
compiled in as constants per environment.

## These files are public

They ship inside the binary and anyone can extract them from a released `.apk` or `.ipa`. Only
non-sensitive configuration belongs here — base URLs, API version, environment name, feature-flag
defaults.

**Never put a secret in this directory.** API keys, signing material, provider credentials and
tokens are injected from the CI secret store at build time and must never touch source control
(TS-08). `pnpm --filter @repo/mobile gate:release` fails the build if a key here looks like a
secret, and Annex E open items are not resolved by guessing a value into one of these files.

Staging and production hostnames above are placeholders until the Client confirms environment URLs
(D-01 §3, access item A-02); they are configuration, not credentials, and are corrected in place.

`PLATFORM_ID` is the merged-backend tenant marker sent as `X-Qlegal-Platform-Id` on API requests.
For this NotarioPH mobile app it must stay `notarioph`; the QLegal mobile app should use `qlegal`.

## Google sign-in (WIR-26)

Two keys, and neither is a secret.

| Key | What it is | Where it comes from |
|---|---|---|
| `GOOGLE_SERVER_CLIENT_ID` | The **web** OAuth client id | The same value as the backend's `GOOGLE_CLIENT_ID` |
| `GOOGLE_IOS_CLIENT_ID` | The **iOS** OAuth client id | A separate client, created in the Google Cloud console |

**A client id is public; a client secret is not.** The web client id already appears in the
page source of every site offering Google sign-in, so it belongs in these files under TS-08.
`GOOGLE_CLIENT_SECRET` never leaves the server and must never appear here.

`GOOGLE_SERVER_CLIENT_ID` is the **audience** the backend verifies against, which is why it is
the web client id rather than the platform one. A token minted for a different audience is one
Better Auth rejects, and the failure looks like a refused sign-in rather than a
misconfiguration.

**The control is not drawn when `GOOGLE_SERVER_CLIENT_ID` is empty.** An unconfigured build
offers email and one-time code and says nothing about Google — a button that cannot succeed is
worse than an absent one (`WN-089`).

### Still required outside this repository

1. **An iOS OAuth client** for the bundle id. Its id goes in `GOOGLE_IOS_CLIENT_ID`, and its
   **reversed** form must also be added to `ios/Runner/Info.plist` as a `CFBundleURLSchemes`
   entry — that file is read at build time and cannot see a dart-define, so setting the
   constant alone is necessary and not sufficient.
2. **An Android OAuth client** for the package name, registered with the SHA-1 of **both** the
   debug and release signing certificates. It produces no string to paste — the registration
   itself is what makes sign-in work — and a release-only fingerprint fails every internal
   build.
