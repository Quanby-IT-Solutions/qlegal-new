# BEN-7 — Google OAuth clients for iOS and Android

**For:** DevOps · **From:** QLegal mobile · **Date:** 2026-09-01
**Status:** blocked on one decision, then ready to create

The mobile client code for Google sign-in is **built, tested and gated off**. It stays
invisible in the app until these OAuth clients exist, so nothing is broken while this is
outstanding — the control simply is not drawn.

---

## 0. Read this before creating either client

**The app identifier is still the Flutter scaffold placeholder, `com.example.mobile`.**

Both Google forms bind the client permanently to an identifier — *Bundle ID* on the iOS form,
*Package name* on the Android form. `com.example.*` is a reserved documentation namespace:
Google Play rejects it at upload and Apple will not let you register it. A client created
against it has to be deleted and redone.

**Please confirm the real identifier before clicking Create.** Something in the house
reverse-domain convention, e.g. `ph.com.quanby.qlegal`. The same string is used on both
platforms.

Once it is confirmed, the mobile side changes it in two places — `PRODUCT_BUNDLE_IDENTIFIER`
in the Xcode project, and the `qlegalApplicationId` Gradle property, which Android already
reads as an override.

---

## 1. iOS client

| Field | Value |
| --- | --- |
| Application type | **iOS** |
| Name | `QLegal iOS` (console-only label, never shown to users) |
| **Bundle ID** | **the identifier decided in §0** |
| App Store ID | **leave blank** — the app is not published |
| Team ID | your Apple Developer team's 10-character ID (optional on this form) |

Team ID is not currently held anywhere in this repository — the release pipeline reports
`IOS_TEAM_ID` as unset, along with the other three iOS signing secrets.

---

## 2. Android client

| Field | Value |
| --- | --- |
| Application type | **Android** |
| Name | `QLegal Android` |
| **Package name** | **the identifier decided in §0** — same string as the iOS Bundle ID |
| **SHA-1 certificate fingerprint** | see below |

### About the SHA-1 — please read, this one has a catch

The developer's local **debug** fingerprint is:

```
05:51:4B:90:AB:6D:CA:0D:E5:62:CF:13:7A:13:1D:BD:43:3B:31:C0
```

**This authorises debug builds signed on that one machine and nothing else.** It is worth
registering so sign-in can be exercised locally, but it is not the fingerprint that matters
for release:

* There is **no release keystore yet** — all four `ANDROID_KEYSTORE_*` secrets are unset, and
  the release lane currently produces unsigned artifacts only.
* For Play distribution the fingerprint must come from **Play Console → Test and release →
  App integrity → Play App Signing**, *after* the first upload. Google re-signs the app with
  its own key, so a locally generated fingerprint will not match what users install.

A single OAuth client can hold several fingerprints, so expect to add the Play one later.
That is normal and does not require a new client.

---

## 3. What to send back

**The iOS client ID.** This one is consumed by the app. It goes into `config/*.json` as
`GOOGLE_IOS_CLIENT_ID`, and its *reversed* form has to be added to `Info.plist` as a custom
URL scheme, e.g.

```
client id : 364893056857-abc123.apps.googleusercontent.com
URL scheme: com.googleusercontent.apps.364893056857-abc123
```

`Info.plist` currently has no `CFBundleURLTypes` block at all, so the mobile side adds one on
receipt.

**The Android client ID is not needed.** Please do not wait on us to wire it. Android passes
the **web** client id as `serverClientId`; the Android OAuth client exists purely to authorise
the package-name-plus-signing-certificate pair, and its id string never enters the app.

---

## 4. Environment coverage

The **web** client is already configured for development:

```
364893056857-42sjdgdrd68pmsism3d4jhjj4o3hm6e5.apps.googleusercontent.com
```

`config/staging.json` and `config/production.json` carry **empty** `GOOGLE_SERVER_CLIENT_ID`
values. If clients are provisioned per environment, those need filling too, and each
environment needs its own iOS and Android clients registered against the same identifier.

**The backend's `GOOGLE_CLIENT_ID` must be the same web client id the app sends as
`serverClientId`.** The server verifies the id token's audience against it; a mismatch is
rejected as an invalid token, and the failure looks like a declined sign-in rather than a
misconfiguration.

---

## 5. What happens on our side when this lands

1. Set the confirmed identifier in the Xcode project and the Gradle property.
2. Put the iOS client id into the environment configs.
3. Add the reversed client id to `Info.plist` as a URL scheme.
4. The sign-in control becomes visible automatically — it is gated on configuration, not on a
   feature flag, so there is nothing to switch on.

The gate is deliberately stricter on Apple platforms: iOS mints its id token with the *iOS*
client and cannot fall back to the web one, so a build carrying only the server id would draw
a button that opens a sheet and then fails. iOS therefore requires both ids before the control
appears; Android requires only the server id, because its own client is never read by the app.

---

## 6. Summary — the three things we need

1. **Confirmation of the real app identifier** (blocks both clients).
2. **The iOS client ID**, once created.
3. **Your Apple Team ID**, if you want it recorded against the client and in the signing
   secrets.
