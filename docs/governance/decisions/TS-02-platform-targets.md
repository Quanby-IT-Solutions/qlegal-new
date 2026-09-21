# TS-02 — Minimum and target platform versions

**Status:** Accepted · **Decided:** 2026-08-27 (M0) · **Owner:** GOV-1 · **TOR:** TS-02

## Decision

| Platform | Minimum supported | Target |
|---|---|---|
| iOS | **15.0** | Latest SDK meeting App Store submission requirements at each release |
| Android | **8.0 — API 26** | Latest `targetSdk` meeting Google Play submission requirements at each release |

Target SDK versions are re-checked at every release rather than pinned here, because store requirements move
independently of this engagement.

## Context

TS-02 fixes the minimums. Store requirements make the *targets* a moving obligation, so the decision records
the rule, not a number.

## Consequences

- **`apps/mobile/ios`** — `IPHONEOS_DEPLOYMENT_TARGET = 15.0` and `platform :ios, '15.0'` in the Podfile.
  Already conformant.
- **`apps/mobile/android/app/build.gradle.kts`** — `minSdk` must be **26** explicitly. The Flutter Gradle
  plugin's `flutter.minSdkVersion` currently resolves to **24**, so inheriting the default silently shipped
  an app claiming Android 7.0 support that the TOR does not require and that the device matrix (TS-03) will
  never test. Set explicitly, with a comment naming TS-02.
- `pnpm gov:check` asserts both values, so a later Flutter upgrade that changes the default cannot move the
  floor without failing the check.
- API 26 is also the floor for notification channels, which NOT-1 needs, and for the Keystore guarantees
  HRD-1 depends on (SEC-02) — so the minimum is a security floor as well as a compatibility one.

## Note

Raising the floor above the TOR minimum (for example to API 28 for stronger Keystore behaviour) would be a
scope change requiring a Change Request. It is **not** proposed: the senior-user cohort skews toward older,
lower-tier devices, which is exactly the population an unnecessary floor would exclude.
