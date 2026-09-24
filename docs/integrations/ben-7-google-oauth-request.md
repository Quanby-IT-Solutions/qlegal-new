# BEN-7 — Google sign-in: what the mobile app needs

**For:** DevOps / whoever holds the Google Cloud project and the signing keys
**From:** Mobile
**Status:** Client code is built, tested and merged. It is switched off until the items
below exist, and draws no controls until then — so nothing here is urgent-because-broken,
but nothing works until it is done.

---

## Why this is not optional

Google sign-in is not a convenience on mobile. `apps/backend/src/modules/v1/sessions/sessions.service.ts:250`
refuses a **guest joining a notarial session** unless their account has a linked Google
account:

```ts
const google = await this.hasGoogleAccount(ctx.userId)
if (!google) return { kind: "guest_requires_google" }
```

There is a development-only escape hatch (`SESSION_DEV_RELAX_IDENTITY`), which is why this
has not shown up in testing. Without the items below, a guest on a phone cannot attend their
own appointment.

---

## 0. The app identifiers — **decided, no longer blocking**

Settled on **2026-09-01** as `com.quanbyit.qlegal` — reverse-DNS of `quanbyit.com`, the
domain the deployed environments actually sit on (`stg-qlegal.quanbyit.com`,
`qlegal.quanbyit.com`, confirmed by DevOps). That is also the domain that must serve the
Universal Links / App Links association files, so the app id and the deep-link domain agree
rather than diverging.

**Already applied in the repository. Nothing is needed from you on this point** — use the
value below verbatim on both Google forms.

| Platform | Value | Where it now lives |
|---|---|---|
| Android | `com.quanbyit.qlegal` | `android/app/build.gradle.kts` — `namespace` and the `applicationId` default |
| iOS | `com.quanbyit.qlegal` | `ios/Runner.xcodeproj` — `PRODUCT_BUNDLE_IDENTIFIER` |
| macOS | `com.quanbyit.qlegal` | changed for consistency; not a shipped target |

Android keeps its `qlegalApplicationId` Gradle property, so CI can still override it per
environment without a code change.

**When this becomes irreversible:** at the **first store submission**, not now. Changing an
application id after release means a new listing and every existing install stranded. Until
something is submitted to App Store Connect or Play Console, this is a normal edit. If the
Client wants a different string, say so before the first upload and it costs one commit.

`WN-006` had recorded the identifier as a Client decision and deliberately kept the Flutter
placeholder so it could not be mistaken for settled; `WN-163` records it being settled and
why this value.

---

## 0b. If you only want to unblock *testing*, this is the whole ask

The full list below is what shipping needs. **Testing Google sign-in on Android needs one
thing:** a single Android OAuth client. No iOS client, no signing secrets, no store
involvement.

