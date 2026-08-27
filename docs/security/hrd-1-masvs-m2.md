# HRD-1 — MASVS self-assessment, M2 pass (SEC-13, AC-N-04)

**Standard:** OWASP MASVS v2.1.0 · **Scope:** the Flutter client only. Backend security is
out of scope (HRD-1 "Out of scope"; the backend is the Client's).
**Profile:** **L1 baseline throughout; L2 for the identity and session components** —
`lib/core/auth/`, `lib/features/onboarding/` and the transport.
**Assessed:** M2, commit at `HRD-1`. **Assessor:** Developer Tech Lead (self-assessment).
**Second pass:** HRD-2, at M5, against a build with the KYC provider present.

SEC-13 requires this at M2 "when the app first handles identity data — not only at M5".
It does not yet: ONB-8 and ONB-9 are PARTIAL on the provider (`R-04`), so no real ID photo
has ever reached this client. That makes this pass an assessment of the *controls* rather
than of the data path, and every control that can only be verified with the provider
present is marked **deferred to HRD-2** rather than passed on inspection.

## Summary

| Category | Result | Findings |
|---|---|---|
| MASVS-STORAGE | Pass | 1 closed (F-01), 1 open (F-06, Client) |
| MASVS-CRYPTO | Pass | — |
| MASVS-AUTH | Pass (partial scope) | 1 open (F-07, blocked on transport) |
| MASVS-NETWORK | Pass | 1 closed (F-02), 1 open (F-05, Client) |
| MASVS-PLATFORM | Pass with documented gap | 1 closed (F-03), 1 accepted (F-08) |
| MASVS-CODE | Pass | 1 closed (F-04) |
| MASVS-RESILIENCE | **Not assessed** | Blocked on open item #15 (F-09) |
| MASVS-PRIVACY | Pass | 1 open (F-06) |

**No High or Critical finding is open.** Two Mediums (F-05, F-09) are Client decisions with
no Developer action available; both are scheduled for closure before production per SEC-13.

## Controls

### MASVS-STORAGE

| Control | Verdict | Evidence |
|---|---|---|
| STORAGE-1 — no sensitive data in insecure storage | **Pass** | Tokens and cookies in Keychain/Keystore only; drafts and resume state likewise, in separate namespaces. `secure-storage-audit.mjs` fails the build on a file-backed credential store or a credential-shaped preferences key, and caps the vault at five declared doors. |
| STORAGE-2 — no sensitive data leaked to other apps or backups | **Pass** | `allowBackup=false`, `fullBackupContent` and `dataExtractionRules` (cloud **and** device transfer). iOS Keychain items are excluded from backup by class. Verified against the **merged** manifest of an actual release build, not only against our source: `androidx.core` sits one transitive dependency away from contributing `usesCleartextTraffic`, and the merged file is the one that ships. |

### MASVS-CRYPTO

| Control | Verdict | Evidence |
|---|---|---|
| CRYPTO-1 — current, strong primitives | **Pass** | The app performs no cryptography of its own. Storage encryption is the platform's (Keychain/Keystore); transport is TLS 1.2+; the only primitive used directly is SHA-256, for SPKI pins, where it is the standard's own choice. **No home-rolled crypto is a finding in its favour, not an omission.** |
| CRYPTO-2 — key management | **Pass** | No app-managed keys exist. Keystore/Keychain hold everything. |

### MASVS-AUTH

| Control | Verdict | Evidence |
|---|---|---|
| AUTH-1 — authentication enforced at the remote endpoint | **Deferred to HRD-2** | The native client cannot yet authenticate (INT-02, `R-01`); `AuthClient` refuses rather than no-ops. Nothing to assess until the transport exists. **F-07.** |
| AUTH-2 — stateful session management | **Pass** | One session notifier (D-02); expiry re-runs the route redirect; sign-out purges tokens, drafts, resume state and analytics consent, and does not stop at the first failure. |
| AUTH-3 — biometrics used only as a convenience unlock | **Pass** | `BiometricUnlock.prohibitedPurposes` refuses identity verification, liveness, notarial sessions and document signing by construction. A local biometric is never accepted as a notarial identity check. |

### MASVS-NETWORK

| Control | Verdict | Evidence |
|---|---|---|
| NETWORK-1 — encrypted network traffic | **Pass** | Cleartext denied on both platforms; system trust anchors only in release, so a proxy CA on a rooted handset does not silently succeed. **F-02 closed here.** |
| NETWORK-2 — TLS settings verified / pinning | **Partial — Client input required** | `PinnedCertificates` is implemented, tested, and enforces a two-pin minimum. No pins issued: open item DEV-01. **F-05.** |

### MASVS-PLATFORM

| Control | Verdict | Evidence |
|---|---|---|
| PLATFORM-1 — IPC surface minimal | **Pass** | One method channel (`ph.qlegal.mobile/screen_capture`), one method, boolean argument, no exported components beyond the launcher activity. |
| PLATFORM-2 — WebViews handled securely | **Pass — none exist** | No WebView is used, and `R-04` records that a web-view KYC fallback is **not accepted** without written Client approval. |
| PLATFORM-3 — sensitive data not exposed through the UI | **Pass with documented gap** | The SEC-06 matrix. iOS cannot block a screenshot; the gap is published rather than papered over. **F-08, accepted.** |

### MASVS-CODE

| Control | Verdict | Evidence |
|---|---|---|
| CODE-1 — up-to-date platform and dependencies | **Pass** | SBOM per build (175 components), every dependency pinned to an exact version and hash or a resolved git commit. |
| CODE-2 — signed release, no debug facilities | **Pass** | REL-1 signing lane; `kDebugMode` guards every diagnostic path, and a release build writes no diagnostics at all. |
| CODE-3 — no debug symbols / verbose errors | **Pass** | `QDiagnostics` is the only diagnostic path and is debug-only. **F-04 closed here.** |
| CODE-4 — exceptions handled | **Pass** | FND-6 maps every protocol failure to a typed `QFailure` with plain-language copy; a gate asserts no protocol detail escapes the shell. |

### MASVS-RESILIENCE

| Control | Verdict |
|---|---|
| RESILIENCE-1..4 — platform-integrity checks, anti-tampering, obfuscation | **Not assessed.** The policy that would give a detection result any consequence is open item #15. Assessing resilience controls against an undecided policy would produce a verdict with nothing behind it. **F-09.** |

### MASVS-PRIVACY

| Control | Verdict | Evidence |
|---|---|---|
| PRIVACY-1 — data collection minimised and declared | **Pass** | The analytics dictionary is closed and gated; `analytics-gate.mjs` asserts zero network paths out of the analytics layer, so nothing leaves the device at all today. |
| PRIVACY-2 — user control over their data | **Pass** | Consent is affirmative and never pre-ticked (SEC-08), recorded with purpose, timestamp and notice version; sign-out purges. |
| PRIVACY-3 — data minimised in transit and at rest | **Open — Client** | The local retention limit is open item #14. `RetentionPolicy` is built and unparameterised. **F-06.** |

## Findings and remediation log

| ID | Severity | Finding | Owner | Status |
|---|---|---|---|---|
| **F-01** | **High** | Session cookies were persisted by `PersistCookieJar` to `<app documents>/.cookies/` — plaintext files in a directory iOS includes in device and iCloud backups. Breached SEC-02, SEC-03 and SEC-04. | Developer | **Closed** at AUTH-1 (`R-17`). Jar is in-memory; the Keychain interceptor was already carrying persistence, so the file store was a second copy of the value in the one place it must not be. Regression-gated by `secure-storage-audit.mjs`. |
| **F-02** | **High** | `android:usesCleartextTraffic="true"` permitted plaintext HTTP app-wide, from the project template onward. | Developer | **Closed** at HRD-1. Removed; network security config denies cleartext for every destination; debug variant scoped to loopback. Gated. |
| **F-03** | **High** | OS backup was enabled (`allowBackup` defaults true), so the entire data directory — including shared preferences — was eligible for cloud backup and device transfer. | Developer | **Closed** at HRD-1. `allowBackup=false` plus rules for both API generations. Gated. |
| **F-04** | **High** | `AuthRepository` logged sign-in, sign-up and get-session **response bodies in full** — the user's email address and session material, in a device log readable by tooling the user did not install. Breached SEC-03. | Developer | **Closed** at HRD-1. Bodies removed from the log line; everything now routes through `QDiagnostics`, which redacts by value shape and writes nothing in release. Gated: an interpolated `print`/`log` fails the build. |
| **F-05** | Medium | No certificate pins are configured, so transport security rests on the platform trust store alone. | **Client** (open item DEV-01) | Open. Implementation, tests and rotation runbook are delivered; the ticket is two pin values. Scheduled before production per SEC-13. |
| **F-06** | Medium | No local retention limit is defined for cached documents and identity artefacts (SEC-05). | **Client** (open item #14) | Open. Mechanism built and unparameterised. Sign-out purges unconditionally meanwhile, so the exposure is limited to a user who never signs out. |
| **F-07** | Medium | Endpoint authentication cannot be assessed: the native client has no authenticated transport (INT-02). | **Client** (`R-01`) | Open. Re-assess at HRD-2. |
| **F-09** | Medium | Root/jailbreak policy undecided (SEC-11, open item #15), so MASVS-RESILIENCE is unassessed. | **Client** (open item #15) | Open. Decision table and probe seam built; nothing detects until a policy exists, because logging a security signal nobody has decided how to act on is collection without a declared purpose under RA 10173. |
| **F-08** | Low | iOS cannot prevent a screenshot of an ID, a notarized document or a live session. | Developer / Client | **Accepted**, documented in `hrd-1-screenshot-matrix.md`. Mitigation proposed (attributable watermark on server-rendered previews) for Client decision. |
| **F-10** | Low | ONB-5's approved copy shows `juan@email.com` as the example address; `email.com` is a live third-party mailbox. | **Client** (copy) | Open — `WN-036`. One-word fix once approved; not changed unilaterally because the string is quoted verbatim from the ticket's approved pattern. |

**High/Critical scheduled for closure before production (SEC-13):** none open. F-01 through
F-04 were all found and closed within the M2 window, which is the argument for SEC-13
requiring this pass at M2 rather than at M5 — three of the four had been in the codebase
since the project template.

## What HRD-2 must re-assess

1. MASVS-AUTH-1 and F-07, once the transport exists.
2. MASVS-RESILIENCE, once open item #15 is answered.
3. Everything touching the KYC provider — MASVS-STORAGE and MASVS-PRIVACY against a real
   capture path, which does not exist today (`R-04`).
4. Pinning in a live build, once open item DEV-01 is answered.
5. SBOM automation per release, and closure of F-05, F-06, F-09, F-10.
