# HRD-1 — TLS configuration and certificate-pin rotation procedure (SEC-01)

**Status:** transport hardened at M2; **pins not yet issued — Developer-raised open item DEV-01**
**Owner:** Developer Tech Lead ↔ Client infrastructure

## What is enforced today

| Control | Android | iOS |
|---|---|---|
| Cleartext HTTP | Denied by `network_security_config.xml` `base-config`, for every destination | `NSAllowsArbitraryLoads=false` |
| Debug exception | `src/debug/` variant, loopback addresses only | `NSAllowsLocalNetworking`, scoped by the OS |
| Minimum TLS | Platform default (1.2) | `NSExceptionMinimumTLSVersion TLSv1.2`, forward secrecy required |
| Trust anchors | **System only** in release — a user-installed proxy CA is not trusted (MASVS-NETWORK-1) | System |
| Pinning | `PinnedCertificates`, in Dart, one implementation for both platforms | as Android |

The base config denies cleartext rather than allow-listing secure domains: an allow-list
leaves the *next* domain someone adds insecure by default, which is the wrong way round.

Verification runs against the **merged** manifest of a real build as well as the source,
because a library can contribute `usesCleartextTraffic` that our own file never mentions.
A stale release artefact from before this change was what proved the check works.

**Finding closed by this ticket:** `android:usesCleartextTraffic="true"` was set app-wide
and had been since the project template. It is removed, and `hardening-gate.mjs` fails the
build if it returns.

## Why pinning is in Dart, not in the platform configs

`NSPinnedDomains` and `<pin-set>` are two pin sets, two syntaxes, two rotation procedures
and two chances to update only one. `PinnedCertificates` is one set, exercised by tests
that run on every commit. The Android `<pin-set>` block is present but commented out, as a
signpost for anyone who looks there first.

## Pins: what they are, and why none ship

A pin is the **base64 SHA-256 of the certificate's Subject Public Key Info**, not of the
certificate. A certificate hash changes at every renewal even when the key does not, so
pinning the certificate turns a routine renewal into a fleet-wide outage.

No pins ship, because a pin is material only the Client can produce, and a guessed one
fails every request closed on first launch — uncorrectably without a store release, which
on iOS is days. `PinnedCertificates.none()` is therefore a named state that reports
`isEnforcing == false`, not an empty list that reads like a misconfiguration.

## Rotation procedure

**The rule: two pins, always. A build with one pin is refused** — `createDio` throws, and
`HRD1-T01` asserts it. The second pin is a *backup* key that is not yet in use but whose
certificate is ready to deploy. Without it the only escape from a compromised or expiring
key is a release every user must install before the app works again.

To obtain a pin:

```
openssl s_client -servername qlegal.ph -connect qlegal.ph:443 </dev/null 2>/dev/null \
  | openssl x509 -pubkey -noout \
  | openssl pkey -pubin -outform der \
  | openssl dgst -sha256 -binary \
  | openssl enc -base64
```

Prefix the result with `sha256/` and set `API_CERTIFICATE_PINS` (comma-separated) in the
environment config.

### Rotating

1. **Generate the next key pair** and obtain its certificate. Do not deploy it.
2. **Compute its pin** and add it to `API_CERTIFICATE_PINS` alongside the current one.
   Both are now accepted; nothing has changed on the server.
3. **Ship that build** and wait for adoption. This is the step that cannot be rushed —
   `NFR-REL-05` forced-update telemetry tells you when the old build is drained.
4. **Deploy the new certificate.** Clients already trust it.
5. **Generate the *next* backup**, add its pin, remove the retired one, and ship. The set
   returns to exactly two.

### If a key is compromised before step 3

Deploy the backup certificate immediately. Every client that has step 2's build continues
to work. Clients on an older build fail closed until they update — which is the price of
pinning and the reason the backup pin is mandatory rather than advised.

### Expiry

Set `expiration` on the Android `<pin-set>` when pins are issued. An expired pin-set stops
being enforced rather than blocking traffic — the safe failure mode for a build that
outlived its rotation schedule.

## open item DEV-01 — what is needed from the Client

1. The SPKI pin of the current `qlegal.ph` certificate.
2. The SPKI pin of a **backup** key, held offline.
3. Whether staging is pinned (recommended: no — it churns, and a pinned staging build
   blocks QA for no security benefit).
4. Who owns rotation, and their notice period before a certificate change.