| Field | Value |
|---|---|
| Type | Android |
| Package name | `com.quanbyit.qlegal` |
| SHA-1 | `05:51:4B:90:AB:6D:CA:0D:E5:62:CF:13:7A:13:1D:BD:43:3B:31:C0` (this developer's debug keystore) |

That fingerprint is **per machine** — every developer who needs to sign in during development
adds their own, obtained with the `keytool` command in §1b, or the team shares one debug
keystore.

**iOS cannot be tested until §1a exists**, because the reversed client ID has to be in
`Info.plist`, which is read at build time.

---

## 1. Two OAuth clients (the main ask)

**In the same Google Cloud project as the existing web client** — not a new project. The
backend already holds a working web client (`GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` in
`apps/backend/.env`), and these are additional clients beside it, not replacements.

### 1a. iOS client
- Type: **iOS**
- Bundle ID: `com.quanbyit.qlegal`
- **Send back:** the client ID string (`…apps.googleusercontent.com`). There is no secret.

### 1b. Android client
- Type: **Android**
- Package name: `com.quanbyit.qlegal`
- SHA-1 fingerprints: **both the debug and the release signing certificates**

  A release-only fingerprint fails every internal test build, which is the commonest way
  this is got wrong. Each developer's debug keystore has its own fingerprint; add each one
  that needs to sign in, or use a shared debug keystore.

  ```
  # debug
  keytool -list -v -keystore ~/.android/debug.keystore \
    -alias androiddebugkey -storepass android | grep SHA1

  # release (from the release keystore you hold)
  keytool -list -v -keystore <release.keystore> -alias <alias> | grep SHA1
  ```

- **Send back:** nothing. An Android client produces no string the app needs — the
  registration itself is what makes sign-in work.

### Why two clients and not just the web one

The app uses **both at once**, and they do different jobs:

- The **platform client** proves the app is genuinely ours — Google checks the bundle ID, or
  the package name plus signing fingerprint.
- The **web client** is the *audience* the ID token is minted for, so the backend can verify
  it against the one client it already knows. The app passes it as `serverClientId`.

That is why `GOOGLE_SERVER_CLIENT_ID` in the mobile config is **the same value** as the
backend's `GOOGLE_CLIENT_ID` and not a new client. It is already set for development.

---

## 2. Build configuration

Mobile config is compiled in per environment from `apps/mobile/config/<env>.json`.

| Key | Value | Set in |
|---|---|---|
| `GOOGLE_SERVER_CLIENT_ID` | Same as backend `GOOGLE_CLIENT_ID` **for that environment** | staging, production |
| `GOOGLE_IOS_CLIENT_ID` | The iOS client ID from §1a | all environments |

`dev.json` is done. Staging and production were meant to be set from their own secret stores
rather than inheriting a development value — they point at different backends.

**They share project `530689628523` instead, deliberately** (`WN-277`). A staging audience was
tried and withdrawn: no Google account the team administers can see the project it named, so the
Android and iOS clients it would need cannot be created and its test-user list cannot be edited.
An audience nobody can administer is not a configuration, it is a dead end — the sign-in sheet
renders from the Android client and then fails silently at token issuance, which is a day to
diagnose and no way to fix from here.

`530689628523` holds all three clients (Web, Android, iOS) under `software@quanbyit.com`, so one
project serves both platforms and every environment. Splitting staging onto its own project
remains correct and stays open: it needs a project the team owns, with its own Web, Android and
iOS clients, and the backend's `GOOGLE_CLIENT_ID` moved in step. Until then the two environments
share an audience, and the backend's value must match this one exactly or every exchange is
rejected.

**A client ID is a public identifier.** It appears in the page source of every site offering
Google sign-in, so it is safe in these files. `GOOGLE_CLIENT_SECRET` is a secret, stays on the
server, and must never appear in a mobile config — a mobile binary can be unzipped.

---

## 3. Signing secrets for the release lane

The release gate currently reports **8 missing secrets**, and produces unsigned artifacts as a
result:

```
Android: ANDROID_KEYSTORE_BASE64, ANDROID_KEYSTORE_PASSWORD,
         ANDROID_KEY_ALIAS, ANDROID_KEY_PASSWORD
iOS:     IOS_CERTIFICATE_BASE64, IOS_CERTIFICATE_PASSWORD,
         IOS_PROVISIONING_PROFILE_BASE64, IOS_TEAM_ID
```

These are needed for any distributable build, and the Android keystore is also where §1b's
release SHA-1 comes from — so the two asks share a dependency.

---

## 4. Separate, and more urgent than it looks — rate limiting is inert

Not a Google issue, but it is yours and it is a security finding (`WN-092` in
`docs/governance/written-notes.md`).

**Better Auth's rate limiting currently does nothing on any auth route, sign-in included.**
Its limiter begins:

```js
const ip = getIp(req, ctx.options)
if (!ip) return
```

and `getIp` returns `null` unless an `x-forwarded-for` header is present — falling back to
localhost only when `NODE_ENV` is `development` or `test`. Verified by running it: seven calls
against a five-per-minute rule all returned `200`; the same seven with `x-forwarded-for`
returned `429` on the sixth.

**Two things to confirm per environment:**

1. **`NODE_ENV` is set explicitly.** It is currently unset in `apps/backend/.env`, and it also
   drives secure-cookie and production-OAuth assertions.
2. **The edge sets `x-forwarded-for`, and overwrites any inbound value.** If it merely appends
   or passes through, a client can present its own and get a fresh bucket.

If the load balancer uses a different header, tell us which and we will configure
`advanced.ipAddress.ipAddressHeaders` to match.

Onboarding's own account-creation route no longer depends on any of this — it enforces its own
limit from the socket address. Everything else still does.

---

## Summary — what to send back

1. The agreed **bundle ID / package name** (§0)
2. The **iOS client ID** string (§1a)
3. Confirmation the **Android client** is registered, with both debug and release SHA-1s (§1b)
4. The **web client ID** for staging and production, if they differ from development (§2)
5. The 8 **signing secrets** into the CI secret store (§3)
6. Answers on **`NODE_ENV` and `x-forwarded-for`** per environment (§4)

Items 1–3 are what unblock Google sign-in. Item 6 is the one that is quietly a security gap
today.
