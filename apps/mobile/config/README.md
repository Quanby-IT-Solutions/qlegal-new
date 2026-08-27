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
