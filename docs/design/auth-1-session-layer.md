# AUTH-1 — Session lifecycle and secure storage

**Owner:** AUTH-1 · **Milestone:** M2 · **Status: PARTIAL — see §1**
**TOR:** FR-AU-01, FR-AU-04, FR-AU-05, FR-AU-06, FR-AU-08; SEC-01..05; INT-02
**Screen:** `mock_signin.png` — Proposed · **Notes:** `WN-021`, `WN-024` · **Risks:** `R-01`, `R-17`

---

## 1. What is built, and what is held

AUTH-1 was reported BLOCKED on three gates. FND-6's delivery removed one. Applying the same
test to the other two — *does this gate the whole ticket, or one part of it?* — separates
the ticket cleanly.

| In-scope item | Status |
|---|---|
| Secure token store | **Built** — and it closes `R-17` |
| Session lifecycle: restore, adopt, renew, expire | **Built** |
| Expiry → return-path handling | **Built** |
| Sign-out purge | **Built** |
| Biometric unlock toggle | **Built** — default off, unavailable until a plugin is chosen |
| Session issuance on email verification | **Seam built, transport held** |
| The sign-in **screen** | **Held** — `mock_signin.png` is unapproved (DES-02) |

**The transport is the only genuinely blocked part.** The published `/api/v1` has no
`Authorization: Bearer` path — verified rather than assumed: no `addBearerAuth`, no bearer
plugin in `packages/auth/src/`, and every inbound `Authorization` match in the backend is
an outbound call to a third party. `AuthClient` is that specification expressed as code;
`auth-1-client-interface.md` is the same thing expressed for the backend team.

**What ships refuses rather than pretends.** `UnavailableAuthClient` throws a typed
`QFailure` whose recovery is a human. A stub returning a fabricated session would be the
insecure client-side substitute Sec. 3.5 prohibits, arriving through the back door — and a
gate asserts the transport is still unimplemented, so a partial one cannot be merged while
the contract is unanswered.

**The template's cookie sign-in still works and was not removed.** Replacing a working
sign-in with one that cannot reach an endpoint would be a regression dressed as progress.

## 2. R-17 closed: credentials off the filesystem

The template persisted Better Auth session cookies **twice** — once into Keychain/Keystore,
correctly, and once into `<app documents>/.cookies/` as plaintext files via
`PersistCookieJar`. On iOS that directory is in device and iCloud backups by default: a
direct breach of SEC-02 (Keychain and Keystore **only**), SEC-03 and SEC-04.

I previously recorded this as "closes with R-01, in AUTH-1, not before", reasoning that
deleting the jar while the backend authenticates by cookie would break sign-in. That was
wrong on inspection: **persistence across launches was never the file jar's job.** The
interceptor beside it already reads the cookie back from Keychain on every request and
writes each `set-cookie` there. The file store was a second copy of the same value, in the
one place it must not be. The jar is now in memory; sign-in is unaffected.

`secure-storage-audit.mjs` fails the build if any file-backed credential store reappears.

## 3. The audit is performed, not asserted

AUTH-1's fourth criterion is phrased *"Given storage inspection, when audited…"*, and a
criterion phrased that way decays the moment nobody audits. So it runs on every build and
writes the evidence table the Definition of Done asks to be attached
(`build/evidence/auth-1/secure-storage-audit.md`):

| Check | Requirement |
|---|---|
| Credential stores on the filesystem | SEC-04 |
| Session material in shared preferences | SEC-02 |
| Undeclared doors to the encrypted vault | SEC-02 |
| Shipped environments without TLS | SEC-01 |
| Bearer transport implemented ahead of its contract | Sec. 3.5, R-01 |

**Four doors, each namespaced.** D-02 makes AUTH-1 "the only code that touches the token
store"; FND-6 owns `draft_`, AUTH-1 owns `auth_`, and tests assert each purge leaves the
other's keys alone. Same vault, different drawers.

**What the audit cannot do** is prove what the *platform* does with what the app writes. A
Keychain dump, a backup extraction, an `adb backup` — those are HRD-1's MASVS pass, for
which this is the input.

## 4. FR-AU-08 — no credential is retained, structurally

The password is a **parameter** of `AuthClient.issue`, never a field. It exists for the
length of one call. `Session` carries an access token, a refresh token, an expiry and an
opaque account reference — nothing from which a password could be reconstructed, and
nothing a "store it so we can re-authenticate silently" shortcut could hide in.

`Session.toString()` reveals **only the expiry**. The commonest way a token reaches a log is
a `toString` someone interpolated while debugging; there is nothing here to leak, so that
debugging session cannot become an incident (SEC-03, SEC-04).

## 5. FR-AU-04 — returning the user where they were

Two halves, deliberately kept apart:

* **Where they were** — `ReturnPath`, held by the controller and recorded by the route
  shell rather than by screens. A screen that forgets is a user who signs back in and lands
  on the home page having lost their place, which is the outcome the requirement exists to
  prevent.
