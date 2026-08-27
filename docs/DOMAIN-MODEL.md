# QLegal Mobile App — Domain Model (shared vocabulary)

One page so every ticket names the same things the same way. Names are the ticket package's own (TICKETS.md: 38 feature tickets + delivery Appendix); IDs are the TOR's.

## Glossary (ubiquitous language)

- **Binding design reference** — Annex A (10 onboarding screens) + Annex A-2 (11 in-app screens). Governs under DES-01; deviation without DES-03 written approval is **S2 by definition** (DES-36). A **proposed screen** is anything else: built only after written DSG-1 approval (DES-02).
- **Intent** — the ONB-3 choice `(a) notarize | (b) sign | (c) invited | (d) exploring`, recorded server-side. The **routing contract**: ONB-10's button label and destination derive from it — (a) → REQ-1, (b) → SGN-1, (c) → INV-1, (d) → NAV-1 browse-only with verification deferred (FR-ON-RES-03). Owned by ONB-3; NAV-1/SGN-1/INV-1 are consumers.
- **Design token** — the only legal way to use a colour or size. Royal `#4A0173`, deep `#2C0D46`, magenta `#B90173`, pink `#E0219E`, lavenders `#F4F0F8/#F9F4FC`. No raw hex in screen code (lint-enforced, DES-12); semantic additions need written approval (DES-13). Owned by FND-1.
- **Component library** — FND-1's set: buttons (one primary per screen), cards, gradient progress bar, checkmark list, input with below-field error slot, Qee slot, **confirmation dialog** (FR-GEN-06, SF-24), **signature-capture control** (built once; consumed by VID-2 per FR-VID-06 and SGN-1 per FR-SGN-04), **nav bar per Annex A-2** (FR-NAV-02: text labels, never icons alone). FR-GEN-11 makes it the single owner of target sizing (SF-10), spacing (SF-11) and the gesture tap-equivalent rule (SF-14) — verified by automated measurement.
- **Copy Deck** — D-05: every string in the app, version-controlled, Grade 5–6 readability (SF-15), structured English/Filipino/Taglish (SF-16). Annex copy is verbatim (DES-33); legal text is Client-supplied, never Developer-authored (DES-32). No hard-coded display strings anywhere (NFR-LOC-01, lint-enforced by LOC-1).
- **Route registry** — NAV-1's published list of every screen (FR-NAV-07). FND-4's support-coverage audit and SUP-1's help mapping key off it, so "help on 100% of screens" is *checked*, not assumed (AC-F-06).
- **Support affordance** — FND-4's route-level wrapper: chat + hotline visible on every screen incl. capture/liveness/session, never behind a menu or scroll (SF-27/28), proactive after two failures (SF-29), hotline dialable offline (NFR-OFF-04).
- **Session** — AUTH-1's bearer-token lifecycle. Issued on ONB-6 email verification; Keychain/Keystore only (SEC-02); expiry returns the user to prior context with data preserved (FR-AU-04); sign-out purges everything (SEC-05). Biometric unlock is convenience-only, never notarial identity (FR-AU-06).
- **Resume state** — the **server-derived** onboarding step (FR-ON-RES-01), owned by ONB-11. Survives relaunch, reinstall, second device; no entered value is ever retyped (FR-ON-RES-02, SF-25).
- **Invitation context** — the pending-invitation payload that must survive onboarding, app termination and reinstall so an invited signer lands on their document after verifying (FR-ON-RES-05). Persistence contract owned by ONB-11; resolution owned by INV-1 (deep link, deferred deep link, mismatch and expiry states).
- **Snapshot harness** — FND-2's 100/150/200% font-scale capture rig, the pre-merge gate for every screen ticket and the generator QA-1 reuses for conformance packs. Pseudo-localisation rides the same harness (AC-A-13).
- **Timeout service** — FND-6's SF-23 owner: no step timeout under 5 minutes anywhere; longer timeouts warn before expiry, offer one-tap "I need more time", preserve entered data (AC-A-09).
- **Wave gate** — the recurring QA pass (Appendix QA-1 conformance, QA-2 accessibility, QA-4 performance, QA-5 functional) that must clear before M2/M3/M4 acceptance, with final compilations before M5. Zero open S1/S2 at every gate (Sec. 9.6).
- **Delivery-process ticket** — one of the 12 Appendix tickets (GOV-1, DSG-1, REL-1/2, OBS-2, HRD-2, QA-1..5, CLO-1): milestone-gating engagement work that adds no app behavior. Feature tickets reference them by ID ("DSG-1 approval", "per REL-1") and those references resolve to the Appendix — a delivery ticket never appears in the feature build order.
- **Standard DoD** — TICKETS §3's 14 items; "Definition of done: Standard" in any ticket means all of them.
- **Open item** — an Annex E `[TO BE CONFIRMED]` value. Never assumed; logged in the GOV-1 risk register with owner + needed-by date. **#24 (signing-service determination) blocks DSG-1's signing designs and therefore SGN-1.**
- **Backend enablement gap** — Sec. 3.5's four named dependencies (bearer tokens, mobile MFA, push infrastructure, native KYC SDK). Coordinated in week 1, tracked as risk; **no insecure client-side substitutes**.
- **RTM row** — one row per MUST requirement (Annex C), carried by exactly one **owner** ticket; **consumers** cite for context only (§4.1 resolves the 16 shared requirements). Final RTM (D-20) has no orphan rows.