* **What they typed** — FND-6's `DraftStore`, which is on disk and therefore survives a
  process death that the in-memory route would not.

An expired session is **not deleted at restore**. The token is useless, but the account is
still the one to come back to, and sign-out is a deliberate act that this was not. A
location recorded *after* expiry is ignored — by then it is wherever the sign-in redirect
sent them, not where they were.

## 6. FR-AU-05 — the purge runs to the end

Sign-out revokes server-side **first**, while the refresh token still exists. Purging first
would throw away the token needed to revoke, leaving a live session on the server that
nothing can now end.

Every purge step runs even when an earlier one throws, and the first error surfaces
afterwards. Aborting at the first failure leaves a user who asked to be signed out with
some of their data still on the device and no indication of which. A failed revoke never
prevents the local clear: a user who asked to be signed out is signed out.

The purge is an explicit list rather than `deleteAll()` on the vault — wiping everything
would clear FND-6's drafts too, which is the right outcome reached the wrong way, and would
silently take a future owner's data with it.

## 7. FR-AU-06 — the clause with legal teeth

> *"convenience-only, default off, and **never** substitutes for notarial identity
> verification."*

The third clause is the one that matters. A fingerprint proves the same person is holding
the phone; it does not prove who they are to a notary. An implementation that let it stand
in for ONB-8's ID capture or ONB-9's liveness check would be a legal defect wearing a
usability feature's clothes.

So `BiometricUnlock` can unlock **an existing local session** and nothing else — it has no
path to issuing one — and `prohibitedPurposes` names the notarial contexts explicitly:
`identity_verification`, `liveness_check`, `notarial_session`, `document_signing`. Named
rather than derived, because the risk is somebody later deciding that "they already used
Face ID" is good enough. Refused loudly in debug and silently in release, so the assertion
is not the only safeguard.

Default off, and the toggle is offered only when hardware is present **and enrolled** —
offering a switch that cannot work is worse than not offering one. The shipped
authenticator reports unsupported, so today the feature is absent rather than broken.

## 8. Test-case index (RTM column 9)

| ID | Test | Requirements |
|---|---|---|
| AUTH1-T01 | `session_test.dart` — a session never describes itself loggably | SEC-03, SEC-04 |
| AUTH1-T02 | `session_test.dart` — expiry against an injected clock, warning window | FR-AU-04, SF-23 |
| AUTH1-T03 | `session_test.dart` — round-trip; a partial record is refused | SEC-02 |
| AUTH1-T04 | `token_store_test.dart` — material exists only at the namespaced key | SEC-02 |
| AUTH1-T05 | `token_store_test.dart` — unreadable storage loses the session, not the app | SEC-02 |
| AUTH1-T06 | `token_store_test.dart` — the FND-6 boundary, both directions | SEC-05, D-02 |
| AUTH1-T07 | `session_controller_test.dart` — a valid session opens without re-auth | FR-AU-01 |
| AUTH1-T08 | `session_controller_test.dart` — expiry returns the user, data intact | FR-AU-04 |
| AUTH1-T09 | `session_controller_test.dart` — renewal, and refusal without throwing | FR-AU-04 |
| AUTH1-T10 | `session_controller_test.dart` — sign-out clears all; revoke-before-purge | FR-AU-05, SEC-05 |
| AUTH1-T11 | `session_controller_test.dart` — one notification per change | — |
| AUTH1-T12 | `biometric_unlock_test.dart` — notarial purposes refused by name | FR-AU-06 |
| AUTH1-T13 | `biometric_unlock_test.dart` — default off; offered only when usable | FR-AU-06 |
| AUTH1-T14 | `biometric_unlock_test.dart` — the shipped authenticator offers nothing | FR-AU-06 |
| AUTH1-T15 | `auth_client_test.dart` — the shipped transport refuses, typed | INT-02, Sec. 3.5 |
| AUTH1-T16 | `auth_client_test.dart` — no credential is retained anywhere | FR-AU-08 |
| AUTH1-T17 | `sign_out_purge_test.dart` — everything goes; later owners can enrol | FR-AU-05 |
| AUTH1-T18 | `sign_out_purge_test.dart` — a mid-purge failure leaves nothing behind | FR-AU-05, SEC-05 |
| AUTH1-T19 | `auth_provider_test.dart` — one notifier; the router reads it | FR-AU-01, D-02 |
| AUTH1-T20 | `auth_provider_test.dart` — biometric default off; not in the vault | FR-AU-06, SEC-02 |
| AUTH1-T21 | `auth_provider_test.dart` — the purge spans every owner | FR-AU-05, SEC-05 |
| AUTH1-G01 | `secure-storage-audit.test.mjs` — all five audit assertions, both directions | SEC-01..05 |

## 9. What lands when the contract does

One class implementing `AuthClient` against §2 of `auth-1-client-interface.md`, one provider
override, and the gate assertion in §5 of the audit removed **as part of that ticket**
rather than as part of a merge. No screen changes, no re-testing of the lifecycle: every
branch above is already exercised against a recording double.