## State machines

### Onboarding progression & resume (ONB-1..11, Flow owned by ONB-11)
```
welcome ─► how-it-works ─► intent ─► name ─► email ─► verify-email ─► consent ─► id-capture ─► liveness ─► success
   ▲                                            │(AUTH-1 issues session)                          │
   └── any interruption (background / force-close / reinstall / 2nd device)                       ├─► approved ─► intent destination
                └─► resume at server-derived step, data intact (FR-ON-RES-01/02)                  └─► pending-review ─► notified
intent (d) exploring ─► NAV-1 browse-only ─► first real transaction ─► verification resumes at pending step ─► return to interrupted action
```

### Upload & scan status (DOC-1/DOC-2)
```
capturing (multi-page, per-page retake) ─► uploading ──connectivity loss──► paused ─► resumed / one-tap retry (capture never restarted)
uploading ─► being checked (not actionable, never an error) ─► ready ─► request-eligible
                                        └─► rejected ─► approved non-alarming copy + one-tap support
unknown backend state ─► safe fallback: "being checked" + support
```

### Payment outcome (REQ-2 — every hand-off resolves definitely)
```
review (full PHP total shown) ─► gateway hand-off ─► success (reference + receipt) | failure | cancel | timeout | pending ─poll/push─► resolved
duplicate tap / flaky retry ─► client-side guard; payment calls never auto-retried (NFR-OFF-07)
```

### Video session (VID-1/VID-2)
```
lobby (camera/mic/connection/battery checks, self-view, audio test) ─► join (single large action)
join ─► live (mic/camera/speaker/leave/help only) ─► signature (clearable, retry without penalty, confirm) ─► outcome screen
live ──disconnect (either side)──► auto-reconnect ─► rejoin; appointment never lost without approved recovery (FR-VID-07)
poor pre-session connection ─► warn + audio-only fallback where supported (NFR-OFF-05)
```

## Cross-epic ownership (watch these)
- **Signature-capture control** — owned by FND-1; consumed by VID-2 (FR-VID-06, the RTM owner) and SGN-1 (FR-SGN-04). Rule: one control, identical behaviour; neither consumer builds its own.
- **Route registry** — owned by NAV-1; FND-4's audit and SUP-1's help mapping key off it. Rule: a screen missing from the registry is a defect, not an exemption.
- **ONB-6 link infrastructure** (Universal Links / App Links, association files) — owned by ONB-6; reused by AUTH-3 recovery and INV-1 invitations; a store-submission dependency set up in Wave 1, not at M6.
- **Engines vs controls** — FND-2 owns the text-scaling engine and LOC-1 the locale engine; SET-1 owns only the Settings controls that drive them (FR-SET-01/02 per §4.1). NOT-1 owns the notification layer; SET-1 surfaces preferences; DEL-1 consumes delivery notifications (hence NOT-1 before DEL-1).
- **Copy Deck structure** — DSG-1 owns the deck; LOC-1 owns the externalisation architecture it loads through. Rule: LOC-1 lands before the first screen; DSG-1 approval precedes each owning ticket's build.
- **Timeout behaviour** — FND-6 owns SF-23 app-wide; AUTH-2, ONB-6, ONB-9 consume the warning/extension, never re-implement it.
- **Snapshot harness** — FND-2 owns; QA-1 reuses for conformance packs. Rule: one capture path, no second harness.