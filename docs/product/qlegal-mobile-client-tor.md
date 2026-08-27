# TERMS OF REFERENCE (TOR)

## Design and Development of the Quanby Legal ("QLegal") Mobile Application — Client-Side Application

**Issued by:** Quanby Solutions, Inc.
**Product:** Quanby Legal (QLegal) — Electronic Notarization Platform for the Republic of the Philippines
**Engagement:** Design, development, testing, deployment and warranty support of the QLegal **client-side** mobile application for iOS and Android
**Reference No.:** [TO BE CONFIRMED]
**Version:** 1.1 (supersedes v1.0)
**Date of Issue:** [TO BE CONFIRMED]
**Deadline for Submission of Proposals:** [TO BE CONFIRMED]

---

### Document Control

| Item | Detail |
|---|---|
| Document Owner | Quanby Solutions, Inc. — Product Management |
| Approving Authority | [TO BE CONFIRMED — name and designation of the Client's authorized signatory] |
| Technical Focal Person | [TO BE CONFIRMED] |
| Design Source of Truth | **Annex A — Approved QLegal Mobile Onboarding UI Mockup** (10 screens) **and Annex A-2 — Approved QLegal In-App UI Mockup, rebranded** (11 screens). Both annexes are attached to and form an integral part of this TOR. |
| Work Breakdown | **Annex F** — the authoritative epic, ticket and build-sequence breakdown from which the Developer's ticket backlog is derived |
| Classification | Confidential — for procurement use only |
| Governing Law | Laws of the Republic of the Philippines |

### Revision History

| Version | Date | Author | Description |
|---|---|---|---|
| 1.0 | [TO BE CONFIRMED] | Quanby Solutions, Inc. | Initial issuance for procurement |
| 1.1 | [TO BE CONFIRMED] | Quanby Solutions, Inc. | Corrections following backlog reconciliation. **(a)** Annex A-2 (11 approved in-app screens) added as a binding design reference; DES-01, DES-02, DES-35 and DES-36 extended to all 21 approved screens. **(b)** Module J (App Home and Navigation Shell) added — v1.0 named no post-onboarding destination. **(c)** Module K (Signing and Signer Invitation) added — v1.0 left onboarding intents (b) "sign a document" and (c) "invited to sign" without an owning flow. **(d)** Milestone table corrected: Module F (delivery) moved from M3 to M4, which it depends on. **(e)** SF-23 timeout-extension behaviour, NFR-OFF-04 offline content scope, and SF-11/SF-14 layout and gesture rules given explicit owners. **(f)** Section 9.2 extended with functional regression, end-to-end journey and UAT-support obligations against deliverable D-09. **(g)** Annex F added. |

### How to Read This Document

- Requirements are uniquely numbered (e.g. `FR-ON-04`, `SF-07`, `SEC-03`) and are **binding**. Each is written to be independently verifiable during User Acceptance Testing (UAT).
- The keywords **MUST**, **MUST NOT**, **SHALL**, **SHOULD** and **MAY** are used in the sense of RFC 2119. **MUST/SHALL** requirements are mandatory and their failure constitutes non-acceptance.
- Items marked **[TO BE CONFIRMED]** are pending Client confirmation. Bidders MUST NOT substitute assumed figures; they may state assumptions separately in their proposal.
- Annex C provides the Requirements Traceability Matrix template that the Developer MUST maintain and submit with every milestone.
- **Annex F** decomposes this TOR into epics and tickets with a mandated build sequence. Where Annex F and the body of this TOR appear to differ on *what* is required, the body governs; Annex F governs *sequence and ownership*.

---

# 1. Project Background and Rationale

## 1.1 The Client

Quanby Solutions, Inc. ("the Client") is a Philippine information technology solutions company and the owner and operator of **Quanby Legal ("QLegal")**, an electronic notarization platform operating as a **Supreme Court–accredited Electronic Notarization Facility (ENF)**. QLegal enables members of the public to have documents notarized and signed online by a duly **commissioned Electronic Notary Public (ENP)**, remotely, 24/7, from anywhere in the Philippines.

## 1.2 The Existing Platform

QLegal today operates as a web platform supported by a production backend service. The platform already provides, among others:

- account creation, session management and multi-factor authentication;
- identity verification (KYC), including government ID capture and liveness detection through an accredited identity-verification provider;
- document upload, virus scanning and secure storage;
- appointment booking with commissioned ENPs, covering notarial acts such as **acknowledgment** and **jurat**, in both remote (REN) and in-person (IEN) modes;
- live audio-visual notarial sessions;
- electronic signature workflows, including signer invitation and signing links;
- issuance and delivery of notarized documents together with their evidentiary/audit records;
- real-time in-app events and messaging.

The mobile application procured under this TOR is a **new native client** for this existing platform. It consumes the Client's existing versioned API (`/api/v1/...`) and MUST NOT re-implement business logic already owned by the backend, except where this TOR expressly requires client-side behaviour (for example, offline queueing and accessibility handling).

## 1.3 The Problem

Electronic notarization in the Philippines is disproportionately valuable to the people who find it hardest to use: senior citizens, persons with reduced mobility, overseas Filipino workers and residents of areas far from a notary's office. For these users, a trip to a notary public is a genuine burden — travel, queuing, cost and physical risk.

The current web experience, however, presumes a level of digital fluency and a screen-and-keyboard setup that many of these same users do not have. Field observations and support-channel feedback indicate that the highest-friction points are precisely those an older or less technical user meets first: account creation, email verification, ID photo capture and liveness checking. Users who abandon at these steps never reach the service that would have benefited them most.

## 1.4 Rationale

The Client has therefore approved the development of a **dedicated, deliberately simplified mobile application** whose primary design constraint is that **a Filipino senior citizen with a mid-range smartphone and no technical assistance can complete the entire journey unaided** — from first launch to receiving a notarized document.

This is not a re-skin of the web application. It is a distinct product decision: fewer choices per screen, larger type, plainer language, a guiding mascot, and human help never more than one tap away. Accordingly, this TOR treats **senior-friendly accessibility as a functional, testable acceptance requirement**, not as a design preference (see Sections 5.1 and 9.4).

The Client has separately approved the onboarding user interface design attached as **Annex A** and the in-app user interface design attached as **Annex A-2**. Together they are the **official and binding visual and interaction reference** for this engagement (see Section 6).

## 1.5 Regulatory Context

The application is a channel into a regulated notarial service. All workflows MUST align with the **Rules on Electronic Notarization** promulgated by the **Supreme Court of the Philippines**, the **2004 Rules on Notarial Practice** as amended, and the Client's obligations as an accredited ENF. All processing of personal data MUST comply with **Republic Act No. 10173 (Data Privacy Act of 2012)**, its Implementing Rules and Regulations, and applicable National Privacy Commission (NPC) issuances. Electronic documents and signatures are governed by **Republic Act No. 8792 (E-Commerce Act)** and the **Rules on Electronic Evidence**.

Where a legal or regulatory requirement conflicts with a usability requirement in this TOR, the **legal requirement prevails**, and the Developer MUST raise the conflict in writing to the Client rather than resolve it unilaterally.

---

# 2. Objectives

## 2.1 General Objective

To design, develop, test, deploy and support a production-grade, senior-friendly **QLegal client mobile application** for iOS and Android that allows any adult in the Philippines to have a document notarized or signed by a commissioned Electronic Notary Public, without assistance and without prior technical knowledge.

## 2.2 Specific Objectives

| ID | Objective | Measure of Success |
|---|---|---|
| OBJ-01 | Deliver the approved design exactly as designed in Annex A and Annex A-2 | 100% of the 21 approved screens implemented and signed off as pixel-faithful by the Client (Section 6.8) |
| OBJ-02 | Make the application usable by senior citizens without assistance | ≥ 90% unassisted task completion of the onboarding flow by testers aged 60+ (Section 9.4) |
| OBJ-03 | Reduce onboarding abandonment relative to the web experience | Onboarding completion rate ≥ [TO BE CONFIRMED]%, measured by in-app analytics funnel |
| OBJ-04 | Deliver the full notarization journey on mobile | A user can complete request → upload → payment → live notarial session → receipt of notarized document entirely in-app |
| OBJ-05 | Meet accessibility standards as a contractual obligation | WCAG 2.1 Level AA conformance for all mobile screens, evidenced by an audit report (Section 9.3) |
| OBJ-06 | Comply with Philippine notarial and data-privacy law | Compliance checklist in Annex D fully satisfied and countersigned |
| OBJ-07 | Deliver a maintainable, hand-over-ready codebase | Source, documentation and build pipeline transferred; Client engineers can build and release without Developer intervention |
| OBJ-08 | Ensure human help is always reachable | One-tap chat and hotline access verified present and functional on 100% of screens (SF-27) |

## 2.3 Success Criteria (Programme Level)

The engagement is successful when: (a) all **MUST** requirements are accepted; (b) the senior-user testing round in Section 9.4 passes its thresholds; (c) both apps are live on the Apple App Store and Google Play under the Client's developer accounts; and (d) the warranty period in Section 12 has commenced with no open Severity 1 or Severity 2 defects.

---

# 3. Scope of Work

## 3.1 Summary

The Developer SHALL deliver the **client-side (document owner / signer) mobile application** end-to-end: UX implementation of the approved design, front-end development, integration with the Client's existing backend APIs and third-party SDKs, testing (including senior-user testing), store submission, and warranty support.

## 3.2 Modules In Scope

### Module A — Onboarding (Annex A, Screens 1–10)

The complete first-run experience as approved:

1. Welcome screen with the mascot **"Qee"**
2. How it works
3. Choose an option — *notarize a document / sign a document / I was invited to sign / just exploring*
4. Enter name
5. Enter email
6. Email verification via link
7. Identity verification introduction
8. Government ID photo capture (e.g. Philippine driver's licence)
9. Liveness check with head-turn instructions
10. Success screen leading into the main application

Plus the two persistent elements shown in the mockup: **"Need help? We're here for you"** support access (chat and phone) and the **data-security notice**.

### Module B — Account, Authentication and Session Management

Account creation and sign-in, email verification, multi-factor authentication (OTP), session persistence and refresh, secure sign-out, session expiry handling, account recovery, device management and the platform maintenance kill-switch.

### Module C — Document Upload and Management

Document capture (camera), file selection (device storage and cloud file providers), multi-page handling, upload with progress and resumability, virus-scan status handling, document list, document detail, preview/read, rename, delete (with confirmation) and status tracking.

### Module D — Notarization Request, Notary Selection and Payment

Selection of notarial act (acknowledgment, jurat, and others exposed by the backend), selection of mode (remote/in-person as applicable), ENP selection or assignment, scheduling, addition of other signers/parties where the flow requires, fee display, payment through the platform's payment gateway, and payment status handling including failure and retry.

### Module E — Notary Video Session

Pre-join lobby (device permission checks, camera/microphone test, connection check and any pre-session verification the backend requires), live audio-visual session with the ENP, in-session document view, electronic signature capture, in-session guidance from Qee, graceful handling of disconnection and reconnection, and post-session confirmation.

### Module F — Notarized Document Delivery

Notification of completion, secure in-app viewing of the notarized document and its notarial/audit record, verification reference where the platform provides one, download to device, and sharing through the OS share sheet.

### Module G — Notifications

Push notifications (iOS and Android) and in-app notification centre for: email verification reminders, identity-verification outcome, appointment confirmation and reminders, "your notary is ready", payment outcome, document ready, and signer invitations. Includes device-token registration, user-level notification preferences, and quiet-hours handling.

### Module H — Support and Help

Persistent one-tap access to live chat support and a telephone hotline from **every** screen; contextual help content; an FAQ written at the reading level required by SF-15; and a "call me back" request path for users who cannot proceed.

### Module I — Settings and Profile

Profile view and edit, **text-size setting** (SF-02), language setting (SF-16), notification preferences, haptic/sound feedback toggles, privacy and consent management including consent withdrawal and data-deletion request (SEC-12), legal documents (Terms, Privacy Notice), and application version/build information.

### Module J — App Home and Navigation Shell (Annex A-2)

The post-onboarding destination and the persistent navigation structure of the application: the home screen (greeting, primary action, secondary actions, recent documents with plain-language status), the app-wide navigation bar as approved in Annex A-2, empty states, the browse-only state for users who selected "I'm just exploring", and the deferred-verification entry points that resume identity verification when such a user initiates a real transaction.

> **Note.** Version 1.0 of this TOR described the destinations of the four onboarding intents but named no home screen or navigation shell. Module J closes that gap. Every screen in Modules B–I is mounted inside this shell.

### Module K — Signing and Signer Invitation

Two journeys that are distinct from Module D's notarization request and were not separately scoped in version 1.0:

**K.1 — Signing a document (onboarding intent (b)).** The path for a user who selects *"I want to sign a document"*. Where the platform exposes electronic signing as a service distinct from notarization, this module delivers that flow end-to-end: document selection or upload, signer designation, signature placement and capture, submission, and delivery of the signed document. Where the Client confirms that signing is delivered as a variant of the Module D request wizard rather than a separate service, this module reduces to the intent routing and the wizard variations required — the Developer MUST obtain that confirmation in writing before build (Annex E, open item #24).

**K.2 — Signer invitation (onboarding intent (c)).** The path for a person invited by someone else: resolution of an invitation opened from an email or link (including the deferred case where the application is not yet installed), preservation of invitation context through onboarding and identity verification, arrival at the correct document or session, surfacing of pending invitations in the document list, and plain-language handling of invalid, expired, already-completed and email-mismatched invitations.

## 3.3 Explicitly Out of Scope

The following are **not** part of this engagement unless subsequently agreed in writing through the change-control process (Section 10.4):

- The **Electronic Notary Public (ENP) application** or any notary-side tooling;
- Administrative, super-administrative or back-office consoles;
- Backend/API development, except the interface-level coordination described in Section 3.5;
- Changes to the existing QLegal web application;
- Design or development of enterprise/corporate bulk-intake features;
- Marketing website, app-store creative beyond the required store listing assets, and paid user acquisition;
- Content authoring of legal templates and notarial forms (supplied by the Client);
- Procurement and cost of third-party services and licences (borne by the Client unless stated otherwise in Section 11).

## 3.4 Technical Scope and Platform Targets

| ID | Requirement |
|---|---|
| TS-01 | The application SHALL be delivered for **both iOS and Android** from a single **Flutter** codebase, consistent with the Client's existing `apps/mobile` workspace and monorepo tooling. Any proposal to use a different framework MUST be justified in the bid and is subject to Client approval. |
| TS-02 | Minimum supported versions: **iOS 15.0** and later; **Android 8.0 (API 26)** and later. Target SDK versions MUST meet the then-current Apple App Store and Google Play submission requirements at each release. |
| TS-03 | The application MUST be verified on a Client-approved device matrix including at least: one low-tier Android device (≤ 3 GB RAM), one mid-tier Android device, the smallest supported iPhone screen, and one large-screen/tablet form factor. Final matrix: Annex E, open item #4. |
| TS-04 | The application MUST support both portrait and landscape orientation without loss of content or functionality, or MUST lock orientation to portrait consistently and justify the decision in the Design Specification. Where locked, the video session screen MUST still function correctly when the device is rotated. |
| TS-05 | The application MUST consume the Client's versioned REST/oRPC API at `/api/v1/...`, using the contracts published by the Client. The Developer MUST NOT depend on undocumented or development-only endpoints (for example, non-production OpenAPI routes). |
| TS-06 | Source code SHALL be maintained in the Client's repository, on branches and with a commit and pull-request workflow agreed with the Client's engineering lead. |
| TS-07 | The application MUST be built through a reproducible CI pipeline producing signed artifacts (`.ipa`, `.aab`) and distributable test builds (TestFlight and Google Play internal testing, or Client-approved equivalents). |
| TS-08 | The application MUST NOT embed secrets, private keys or provider credentials in the client binary or in source control. Configuration MUST be injected at build time per environment (development, staging, production). |

## 3.5 Integrations and Dependencies

The Developer SHALL integrate the following. The Client SHALL provide credentials, sandbox access and technical contacts.

| ID | Integration | Purpose | Client Provides |
|---|---|---|---|
| INT-01 | QLegal Backend API (`/api/v1`) | All business functionality | API contracts, environment URLs, test accounts |
| INT-02 | Authentication service (session/bearer tokens, OTP MFA) | Sign-up, sign-in, MFA, session lifecycle | Auth configuration; native-client token support |
| INT-03 | Identity verification / KYC provider (incumbent: HyperVerge) | ID capture, document authenticity, liveness | Native SDK licence, keys, sandbox |
| INT-04 | Real-time video (incumbent: LiveKit) | Notarial audio-visual session | Token endpoint, server URL, room policy |
| INT-05 | Real-time events (Socket.IO, `/events` namespace) | Session state, messages, maintenance banner | Namespace contract, auth handshake |
| INT-06 | Payment gateway (incumbent: TLPE/AltPayNet) | Notarial and platform fees | Merchant configuration, sandbox, settlement rules |
| INT-07 | Blockchain/document notarization and signing service (incumbent: DocOnChain) | Signing links, signer invitation and evidentiary anchoring, where the flow requires | Endpoint behaviour, link-handling rules, invitation-resolution contract |
| INT-08 | Push notification services (FCM / APNs) | Module G | Developer accounts, certificates/keys |
| INT-09 | Live chat support platform | Module H | Vendor selection and SDK/keys — [TO BE CONFIRMED] |
| INT-10 | Analytics and crash reporting | OBJ-03, quality monitoring | Vendor selection and keys — [TO BE CONFIRMED]; MUST be privacy-compliant per SEC-09 |

**Known platform gaps.** The Client's internal readiness assessment records that native **bearer-token authentication**, **mobile MFA**, **push notification infrastructure**, and **native (non-web) KYC SDK invocation** require backend enablement. The Developer SHALL: (a) specify the exact client-side interface it requires for each; (b) coordinate with the Client's backend team on delivery dates; and (c) reflect any dependency slippage in the risk register (Section 10.5) rather than silently deferring scope. The Developer MUST NOT work around these gaps with insecure client-side substitutes (for example, storing raw credentials to replay sign-in).

## 3.6 Assumptions

1. The Client's backend, ENP supply and notarial workflows are operational and remain available for integration testing throughout the engagement.
2. The Client provides all legal copy (Terms of Service, Privacy Notice, consent texts) and all Filipino/Taglish translations for review; the Developer implements and lays them out.
3. Third-party service costs, store developer-account fees and infrastructure costs are borne by the Client.
4. Client review turnaround on submitted deliverables is **five (5) working days** unless otherwise agreed; delays beyond this shift dependent milestone dates on a day-for-day basis.

---

# 4. Functional Requirements

## 4.1 General Rules Applicable to All Screens

| ID | Requirement |
|---|---|
| FR-GEN-01 | Every screen MUST present **exactly one primary task** and **at most one primary action button**, per the approved design (SF-12). |
| FR-GEN-02 | Every onboarding screen MUST display the **progress indicator** showing current step and total steps (SF-20). |
| FR-GEN-03 | Every screen MUST provide **one-tap access to human support** — chat and phone — per SF-27 and Module H. |
| FR-GEN-04 | Every screen that can be navigated forward MUST provide a clearly labelled, large **Back** control that returns the user to the previous step **without data loss** (SF-21). |
| FR-GEN-05 | All errors MUST be shown in plain language, MUST state what happened and what to do next, and MUST NOT display raw error codes, stack traces or provider messages to the user. A support-referenceable code MAY be shown in small text beneath the plain-language message. |
| FR-GEN-06 | All destructive or irreversible actions MUST require explicit confirmation naming the consequence (SF-24). |
| FR-GEN-07 | Onboarding progress MUST be persisted server-side and locally, so that a user who closes the app, loses connectivity, or changes device resumes at the correct step (FR-ON-RES). |
| FR-GEN-08 | Every screen MUST be fully operable by screen reader with meaningful labels, correct reading order and announced state changes (SF-30). |
| FR-GEN-09 | Loading states longer than 1 second MUST show a friendly, mascot-consistent indicator with reassuring text; the user MUST never see an unexplained blank screen. |
| FR-GEN-10 | The application MUST handle the platform maintenance kill-switch by showing an approved, non-alarming maintenance screen with support contact details. |
| FR-GEN-11 | The shared component library MUST implement, once and centrally, the layout and interaction rules that apply everywhere: minimum touch-target sizing and spacing (SF-10, SF-11), the tap-equivalent rule for every gesture-based action (SF-14), the confirmation pattern for irreversible actions (SF-24), and the timeout-extension behaviour (SF-23). Screens MUST consume these components rather than re-implement the rules, and conformance MUST be verifiable by automated measurement or lint rather than screen-by-screen inspection alone. |

## 4.2 Module A — Onboarding Screens (referencing Annex A)

> **Binding note.** Each requirement below describes the behaviour of the correspondingly numbered screen in **Annex A**. Where this text and Annex A differ in visual detail, **Annex A governs the visual design** and the Developer MUST raise the discrepancy in writing. Where they differ in *behaviour*, this Section governs.

### FR-ON-01 — Screen 1: Welcome

| Aspect | Requirement |
|---|---|
| Purpose | Introduce QLegal and the mascot Qee; establish trust and set a reassuring tone. |
| Content | QLegal logo and "QUANBY LEGAL" wordmark; Qee illustration as approved; welcome headline; one-to-two-line value statement covering notarization and signing online with a commissioned Electronic Notary Public, 24/7, anywhere in the Philippines; reassurance line in Qee's voice (e.g. *"You don't need to be tech-savvy. I'll walk you through each step."*). |
| Primary action | A single primary button (e.g. **Get Started**) styled per Section 6.2. |
| Secondary action | Sign-in entry point for returning users, visually subordinate but with a full-size touch target. |
| Persistent | Support access (chat + phone); data-security notice as designed. |
| Behaviour | On launch, if a valid session exists the app MUST bypass onboarding and resume at the correct state (FR-GEN-07). First launch MUST NOT request any OS permission before the step that needs it (SEC-10). |
| Acceptance | Screen matches Annex A; primary action advances to Screen 2; screen reader announces the welcome content in a logical order; text remains fully legible at 200% OS font scale. |

### FR-ON-02 — Screen 2: How It Works

| Aspect | Requirement |
|---|---|
| Purpose | Set expectations by explaining the service in three to four short steps, as designed. |
| Content | Numbered/iconographic step list exactly as approved; each step one short sentence at Grade 5–6 reading level; Qee present as guide. |
| Behaviour | Content MUST be readable without horizontal scrolling at any supported font scale; if content exceeds the viewport at large text sizes, the screen MUST scroll vertically with the primary action remaining reachable. |
| Acceptance | Matches Annex A; readable at 200% font scale without truncation or overlap; back navigation returns to Screen 1. |

### FR-ON-03 — Screen 3: Choose an Option

| Aspect | Requirement |
|---|---|
| Purpose | Route the user by intent. |
| Options | Exactly four, as approved: (a) **I want to notarize a document**; (b) **I want to sign a document**; (c) **I was invited to sign**; (d) **I'm just exploring**. |
| Presentation | Large, card-style, single-column, full-width selectable rows with icon, label and short supporting line; minimum touch target per SF-10; generous vertical spacing. |
| Behaviour | Selecting an option records the user's intent and MUST determine post-onboarding destination: **(a)** proceeds to the Module D notarization request flow; **(b)** proceeds to the Module K.1 signing flow; **(c)** proceeds to Module K.2 invitation entry/deep-link resolution; **(d)** proceeds to the Module J browse-only home state, where identity verification is deferred until the user initiates a real transaction. |
| Behaviour | Selection MUST be reversible: the user can return to this screen and change the choice at any point before completing onboarding. |
| Acceptance | All four options are individually selectable by touch and by screen reader; the recorded intent is transmitted to the backend and demonstrably changes the destination after Screen 10; an integration test exercises all four destinations. |

### FR-ON-04 — Screen 4: Enter Name

| Aspect | Requirement |
|---|---|
| Purpose | Capture the user's name for the account and for the notarial record. |
| Fields | Given name and surname as separate, clearly labelled fields presented in a single column (never side by side). Optional fields (middle name, suffix) MAY be included only if present in Annex A; if included they MUST be visibly marked *Optional*. |
| Input behaviour | Keyboard type set to name; autocapitalisation of words; autocorrect disabled; the field MUST scroll into view above the keyboard; the primary action MUST remain reachable when the keyboard is open. |
| Validation | Validate on submit, not aggressively per keystroke. Errors MUST appear directly beneath the offending field, in plain language, in an accessible error colour **and** with a non-colour indicator (icon + text), per SF-06/SF-07. |
| Legal note | Copy MUST inform the user, plainly, that the name should match their government-issued ID, because it will be used for identity verification and on the notarial record. |
| Acceptance | Valid input advances to Screen 5; invalid input produces a specific, actionable message; the entered name persists on back navigation. |

### FR-ON-05 — Screen 5: Enter Email

| Aspect | Requirement |
|---|---|
| Purpose | Capture and confirm the account email address. |
| Fields | A single email field, labelled, with keyboard type set to email, autocorrect and autocapitalisation off. |
| Validation | Format validation with a plain-language message (e.g. *"That email address doesn't look complete. It should look like juan@email.com."*). Backend duplicate-account handling MUST be surfaced as a helpful path ("You already have an account — sign in instead"), never as a bare error. |
| Copy | Explain plainly why the email is needed (verification, receipts, notarized document delivery). |
| Acceptance | Submitting a valid address triggers the verification email and advances to Screen 6; a duplicate address routes the user to sign-in with the address pre-filled. |

### FR-ON-06 — Screen 6: Email Verification

| Aspect | Requirement |
|---|---|
| Purpose | Confirm ownership of the email address via a verification link. |
| Content | Confirmation that the email was sent, showing the **exact address used**; instructions in Qee's voice, including a reminder to check the spam/junk folder. |
| Actions | (a) **Open email app** — deep link to the device's default mail application where the OS permits; (b) **Resend email** — enabled after a visible countdown of at most 60 seconds, with the countdown announced accessibly; (c) **Change email** — returns to Screen 5 with the current value editable. |
| Behaviour | The app MUST detect verification automatically — by deep link/universal link return **and** by polling or push — and advance without requiring the user to find their way back manually. |
| Timeouts | The verification link validity MUST be at least [TO BE CONFIRMED — recommended 24 hours]; **no in-app step timeout on this screen may be shorter than five (5) minutes** (SF-23). |
| Failure handling | Expired or already-used links MUST show a plain-language screen with a one-tap "Send me a new link" action, never a dead end. |
| Acceptance | Verification through the emailed link returns the user into the app at Screen 7; "Resend" produces a new email; "Change email" preserves prior data; the flow survives the app being backgrounded, force-closed and relaunched. |

### FR-ON-07 — Screen 7: Identity Verification Introduction

| Aspect | Requirement |
|---|---|
| Purpose | Explain, before any camera use, what identity verification is, why the law requires it, what will be captured, and how the data is protected. |
| Content | Short explanation in plain language; list of accepted government-issued IDs [TO BE CONFIRMED — Client to supply the accepted list]; the two steps ahead (ID photo, then a short video check); the approved **data-security notice**; and the estimated time to complete. |
| Consent | Explicit, unbundled consent to collect and process biometric and identity data, with a link to the Privacy Notice, captured and recorded with a timestamp (SEC-08). Consent MUST be an affirmative action; pre-ticked consent is prohibited. |
| Permissions | The camera permission MUST be requested only after this screen, accompanied by a plain-language pre-permission explanation. If permission is denied, the app MUST show a recovery screen explaining the consequence and offering (a) a one-tap route to OS settings and (b) one-tap human help. |
| Acceptance | No camera permission prompt occurs before this screen; consent is recorded server-side; denial of permission produces the recovery screen and never a crash or dead end. |

### FR-ON-08 — Screen 8: ID Photo Capture

| Aspect | Requirement |
|---|---|
| Purpose | Capture a usable image of the user's government-issued ID (the mockup illustrates a Philippine driver's licence). |
| Content | The approved **checkmark guidance list** of photo tips reproduced exactly as in Annex A (e.g. good lighting, all four corners visible, no glare, flat surface), with the illustrated example. |
| Capture UI | A large, unmistakable capture control meeting SF-10 sizing with generous margin from screen edges; an on-screen frame guide; live guidance where the SDK supports it. |
| Review | After capture, the user MUST see the captured image and be able to **Retake** or **Use this photo**, with both controls equally discoverable. |
| Back/front | Where the accepted ID type requires both sides, each side MUST be captured as a separate, one-task screen with its own guidance. |
| Failure handling | If the provider rejects the image, the reason MUST be translated into plain language and a specific corrective instruction (e.g. *"The photo was a bit blurry. Let's take it again — hold the phone steady and tap the button once."*). |
| Retries | At least three (3) attempts MUST be permitted before any escalation; on repeated failure the app MUST offer one-tap human help rather than blocking the user. |
| Alternative | Where the platform permits selecting an existing photo from the device instead of live capture, that option MUST be offered as a clearly labelled secondary action. |
| Acceptance | Successful capture advances to Screen 9; the guidance list matches Annex A exactly; rejection messages are plain-language and actionable; three retries are demonstrably available. |

### FR-ON-09 — Screen 9: Liveness Check

| Aspect | Requirement |
|---|---|
| Purpose | Confirm the live presence of the person whose ID was captured. |
| Instruction | On-screen, sequential head-turn instructions exactly as approved (e.g. *look straight, turn left, turn right*), delivered **one instruction at a time** in large type (SF-18). |
| Multi-modal guidance | Instructions MUST be available visually (text + illustration) and, where technically supported, by spoken audio and haptic cues, subject to the user's feedback settings (**SF-32**). |
| Timing | The user MUST be given a clear, unhurried countdown or readiness cue before capture begins. No step on this screen may impose a timeout shorter than five (5) minutes of user inactivity (SF-23). |
| Accessibility | Where the provider's liveness SDK cannot be made accessible to screen-reader or motion-limited users, the app MUST offer a documented **assisted alternative** — at minimum, one-tap contact with support to complete verification through a supported channel. This alternative MUST be described in the Accessibility Conformance Report. |
| Failure handling | Plain-language failure reasons; at least three (3) attempts; one-tap human help on repeated failure; no dead ends. |
| Acceptance | Successful liveness advances to Screen 10; instructions appear one at a time; reduced-motion setting is respected (SF-31); the assisted alternative is reachable and functional. |

### FR-ON-10 — Screen 10: Success

| Aspect | Requirement |
|---|---|
| Purpose | Confirm completion warmly and hand the user into the main application. |
| Content | Approved success illustration with Qee; congratulatory message in plain language; a clear statement of what happens next, tailored to the intent selected on Screen 3. |
| Primary action | A single primary button leading to the main application — labelled with the user's next real action (e.g. **Start my notarization**), not a generic label, wherever the intent is known. |
| Behaviour | If identity verification is pending manual review rather than instantly approved, this screen MUST say so plainly, state the expected waiting time, and confirm that the user will be notified. |
| Acceptance | Destination matches the Screen 3 intent for all four intents; pending-review state is handled with approved copy; onboarding is marked complete server-side and does not reappear on subsequent launches. |

### FR-ON-RES — Onboarding Resume, Persistence and Exit

| ID | Requirement |
|---|---|
| FR-ON-RES-01 | The server-derived onboarding step SHALL be the single source of truth for resumption; the app MUST resume at that step on relaunch, reinstall or sign-in from another device. |
| FR-ON-RES-02 | Entered data MUST persist across back navigation and app backgrounding; the user MUST NOT be made to retype anything already provided. |
| FR-ON-RES-03 | The "just exploring" path MUST allow the user to browse without completing identity verification and MUST resume the verification flow, at the correct step, when they later initiate a transaction (Module J). |
| FR-ON-RES-04 | If a user exits mid-flow, the application MAY send a reminder notification/email in accordance with the Client's consent and communications policy [TO BE CONFIRMED]. |
| FR-ON-RES-05 | Where onboarding was entered from a signer invitation (intent (c)), the invitation context MUST survive the entire onboarding and identity-verification sequence, including app termination and reinstall, and MUST deliver the user to the invited document or session on completion. |

## 4.3 Module B — Account, Authentication and Session Management

| ID | Requirement |
|---|---|
| FR-AU-01 | The app MUST support sign-in with the platform's supported credential methods and MUST persist sessions securely (SEC-02) so that routine reopening of the app does not force re-authentication. |
| FR-AU-02 | Where multi-factor authentication (OTP) is enabled for a user, the app MUST implement the full OTP flow — request, entry, resend with countdown, and verification — with the same senior-friendly rules as onboarding: large single-purpose entry, plain-language errors, no timeout shorter than five (5) minutes, and one-tap help. |
| FR-AU-03 | OTP entry MUST support paste and, where the OS provides it, automatic SMS/email code fill. |
| FR-AU-04 | Session expiry MUST be handled gracefully: the user is informed in plain language, returned to sign-in, and — after re-authentication — returned to where they left off, with in-progress data preserved wherever the backend permits. |
| FR-AU-05 | Sign-out MUST require confirmation and MUST clear all local session material, cached documents and tokens (SEC-05). |
| FR-AU-06 | Biometric unlock (Face ID / Touch ID / Android biometrics) SHOULD be offered as an **optional** convenience for re-entering the app, defaulted **off**, never as a replacement for the notarial identity verification required by law. |
| FR-AU-07 | Account recovery ("I forgot how to get in") MUST be reachable from the sign-in screen in one tap, with a flow that a non-technical user can complete unaided. |
| FR-AU-08 | The app MUST NOT store passwords or raw credentials on the device. |

## 4.4 Module C — Document Upload and Management

| ID | Requirement |
|---|---|
| FR-DOC-01 | The user MUST be able to add a document by (a) taking a photo of physical pages, (b) selecting a file from device storage, and (c) selecting a file from the OS document/cloud picker. Each route MUST be a large, plainly labelled option on a single screen. |
| FR-DOC-02 | Camera capture MUST support multi-page documents with on-screen page count, per-page retake, and page reordering using large controls, each with a simple-tap equivalent (SF-14). Automatic edge detection and de-skewing SHOULD be provided. |
| FR-DOC-03 | Supported file types and the maximum file size MUST be enforced client-side with a plain-language message stating the limit **before** an upload is attempted. Values: [TO BE CONFIRMED — Client to supply from platform policy]. |
| FR-DOC-04 | Uploads MUST display real progress, MUST survive app backgrounding, and MUST resume or offer one-tap retry after connectivity loss (NFR-OFF-02). |
| FR-DOC-05 | The app MUST reflect the backend's document scanning/processing state. A document that is not yet cleared MUST be shown as *being checked* in plain language, never as an error, and MUST NOT be actionable until cleared. A document rejected by scanning MUST show an approved, non-alarming explanation and a one-tap route to support. |
| FR-DOC-06 | The document list MUST show, for each document: a legible title, a plain-language status (e.g. *Waiting for your notary*, *Ready to sign*, *Notarized*, *You are invited to sign*), and a date. Status MUST be conveyed by text and icon, never by colour alone (SF-07). |
| FR-DOC-07 | Document preview MUST support pinch-zoom and MUST allow page navigation with large controls. |
| FR-DOC-08 | Deleting a document MUST require confirmation that names the document and states that the action cannot be undone (SF-24). |
| FR-DOC-09 | The document list and its statuses, as last retrieved, MUST remain viewable when the device is offline, with a plain indication that the list may not be current (NFR-OFF-04). |

## 4.5 Module D — Notarization Request, Notary Selection and Payment

| ID | Requirement |
|---|---|
| FR-REQ-01 | The request flow MUST follow the one-task-per-screen rule: document → notarial act → mode → notary selection or assignment → other signers (if any) → schedule → review → payment. Each step MUST show the same style of progress indicator as onboarding. |
| FR-REQ-02 | The notarial act selection (acknowledgment, jurat, and any other act exposed by the backend) MUST be presented in plain language with a one-line explanation of each in everyday terms, plus an optional "What's the difference?" help screen. |
| FR-REQ-03 | Where other signers or parties are required, the app MUST allow adding them one at a time, with clear indication of what each will receive and be asked to do. Invitations issued here MUST resolve through the Module K.2 journey on the recipient's device. |
| FR-REQ-04 | Scheduling MUST present available slots in a large, single-column, date-then-time sequence using localised Philippine time (Asia/Manila) and 12-hour format with AM/PM. Where the service is immediate/on-demand, the app MUST state expected waiting time plainly. |
| FR-REQ-05 | Before payment, a **review screen** MUST show, in large type: the document, the notarial act, the schedule, the parties, and the **total fee inclusive of all charges** in Philippine Pesos. |
| FR-REQ-06 | Payment MUST be completed in-app through the platform's gateway. The app MUST clearly indicate when the user is being handed to a secure payment page and MUST return them to a definite in-app outcome. |
| FR-REQ-07 | The app MUST handle every payment outcome explicitly: success, failure, cancellation, timeout and pending/under-verification. The user MUST never be left uncertain whether they have paid. Duplicate submissions MUST be prevented client-side. |
| FR-REQ-08 | On payment success, the app MUST display a confirmation with reference number and MUST make an official receipt/acknowledgement retrievable from the app. |
| FR-REQ-09 | Cancellation and rescheduling MUST be available where platform policy allows, with the applicable policy stated plainly before confirmation. |

## 4.6 Module E — Notary Video Session

| ID | Requirement |
|---|---|
| FR-VID-01 | A **pre-join lobby** MUST verify and plainly report: camera, microphone, connection quality, battery level and any pre-session checks the backend requires. Each failed check MUST come with a one-line fix instruction and a one-tap help option. |
| FR-VID-02 | The lobby MUST include a self-view and an audio test so the user can confirm they can be seen and heard **before** joining. |
| FR-VID-03 | The user MUST be able to join the session with a single, large, unmistakable action. |
| FR-VID-04 | During the session, on-screen controls MUST be limited to the essential set (microphone, camera, speaker, end/leave, help), each meeting SF-10 sizing, with text labels — not icons alone (SF-07). |
| FR-VID-05 | The session screen MUST allow the user to view the document under notarization and to sign electronically when prompted, with instructions delivered one at a time in large type. |
| FR-VID-06 | The signature capture control MUST be large, MUST allow clearing and retrying without penalty, and MUST confirm before final submission. |
| FR-VID-07 | Disconnection MUST be handled gracefully: the user is told plainly what happened, automatic reconnection is attempted, and the session is rejoinable. Neither party's disconnection may result in loss of the appointment without a clear, approved recovery path. |
| FR-VID-08 | The app MUST prevent the device from sleeping during an active session and MUST warn the user at low battery. |
| FR-VID-09 | Any recording of the session required by Supreme Court rules MUST be clearly disclosed to the user before joining, with the disclosure recorded (SEC-08). |
| FR-VID-10 | On session end, the app MUST show a definite outcome screen stating what happens next and when the document will be available. |

## 4.7 Module F — Notarized Document Delivery

| ID | Requirement |
|---|---|
| FR-DEL-01 | The user MUST be notified (push + in-app + email) when the notarized document is ready. |
| FR-DEL-02 | The notarized document MUST be viewable in-app, with its notarial details and verification reference presented in plain language. |
| FR-DEL-03 | The user MUST be able to download the document to the device and share it through the OS share sheet, with large, plainly labelled controls. |
| FR-DEL-04 | Where the platform issues a verification reference or link (including blockchain-anchored evidence), the app MUST present it in a form the user can copy or share, with a one-line explanation of what it proves. |
| FR-DEL-05 | Downloaded documents MUST be handled per SEC-05 (secure local storage and cleanup on sign-out), and MUST remain viewable in-app while the device is offline (NFR-OFF-04). |

## 4.8 Module G — Notifications

| ID | Requirement |
|---|---|
| FR-NOT-01 | The app MUST register the device for push notifications and MUST handle token refresh and de-registration on sign-out. |
| FR-NOT-02 | Notification permission MUST be requested at a contextually meaningful moment with a plain-language pre-prompt, never on first launch. |
| FR-NOT-03 | Tapping a notification MUST deep-link to the exact relevant screen, including when the app is closed. |
| FR-NOT-04 | An in-app notification centre MUST list notifications with plain-language titles, timestamps and read state. |
| FR-NOT-05 | Users MUST be able to control notification categories in Settings, and quiet hours MUST be honoured for non-urgent categories. Time-critical notices ("your notary is ready now") MAY override quiet hours where the user has consented. |
| FR-NOT-06 | Notification copy MUST comply with SF-15 (reading level) and MUST NOT expose sensitive document content in lock-screen previews. |

## 4.9 Module H — Support and Help

| ID | Requirement |
|---|---|
| FR-SUP-01 | A persistent, visible support affordance MUST be present on **every** screen, including modal and full-screen states such as camera capture and the video session, offering **Chat** and **Call** in one tap (SF-27). |
| FR-SUP-02 | "Call" MUST initiate a dialler pre-filled with the QLegal hotline [TO BE CONFIRMED]; hotline operating hours MUST be shown, and outside those hours the app MUST offer a "Request a call back" form. |
| FR-SUP-03 | "Chat" MUST open live chat with the user's context (screen, step, account reference) attached automatically so the user is not asked to explain where they are. |
| FR-SUP-04 | Contextual help MUST be available per screen, answering the questions that arise at that step, written at Grade 5–6 reading level. |
| FR-SUP-05 | An FAQ and a "How it works" refresher MUST be reachable from Settings and from the support sheet. |
| FR-SUP-06 | The support entry point MUST be reachable by screen reader and MUST be included in the accessibility focus order of every screen. |
| FR-SUP-07 | Help content already retrieved MUST remain viewable offline, and the support hotline number MUST remain visible and dialable with no connectivity (NFR-OFF-04). |

## 4.10 Module I — Settings and Profile

| ID | Requirement |
|---|---|
| FR-SET-01 | Settings MUST include a **Text Size** control offering at least four steps up to 200% of the base size, applied instantly and persisted (SF-02). |
| FR-SET-02 | Settings MUST include language selection per SF-16 [languages TO BE CONFIRMED]. |
| FR-SET-03 | Settings MUST include notification preferences, haptic feedback toggle and sound feedback toggle (SF-32). |
| FR-SET-04 | Settings MUST include Privacy: view consents given, withdraw consent where lawful, request a copy of personal data, and request account/data deletion (SEC-12), each with plain-language explanations of the consequence and a confirmed submission receipt. |
| FR-SET-05 | Settings MUST display the Terms of Service, Privacy Notice, app version and build number, and a "Contact us" entry. |
| FR-SET-06 | Profile editing MUST warn plainly that changes to legal name may require re-verification. |

## 4.11 Module J — App Home and Navigation Shell (referencing Annex A-2)

| ID | Requirement |
|---|---|
| FR-NAV-01 | The application MUST provide a **home screen** as approved in Annex A-2, containing: a greeting, **one** dominant primary action, clearly subordinate secondary actions, a list of recent documents with plain-language status, and Qee's presence — observing the one-primary-action rule (FR-GEN-01, SF-12). |
| FR-NAV-02 | The application MUST provide a **persistent navigation structure** exactly as approved in Annex A-2. Every navigation destination MUST meet SF-10 touch-target sizing, MUST carry a text label and never an icon alone (SF-07), MUST expose accessible labels and selected state to the screen reader, and MUST convey the active destination by more than colour. |
| FR-NAV-03 | Every screen in Modules B–I and K MUST be mounted inside this shell, so that the persistent support affordance (FR-SUP-01) and the contextual help mapping (FR-SUP-04) are inherited by default rather than added per screen. |
| FR-NAV-04 | Completion of onboarding MUST deliver the user to the destination determined by the FR-ON-03 intent. Users who selected "I'm just exploring" MUST arrive at home in a **browse-only state**, able to look around without completing identity verification. |
| FR-NAV-05 | When a browse-only user initiates any action requiring a verified identity, the app MUST explain plainly why verification is now needed and MUST resume the verification flow at the correct step (FR-ON-RES-03), returning the user to the interrupted action on success. |
| FR-NAV-06 | Empty states (no documents, no notifications, no invitations) MUST be guided by Qee toward the appropriate first action and MUST never render as a blank screen (FR-GEN-09). |
| FR-NAV-07 | The navigation shell MUST maintain a screen registry that the support-coverage audit (AC-F-06) and the contextual-help mapping (FR-SUP-04) key off, so that coverage of new screens is verifiable rather than assumed. |

## 4.12 Module K — Signing and Signer Invitation

### K.1 — Signing a document (intent (b))

| ID | Requirement |
|---|---|
| FR-SGN-01 | The application MUST provide a destination for the FR-ON-03 intent (b) *"I want to sign a document"*. Before build, the Developer MUST obtain the Client's written confirmation of which of the following applies (Annex E, open item #24): **(i)** signing is a distinct non-notarial electronic-signature service; or **(ii)** signing is a variant of the Module D request wizard. The Developer MUST NOT assume either. |
| FR-SGN-02 | Under determination (i), the flow MUST follow the one-task-per-screen rule and MUST cover: document selection or upload (reusing Module C), designation of signers where applicable, signature placement and capture, review before submission, submission, and confirmation. |
| FR-SGN-03 | Under determination (ii), the Module D wizard MUST accept the signing variant, MUST suppress steps that do not apply, and MUST NOT present the user with notarial-act choices that are irrelevant to signing. |
| FR-SGN-04 | Signature capture MUST use the same large, clearable, retry-without-penalty control specified for the notarial session (FR-VID-06), and MUST confirm before final submission (SF-24). |
| FR-SGN-05 | Fees, where applicable to signing, MUST be presented under the same rules as FR-REQ-05 and FR-REQ-06 to FR-REQ-08. |
| FR-SGN-06 | The completed signed document MUST be delivered, viewable, downloadable and shareable under the Module F requirements (FR-DEL-01 to FR-DEL-05). |

### K.2 — Signer invitation (intent (c))

| ID | Requirement |
|---|---|
| FR-INV-01 | An invitation link opened on a device with the application installed MUST resolve, through deep/universal linking, directly to the invitation. |
| FR-INV-02 | An invitation link opened on a device **without** the application MUST lead to the correct store listing, and the invitation MUST survive installation — either through deferred deep linking or by remaining resolvable from the original emailed link after install. |
| FR-INV-03 | Where the invitee is not yet registered or not yet verified, onboarding MUST run with intent (c) pre-selected, the invitation context MUST be preserved throughout (FR-ON-RES-05), and the user MUST arrive at the invited document or session lobby on completion. |
| FR-INV-04 | Where the invitee is already signed in, the invitation MUST resolve in a single step to the pending item, which MUST also appear in the document list with a plain-language "You are invited to sign" status (FR-DOC-06). |
| FR-INV-05 | Invalid, expired, already-completed and revoked invitations MUST each produce a plain-language explanation with one-tap human help — never a dead end (SF-26). |
| FR-INV-06 | Where the invitation is addressed to an email address different from the signed-in account, the mismatch MUST be explained plainly and the approved resolution path offered. |

---

# 5. Non-Functional Requirements

## 5.1 Senior-Friendly Design and Accessibility (Mandatory and Testable)

> **These are contractual acceptance requirements.** Each is written to be verified during UAT (Section 9). Failure of any **MUST** requirement in this subsection is grounds for rejection of the affected milestone.

### 5.1.1 Typography and Text Sizing

| ID | Requirement | How It Is Verified |
|---|---|---|
| SF-01 | Base body text MUST render at no less than **16–18 pt** (iOS) / equivalent **sp** (Android) at the device default font setting. Body copy MUST default to the upper end of that range wherever the approved design permits. Supporting/caption text MUST NOT fall below 14 pt and MUST NOT be used for instructions, error messages or anything the user must act on. | Measured inspection of every screen against the Design Specification; automated snapshot test of text styles. |
| SF-02 | The app MUST provide a **user-adjustable text-size setting** (FR-SET-01) with at least four steps reaching **200%** of base size, applied app-wide and persisted across sessions. | Manual test on both platforms; screenshots at each step submitted as evidence. |
| SF-03 | The app MUST honour **OS-level font scaling** (iOS Dynamic Type, Android font scale) up to **200%** on every screen **without truncation, clipping, overlap, or any control becoming unreachable**. Layouts MUST reflow (scroll) rather than shrink text. | Every screen captured at 100%, 150% and 200% OS scale; zero layout defects permitted at any level. |
| SF-04 | Text MUST NOT be rendered as images, except in approved illustrations; all readable text MUST be live text available to the accessibility layer. | Screen-reader inspection. |
| SF-05 | Line length, line height and letter spacing MUST follow the Design Specification, with a minimum line height of 1.4× font size for body copy. | Design-conformance review. |

### 5.1.2 Contrast and Colour

| ID | Requirement | How It Is Verified |
|---|---|---|
| SF-06 | All text and meaningful UI elements MUST meet **WCAG 2.1 Level AA** contrast: **4.5:1** for normal text, **3:1** for large text (≥ 18 pt regular or ≥ 14 pt bold) and for non-text UI components and graphical objects. | Automated contrast audit of every screen; report submitted. |
| SF-07 | Colour MUST NEVER be the sole means of conveying information, indicating an action, prompting a response, or distinguishing a visual element. Every state (error, success, selected, disabled, required) MUST also be conveyed by **text, icon or shape**. | Screen-by-screen review; greyscale render of every screen submitted as evidence. |
| SF-08 | Disabled controls MUST remain legible (contrast ≥ 3:1) and MUST be accompanied by text explaining why they are unavailable and what to do. | Manual review. |
| SF-09 | The app MUST support the OS **high-contrast / increased-contrast** and **bold-text** settings without layout breakage. | Manual test on both platforms. |

### 5.1.3 Touch Targets and Layout

| ID | Requirement | How It Is Verified |
|---|---|---|
| SF-10 | All interactive elements MUST have a touch target of at least **44 × 44 pt (iOS)** / **48 × 48 dp (Android)**. Primary action buttons MUST be substantially larger, per Annex A and Annex A-2. | Automated and manual measurement on every screen. |
| SF-11 | Adjacent interactive elements MUST be separated by at least **8 dp/pt** of non-interactive space; destructive actions MUST be separated from their neighbours by at least **16 dp/pt** and MUST NOT be placed adjacent to a frequently used control. **This rule is implemented centrally in the shared component library (FR-GEN-11)** and verified by automated measurement, not by per-screen inspection alone. | Layout inspection + automated measurement audit. |
| SF-12 | **One task per screen.** No screen may present a dense form, a multi-column layout, or more than **one primary action**. Secondary actions MUST be visually subordinate but still meet SF-10. | Design-conformance review against Annex A / A-2. |
| SF-13 | Primary actions MUST be positioned consistently across the app and MUST remain reachable when the on-screen keyboard is open. | Manual test. |
| SF-14 | The app MUST NOT require precise gestures (multi-finger gestures, long-press-only actions, drag-only actions, swipe-only actions) to perform any essential function. Every gesture-based action MUST have a simple-tap equivalent. **This rule is enforced centrally in the shared component library (FR-GEN-11)**; any screen introducing a bespoke gesture MUST declare its tap equivalent in the Design Specification. | Functional review + component-library audit. |

### 5.1.4 Language, Tone and Guidance

| ID | Requirement | How It Is Verified |
|---|---|---|
| SF-15 | All user-facing copy MUST be written in plain, friendly language at approximately a **Grade 5–6 reading level**. Legal terms MUST be accompanied by an everyday-language explanation on first use. | Readability scoring of the full copy deck; report submitted with the Copy Deck deliverable. |
| SF-16 | The app MUST support **Taglish-capable** copy: the content architecture, string management and layout MUST accommodate English, Filipino and mixed-register strings without truncation or layout breakage. Final language configuration: [TO BE CONFIRMED]. | Pseudo-localisation test with longest-string sampling on every screen, run at 200% font scale. |
| SF-17 | The mascot **Qee** MUST guide **every** onboarding step with short, reassuring instructions in a consistent voice, per Annex A and the approved Copy Deck (e.g. *"You don't need to be tech-savvy. I'll walk you through each step."*). | Screen-by-screen review. |
| SF-18 | Instructions MUST be presented **one at a time**; no screen may present a numbered list of actions the user is expected to remember and perform later. | Design-conformance review. |
| SF-19 | Copy MUST NOT use technical jargon, unexplained acronyms, or blaming language ("invalid input", "you failed"). Error copy MUST use the pattern: *what happened → why → exactly what to do next*. | Copy review. |

### 5.1.5 Orientation, Progress and Forgiving Flows

| ID | Requirement | How It Is Verified |
|---|---|---|
| SF-20 | Every onboarding step MUST display a **visible progress indicator** showing the current step and the total (e.g. "Step 4 of 10"), presented both graphically and as text, and announced to screen readers. The same treatment MUST be applied to every multi-step flow elsewhere in the app (Modules D and K). | Screen-by-screen review. |
| SF-21 | Back navigation MUST be available on every step after the first, MUST be large and clearly labelled, and MUST NOT discard data already entered. | Functional test. |
| SF-22 | Recovery options MUST be provided wherever a user can get stuck, including at minimum **"Resend email"**, **"Change email"**, **"Retake photo"**, **"Try again"** and **"Get help"**. | Functional test of each named path. |
| SF-23 | **No step may impose a timeout shorter than five (5) minutes** of user inactivity. Where a longer security timeout applies, the user MUST be warned before it expires, given a one-tap **"I need more time"** extension, and MUST NOT lose entered data. **The warning, extension control and data preservation are implemented once in the application shell (FR-GEN-11)** and consumed by every timed step. | Timed functional test of every timed step, including the extension path. |
| SF-24 | Every irreversible action MUST require a confirmation that names the specific consequence in plain language, with the safe option presented first and the destructive option clearly labelled with the verb (e.g. "Delete document") rather than a generic "OK". | Functional review of every destructive path. |
| SF-25 | The app MUST auto-save in-progress input and MUST restore it after backgrounding, interruption (call, notification), or unexpected termination. | Interruption test on both platforms. |
| SF-26 | Session and network errors MUST always offer a forward path — retry, alternative route, or human help. **Dead-end screens are prohibited.** | Negative-path testing. |

### 5.1.6 Always-Available Human Help

| ID | Requirement | How It Is Verified |
|---|---|---|
| SF-27 | One-tap access to **chat support** and a **telephone hotline** MUST be available from **every screen**, matching the "Need help? We're here for you" treatment in Annex A. Coverage MUST be 100% of screens, including camera capture, liveness and video-session screens. | Screen inventory audit against the FR-NAV-07 registry — every screen enumerated with evidence of the support affordance. |
| SF-28 | Support entry points MUST meet SF-10 sizing, MUST be reachable by screen reader, and MUST NOT be hidden behind a menu, gesture or scroll on any screen. | Accessibility audit. |
| SF-29 | Where the user has failed the same step twice, the app MUST **proactively** surface human help without the user having to look for it. | Functional test of repeated-failure paths. |

### 5.1.7 Assistive Technology and Feedback

| ID | Requirement | How It Is Verified |
|---|---|---|
| SF-30 | The app MUST be fully operable with **VoiceOver (iOS)** and **TalkBack (Android)**: every control labelled meaningfully, correct focus order, announced state and error changes, correct grouping of related content, and no unlabelled or "button, button" elements. | Full screen-reader walkthrough of every flow, recorded and submitted. |
| SF-31 | The app MUST respect the OS **Reduce Motion** setting: parallax, autoplay, and non-essential transitions MUST be disabled or replaced with fades. No essential information may be conveyed only through motion. | Manual test. |
| SF-32 | The app MUST provide user-controllable **haptic** and **audio** feedback for key confirmations (capture taken, step completed, error), defaulted per the Design Specification and toggleable in Settings (FR-SET-03). Multi-modal instruction delivery in the liveness check (FR-ON-09) MUST honour these settings. | Functional test. |
| SF-33 | The app MUST support external keyboard and switch-control navigation on both platforms for all essential functions. | Manual test. |
| SF-34 | The app MUST NOT trap focus in any modal without an accessible, obvious means of dismissal. | Accessibility audit. |
| SF-35 | The Developer MUST deliver an **Accessibility Conformance Report (WCAG 2.1 Level AA)** covering every screen, listing any exception together with its documented alternative path (see FR-ON-09). | Deliverable D-12. |

### 5.1.8 Senior-User Testing (Mandatory)

| ID | Requirement |
|---|---|
| SF-36 | At least **one full usability testing round MUST include participants aged 60 and above**, with a minimum of **eight (8)** such participants, recruited to reflect the target user profile (varied smartphone familiarity, at least half self-identifying as not confident with technology, mix of Android and iOS). |
| SF-37 | Testing MUST be conducted on real devices, unassisted, with moderators prohibited from giving procedural help until a task is abandoned; assistance events MUST be logged as failures. |
| SF-38 | Acceptance thresholds are defined in Section 9.4 and form part of the acceptance criteria for the affected milestone. |
| SF-39 | The Developer MUST deliver a **Usability Test Report** with per-task completion rates, time-on-task, error and assistance events, verbatim participant difficulties, and a remediation plan with committed fix dates. |
| SF-40 | Findings rated as blocking (a senior participant could not complete a core task unaided) MUST be remediated and **re-tested with senior participants** before the affected milestone is accepted. |

## 5.2 Security, Privacy and Data Protection

| ID | Requirement |
|---|---|
| SEC-01 | All network communication MUST use TLS 1.2 or higher. Cleartext traffic MUST be disabled on both platforms. Certificate pinning SHOULD be implemented for the Client's own API domains, with a documented rotation procedure. |
| SEC-02 | Session tokens and any credential material MUST be stored only in **iOS Keychain** / **Android Keystore-backed encrypted storage**. Tokens MUST NOT be written to logs, analytics, crash reports, screenshots or backups. |
| SEC-03 | The app MUST NOT log personal data, identity documents, biometric data, document contents or tokens to device logs or third-party services. |
| SEC-04 | The app MUST prevent OS-level backup of sensitive local data (`allowBackup=false` and equivalent iOS exclusions). |
| SEC-05 | Cached documents and identity artefacts MUST be stored in app-private encrypted storage, MUST be purged on sign-out, and MUST be subject to a defined local-retention limit [TO BE CONFIRMED]. |
| SEC-06 | Screenshot/screen-recording protection MUST be applied to screens displaying identity documents, notarized documents and the notarial session, to the extent each platform supports it, and MUST be documented where it does not. |
| SEC-07 | Processing of personal and sensitive personal information MUST comply with **RA 10173 (Data Privacy Act of 2012)**, its IRR and NPC issuances, including the principles of transparency, legitimate purpose and proportionality. |
| SEC-08 | Consents (privacy, biometric processing, session recording) MUST be explicit, unbundled, affirmative and recorded server-side with timestamp and version of the notice consented to. Pre-ticked consent is prohibited. |
| SEC-09 | Analytics and crash reporting MUST NOT transmit personal data, document content or identity data. Any analytics SDK MUST be listed in the Privacy Notice and, where required, gated behind user consent. Data residency requirements: [TO BE CONFIRMED]. |
| SEC-10 | OS permissions (camera, microphone, notifications, storage, location if required) MUST be requested **only at the point of need**, each preceded by a plain-language explanation, and each accompanied by a functional recovery path if denied. |
| SEC-11 | The app MUST detect and handle rooted/jailbroken devices in accordance with the Client's policy [TO BE CONFIRMED — block, warn, or allow with logging]. |
| SEC-12 | The app MUST provide in-app data-subject rights: access to a copy of personal data, correction, objection/withdrawal of consent where lawful, and deletion request, each with a plain-language statement of consequence and a confirmed submission receipt. |
| SEC-13 | The Developer MUST deliver a **Mobile Security Assessment** against the OWASP MASVS (Level 1 minimum; Level 2 for the identity and session components), including a remediation log. An initial assessment MUST be performed at M2, when the application first handles identity data, and repeated at M5. Findings rated High or Critical MUST be closed before production release. |
| SEC-14 | The Developer MUST NOT use production personal data for testing. Test data MUST be synthetic or Client-approved. |
| SEC-15 | Any personal data processed by the Developer during the engagement is processed **solely on the Client's documented instructions** as a personal information processor under RA 10173; a Data Processing Agreement (or equivalent clause in the contract) SHALL govern this, including breach notification to the Client within twenty-four (24) hours of discovery. |
| SEC-16 | Third-party SDKs MUST be inventoried in a Software Bill of Materials with licence and data-handling notes, updated at each release, and MUST be free of known High/Critical vulnerabilities at release. |

## 5.3 Performance

| ID | Requirement | Target |
|---|---|---|
| PERF-01 | Cold start to first interactive screen on the **lowest-tier supported device** | ≤ 3.0 seconds |
| PERF-02 | Screen-to-screen navigation transition | ≤ 300 ms perceived |
| PERF-03 | API-backed screen render after response received | ≤ 500 ms |
| PERF-04 | Any operation exceeding 1 second | MUST show a progress state with reassuring copy (FR-GEN-09) |
| PERF-05 | Scrolling and animation | Sustained 60 fps on mid-tier devices; no jank exceeding 16 ms frame budget on primary flows |
| PERF-06 | Application binary size | ≤ [TO BE CONFIRMED — recommended 80 MB download size per platform] |
| PERF-07 | Memory footprint during a video session on a 3 GB-RAM device | Stable, with no crash or OS termination over a 30-minute session |
| PERF-08 | Battery consumption during a 30-minute video session | ≤ [TO BE CONFIRMED]; measured and reported |
| PERF-09 | Document upload of a 10 MB file over a 3 Mbps connection | Completes with accurate progress and no timeout failure |
| PERF-10 | Crash-free sessions in production | ≥ 99.5% over any rolling 7-day period |
| PERF-11 | ANR rate (Android) | ≤ 0.47% of daily sessions (Google Play "bad behaviour" threshold) |

A first performance pass covering PERF-01 and PERF-02 MUST be run at M2, so that architectural problems surface before M5.

## 5.4 Connectivity and Offline Handling

| ID | Requirement |
|---|---|
| NFR-OFF-01 | The app MUST detect loss of connectivity and display a persistent, plain-language, non-alarming indicator, never a technical error. |
| NFR-OFF-02 | In-progress uploads MUST resume or offer one-tap retry when connectivity returns; the user MUST NOT be required to restart a multi-page capture. |
| NFR-OFF-03 | Form input MUST be preserved locally during connectivity loss and submitted when connectivity returns (SF-25). |
| NFR-OFF-04 | Previously retrieved content MUST remain viewable offline. This obligation covers, at minimum: **the document list and its statuses** (FR-DOC-09), **notarized documents already downloaded to the device** (FR-DEL-05), **help and FAQ content already retrieved** (FR-SUP-07), and **the support contact details**. The support **phone number** in particular MUST be visible and dialable with no connectivity. |
| NFR-OFF-05 | The app MUST degrade gracefully on slow connections (2G/3G): the video session MUST offer an audio-only fallback where the provider supports it, and MUST warn the user before a session if the measured connection is inadequate. |
| NFR-OFF-06 | The app MUST NOT allow the user to begin a step that cannot complete offline without first stating plainly that a connection is required. |
| NFR-OFF-07 | All network calls MUST implement sensible timeouts with retry and exponential backoff, and MUST NOT retry non-idempotent operations (notably payment) without explicit user confirmation. |

## 5.5 Reliability, Maintainability and Observability

| ID | Requirement |
|---|---|
| NFR-REL-01 | Crash and error reporting MUST be integrated (privacy-compliant per SEC-09), with release-tagged builds and symbolicated stack traces. |
| NFR-REL-02 | The app MUST implement a remote-controlled maintenance/kill-switch state and a **forced-update** mechanism with an approved, plain-language screen. Human help MUST remain reachable in both states. |
| NFR-REL-03 | Code MUST follow the Client's existing linting, formatting and analysis configuration; the build MUST pass with zero errors and zero new warnings. |
| NFR-REL-04 | Automated test coverage MUST be no less than **70%** of business-logic units, with widget/UI tests for all onboarding screens and integration tests for the primary end-to-end journey. |
| NFR-REL-05 | Feature flags MUST be available for risk-bearing features to allow disablement without a store release; on configuration-fetch failure the app MUST fall back safely to last-known-good. |
| NFR-REL-06 | The app MUST emit the analytics events required for OBJ-03 funnel measurement, per an event dictionary agreed with the Client. Event emission MUST be built into the shared components so that screens inherit instrumentation, and MUST be in place **before** the onboarding screens are accepted at M2, so that the funnel carries data from first UAT. |

## 5.6 Localization, Compatibility and Store Compliance

| ID | Requirement |
|---|---|
| NFR-LOC-01 | All user-facing strings MUST be externalised for translation; no hard-coded display strings. The localisation architecture MUST be in place **before** the first product screen is built, so that no screen is ever authored with embedded strings. |
| NFR-LOC-02 | Dates, times, currency and number formats MUST use Philippine conventions (Asia/Manila; PHP; 12-hour time with AM/PM). |
| NFR-LOC-03 | The app MUST comply with **Apple App Store Review Guidelines** and **Google Play Developer Program Policies** current at each submission, including data-safety and privacy-nutrition-label declarations, which the Developer MUST prepare for Client approval. |
| NFR-LOC-04 | The app MUST support both light appearance and, if delivered, dark appearance without contrast regressions; if dark mode is not in scope, the app MUST render correctly and legibly when the OS is set to dark mode. Dark mode scope: [TO BE CONFIRMED]. |

---

# 6. Design Requirements

## 6.1 Design Source of Truth

| ID | Requirement |
|---|---|
| DES-01 | **Annex A (the approved onboarding UI mockup, 10 screens) and Annex A-2 (the approved in-app UI mockup, rebranded, 11 screens) are together the official and binding design reference for this engagement** — 21 approved screens in total. The Developer SHALL implement every approved screen faithfully in layout, hierarchy, spacing, colour, typography, imagery, iconography, copy and interaction. Where Annex A and Annex A-2 differ on a shared pattern, **Annex A-2 governs in-app screens** and Annex A governs onboarding screens; any residual conflict MUST be raised in writing. |
| DES-02 | Screens not covered by Annex A or Annex A-2 — including but not limited to sign-in, OTP entry, account recovery, document preview and delete, request review and payment outcomes, settings and privacy, maintenance and forced update, offline and error states, the signing flow and the invitation states — MUST be designed by the Developer as a **direct extension** of the approved design language, and MUST be submitted for Client approval **before development of the owning ticket begins**. The senior-friendly rules in Section 5.1 apply to them in full. |
| DES-03 | **Any deviation from the approved design requires prior written Client approval**, requested through the change-control process in Section 10.4. Implemented deviations without written approval MUST be reverted at the Developer's cost. |
| DES-04 | Where a platform convention (iOS/Android) conflicts with the approved design, the Developer MUST raise the conflict in writing with a recommendation; the Client decides. Platform-adaptive behaviour MUST NOT be introduced unilaterally. |
| DES-05 | The Developer SHALL produce and maintain a **Design Specification and Component Library** documenting every token, component, state and layout rule derived from Annex A and Annex A-2, and SHALL keep it synchronised with the implementation. |

## 6.2 Brand Identity

| ID | Requirement |
|---|---|
| DES-06 | The **Quanby Legal logo** — the gradient circular mark with the magnifier/scales motif — MUST be used exactly as supplied, together with the **"QUANBY LEGAL"** wordmark. The mark MUST NOT be recoloured, stretched, rotated, cropped, outlined, given effects, or placed on backgrounds that reduce its contrast below legibility. |
| DES-07 | Minimum clear space around the logo and minimum reproduction size MUST follow the Brand Guidelines supplied by the Client [TO BE CONFIRMED — Client to supply asset pack and guidelines]. |
| DES-08 | The mascot **"Qee"** — the owl in the branded hoodie — MUST be retained throughout the experience as approved, appearing as the user's guide on onboarding steps and at key moments elsewhere in the app, including empty states (FR-NAV-06). |
| DES-09 | Qee's **voice** MUST be consistent: warm, encouraging, first-person, brief, never condescending, never jokey about legal or security matters. The approved voice is codified in the Copy Deck (Deliverable D-05). |
| DES-10 | Qee MUST NOT be redrawn, re-posed or animated beyond the asset set approved by the Client. New Qee poses or expressions require Client approval under DES-03. |
| DES-11 | Mascot imagery MUST be decorative to the accessibility layer where it conveys no information, and MUST carry a meaningful alternative description where it does (for example, illustrated head-turn guidance on Screen 9). |

## 6.3 Colour Palette

The following palette is **mandatory** and is taken from the approved design.

| Token | Hex | Role |
|---|---|---|
| `brand/royal-purple` | **#4A0173** | Primary buttons and key actions |
| `brand/deep-purple` | **#2C0D46** | Dark surfaces |
| `brand/magenta` | **#B90173** | Accent and highlight |
| `brand/pink` | **#E0219E** | Accent and highlight |
| `surface/lavender-100` | **#F4F0F8** | Background |
| `surface/lavender-050` | **#F9F4FC** | Background (lighter) |
| `surface/card` | **#FFFFFF** | Cards |

| ID | Requirement |
|---|---|
| DES-12 | Colours MUST be implemented as **named design tokens**, never as literal values scattered through the code. Absence of raw colour literals in screen code MUST be enforceable by lint. |
| DES-13 | The palette MUST NOT be extended without Client approval. Where an additional semantic colour is unavoidable (e.g. success/warning/error states, disabled states), the Developer MUST propose it as an addition to the token set, harmonised with the approved palette, and obtain written approval under DES-03. |
| DES-14 | Every foreground/background combination in use MUST be verified against SF-06 (WCAG AA). Where a brand-accurate combination fails contrast — for example accent pink on a light lavender background — the Developer MUST NOT silently alter the brand colour; it MUST raise the conflict and propose a compliant treatment (weight, size, or an approved token pairing) for Client decision. Accessibility compliance is not waived by brand fidelity. |
| DES-15 | Gradients (including the gradient progress bars and the gradient logo mark) MUST reproduce the approved direction, stops and colours. |

## 6.4 Typography

| ID | Requirement |
|---|---|
| DES-16 | The typeface(s) MUST match the approved design [TO BE CONFIRMED — Client to confirm licensed font family; where none is specified, the Developer SHALL propose a highly legible, well-hinted sans-serif with a large x-height and clearly differentiated characters, for Client approval]. |
| DES-17 | The Developer SHALL implement a documented **type scale** with defined size, weight, line height and letter spacing per role (display, heading, body, label, caption), respecting SF-01 minimums. |
| DES-18 | Body copy MUST be left-aligned; justified text is prohibited. Sentence case MUST be used for headings and buttons; all-caps is permitted only for the wordmark and short labels of no more than two words. |
| DES-19 | Font weights below Regular (400) MUST NOT be used for any text the user must read. |
| DES-20 | Every type style MUST be defined so that it scales correctly under OS font scaling (SF-03); fixed-height text containers are prohibited. |

## 6.5 Layout, Components and Visual Style

| ID | Requirement |
|---|---|
| DES-21 | The visual style MUST be **friendly, rounded and card-based**, with the corner radii, soft shadows, card padding and elevation treatment shown in the approved design. |
| DES-22 | Layouts MUST be **single-column** throughout. Multi-column arrangements of interactive content are prohibited (SF-12). |
| DES-23 | Spacing MUST follow a documented base grid (recommended 8 pt/dp), with generous vertical rhythm between interactive elements per SF-11. |
| DES-24 | The **progress indicator** MUST use the approved gradient progress-bar treatment and MUST appear on every onboarding step and every multi-step in-app flow (SF-20). |
| DES-25 | **Checkmark guidance lists** (for example, the ID-photo tips on Screen 8) MUST be reproduced exactly as in Annex A in structure, iconography and tone. |
| DES-26 | Illustrated mascot guidance MUST appear on each onboarding step as approved. |
| DES-27 | Icons MUST be from a single, consistent family, MUST be sized for legibility at the app's largest text setting, and MUST always be paired with a text label when used as a control (SF-07). |
| DES-28 | Buttons: primary buttons use `brand/royal-purple` with white label; there MUST be at most one per screen; full-width or near-full-width per the approved design; corner radius per the Design Specification. Secondary and tertiary styles MUST be defined and used consistently. |
| DES-29 | Motion MUST be purposeful and brief (recommended 150–300 ms), MUST NOT delay the user, and MUST honour Reduce Motion (SF-31). |
| DES-30 | The Developer SHALL deliver all screens in both **light** appearance and any approved **dark** appearance, and MUST provide assets at all required densities (@1x/@2x/@3x, mdpi–xxxhdpi) plus vector assets where available. |

## 6.6 Copy and Content Design

| ID | Requirement |
|---|---|
| DES-31 | All copy MUST be delivered as a single, version-controlled **Copy Deck** covering every string, empty state, error, notification and support message, with readability scores per SF-15. |
| DES-32 | The Copy Deck MUST be approved by the Client before implementation; the Developer MUST NOT author user-facing legal or regulatory statements. |
| DES-33 | Onboarding copy MUST match Annex A verbatim where Annex A specifies text; in-app copy MUST match Annex A-2 verbatim where Annex A-2 specifies text. |

## 6.7 App Store Presence

| ID | Requirement |
|---|---|
| DES-34 | The Developer SHALL produce app icons, splash/launch screens, and App Store/Google Play screenshots and preview assets consistent with the approved brand, for Client approval. Store listing copy is supplied by the Client; the Developer formats and submits it. |

## 6.8 Design Conformance Review

| ID | Requirement |
|---|---|
| DES-35 | Before acceptance of the milestone that delivers them, the Developer SHALL submit a **Design Conformance Pack** covering **all 21 approved screens** (Annex A's 10 onboarding screens at M2; Annex A-2's 11 in-app screens at the milestone that delivers each). For each screen the pack MUST contain: a side-by-side of the approved design and the built screen on **both platforms**, at **100% and 200%** font scale, a **greyscale render** (SF-07 evidence) and a **contrast report** (SF-06 evidence). |
| DES-36 | Acceptance of a milestone requires the Client's written confirmation that every approved screen delivered in that milestone conforms to Annex A or Annex A-2 as applicable, subject only to deviations approved in writing under DES-03. Design non-conformance to an approved screen is a **Severity 2** defect by definition (Section 9.6). |

---

# 7. Deliverables and Milestones

## 7.1 Deliverables

| ID | Deliverable | Format |
|---|---|---|
| D-01 | Inception Report — detailed work plan, team roster with CVs, environment and access requirements, risk register, communication plan | Document |
| D-02 | Technical Architecture Document — app architecture, state management, navigation model, API integration approach, offline strategy, security design | Document |
| D-03 | Design Specification and Component Library — tokens, type scale, components and states derived from Annex A and Annex A-2 | Design file + document |
| D-04 | Extended screen designs for screens not covered by Annex A or Annex A-2, approved under DES-02 | Design file |
| D-05 | Copy Deck (all strings, all supported languages) with readability scores | Spreadsheet/document |
| D-06 | Source code in the Client's repository, with commit history and code documentation | Repository |
| D-07 | Milestone builds distributed via TestFlight and Google Play internal testing | Signed builds |
| D-08 | Automated test suite (unit, widget, integration) and test execution reports | Repository + reports |
| D-09 | **Test Plan and Test Cases**, including the end-to-end journey, the full negative-path suite, cross-device functional regression, and the accessibility test cases | Document |
| D-10 | Usability Test Report including the senior-user round (SF-39) | Document |
| D-11 | Design Conformance Pack covering all 21 approved screens (DES-35) | Document + screenshots |
| D-12 | Accessibility Conformance Report — WCAG 2.1 AA (SF-35) | Document |
| D-13 | Mobile Security Assessment report and remediation log (SEC-13), plus SBOM (SEC-16) | Document |
| D-14 | Performance test results against Section 5.3 targets, per device tier | Document |
| D-15 | CI/CD pipeline, build and release documentation, signing and store-submission runbook | Repository + document |
| D-16 | Store submission packages, privacy/data-safety declarations, and successful publication on both stores | Store listings |
| D-17 | User Guide for QLegal support staff, and in-app help/FAQ content implemented | Document + in-app |
| D-18 | Operations and Maintenance Handbook — configuration, feature flags, troubleshooting, escalation | Document |
| D-19 | Handover and knowledge-transfer sessions (minimum two, recorded) | Sessions + recordings |
| D-20 | Requirements Traceability Matrix, maintained throughout and final at closeout (Annex C) | Spreadsheet |
| D-21 | Source assets: all design files, exported assets and Qee asset set, with full IP transfer per Section 10.6 | Files |

## 7.2 Milestones

Durations are indicative and are to be finalised in the Inception Report. Payment linkage is in Section 11. The module composition below is authoritative and supersedes version 1.0, in which Module F was incorrectly placed in M3 ahead of the notarial session it depends on.

| Milestone | Modules and Contents | Key Deliverables | Indicative Duration |
|---|---|---|---|
| **M0 — Inception** | Kick-off, access provisioning, detailed plan, architecture, environment setup | D-01, D-02 | [TO BE CONFIRMED] |
| **M1 — Design Completion** | Design system from Annex A and Annex A-2; extended screens under DES-02; Copy Deck; approvals obtained | D-03, D-04, D-05 | [TO BE CONFIRMED] |
| **M2 — Onboarding Release** | **Module A** in full (Annex A, Screens 1–10), plus the Module B session and sign-in foundation, the senior-friendly foundations, localisation architecture, analytics instrumentation and the first security pass. Design conformance and accessibility gates cleared for the 10 onboarding screens. | D-06, D-07, D-11 (Annex A), D-09 (v1), partial D-08/D-12/D-13/D-14 | [TO BE CONFIRMED] |
| **M3 — Core Transaction Release** | **Modules C, D, J and K** — document upload and management, notarization request, notary selection, payment, app home and navigation shell, signing flow and signer invitation. Remaining Module B items (OTP, recovery). | D-06, D-07, D-08, D-09 (v2), D-11 (Annex A-2 screens delivered) | [TO BE CONFIRMED] |
| **M4 — Session, Delivery and Engagement Release** | **Modules E, F, G, H and I** — notary video session, notarized document delivery, notifications, help content, settings and privacy rights, plus operability (maintenance, forced update, feature flags). | D-06, D-07, D-08, D-11 (remaining screens) | [TO BE CONFIRMED] |
| **M5 — Quality, Accessibility and Senior-User Testing** | Full functional regression; WCAG audit; senior-user testing round; performance and security verification; remediation | D-09 (final), D-10, D-12, D-13, D-14 | [TO BE CONFIRMED] |
| **M6 — UAT and Production Release** | Client UAT, defect closure, store submission and publication | D-15, D-16, D-17 | [TO BE CONFIRMED] |
| **M7 — Handover and Warranty Commencement** | Documentation, knowledge transfer, traceability closeout, warranty start | D-18, D-19, D-20, D-21 | [TO BE CONFIRMED] |

## 7.3 Milestone Acceptance Rule

A milestone is accepted only upon the Client's **written** confirmation that: all listed deliverables are received; all in-scope **MUST** requirements pass their acceptance tests; no Severity 1 or Severity 2 defect remains open; and the design-conformance gate (DES-36) is cleared for every approved screen delivered in that milestone. M5 additionally requires the senior-user thresholds in Section 9.4.

---

# 8. Timeline

| Item | Detail |
|---|---|
| Total engagement duration | **[TO BE CONFIRMED]** |
| Target contract commencement | **[TO BE CONFIRMED]** |
| Target production release (both stores) | **[TO BE CONFIRMED]** |
| Warranty period commencement | Upon acceptance of M7 |

**Bidder requirement.** Bidders SHALL submit a proposed timeline with a Gantt chart showing all milestones in Section 7.2, all wave gates in Annex F, critical dependencies (particularly the backend enablement items in Section 3.5), review-and-approval windows, testing periods, and store-review buffers of not less than ten (10) working days per platform for the initial submission.

**Scheduling constraints.**
1. M2 MUST NOT be accepted before the design-conformance gate (DES-36) is cleared for the ten Annex A screens.
2. M6 MUST NOT commence before the senior-user testing thresholds (Section 9.4) are met.
3. The localisation architecture (NFR-LOC-01) and analytics instrumentation (NFR-REL-06) MUST be in place before the first product screen is built, and are therefore inside the M2 wave — not deferred to M3.
4. Client review windows are five (5) working days per submission unless otherwise agreed; slippage attributable to Client review shifts dependent dates day-for-day.
5. Delays caused by third-party providers or by backend enablement (Section 3.5) MUST be raised within two (2) working days of becoming known, with a proposed mitigation.

---

# 9. Acceptance Criteria and Testing

## 9.1 General Acceptance Principles

1. Every **MUST** requirement in this TOR is an acceptance test. The Developer maintains the Requirements Traceability Matrix (D-20) mapping requirement → design → implementation → test case → result.
2. Acceptance testing is conducted by the Client (or its nominee) on production-equivalent builds installed on real devices from the approved matrix (TS-03).
3. Automated test suites MUST pass in CI at the time of submission; a failing pipeline is grounds for rejecting the submission without further review.
4. Deliverables submitted without their supporting evidence packs (screenshots, reports, recordings) are deemed not submitted.

## 9.2 Functional Acceptance

| ID | Criterion |
|---|---|
| AC-F-01 | All 21 approved screens (Annex A and Annex A-2) function as specified in Section 4 and conform to the approved design per DES-35/DES-36. |
| AC-F-02 | A new user can complete the entire journey end-to-end on a production-equivalent build: install → onboarding → identity verification → document upload → request → payment → live notarial session → receipt of the notarized document. This journey MUST also exist as an automated integration test (NFR-REL-04). |
| AC-F-03 | All negative paths are handled without dead ends: denied permissions, failed ID capture, failed liveness, expired verification link, duplicate account, payment failure and cancellation, session disconnection, connectivity loss, expired session, invalid or expired invitation, maintenance mode and forced update (SF-26). |
| AC-F-04 | Onboarding resumes correctly at the right step after force-close, reinstall and sign-in on a second device (FR-ON-RES-01), and invitation context survives the same interruptions (FR-ON-RES-05). |
| AC-F-05 | Push notifications are delivered and deep-link correctly on both platforms in foreground, background and terminated states. |
| AC-F-06 | Support chat and hotline are reachable in one tap and functional from every screen (SF-27), evidenced by a screen inventory audit run against the FR-NAV-07 screen registry. |
| AC-F-07 | The app functions correctly across the full approved device matrix with no platform-specific functional defects, evidenced by a cross-device functional regression run. |
| AC-F-08 | Each of the four onboarding intents lands at its correct destination (FR-ON-03), including the browse-only home state and the deferred-verification resumption (FR-NAV-04, FR-NAV-05). |

**Functional test obligations.** The Developer SHALL deliver and maintain the Test Plan and Test Cases (D-09) covering AC-F-01 to AC-F-08, execute a full functional regression before each milestone submission, triage defects to the severities in Section 9.6, and provide a dedicated engineer for UAT support during business hours (Section 9.7).

## 9.3 Accessibility and Senior-Friendly Acceptance

| ID | Criterion |
|---|---|
| AC-A-01 | Zero layout defects on any screen at 100%, 150% and 200% OS font scale, and at every step of the in-app text-size setting (SF-02, SF-03). |
| AC-A-02 | 100% of screens pass WCAG 2.1 AA contrast (SF-06); the contrast report shows no failures, and any brand-versus-contrast conflict has a Client-approved resolution (DES-14). |
| AC-A-03 | Greyscale render of every screen demonstrates that no information depends on colour alone (SF-07). |
| AC-A-04 | 100% of interactive elements meet the minimum touch-target size and spacing requirements (SF-10, SF-11), evidenced by measurement audit. |
| AC-A-05 | Full VoiceOver and TalkBack walkthroughs of every flow complete successfully with no unlabelled controls, no focus-order defects and no focus traps (SF-30, SF-34). |
| AC-A-06 | Reduce Motion, bold text and high-contrast OS settings are honoured without regression (SF-09, SF-31). |
| AC-A-07 | The Copy Deck achieves the target readability level across all screens (SF-15), evidenced by the readability report. |
| AC-A-08 | Every onboarding step and every multi-step in-app flow displays the progress indicator and provides working back navigation without data loss (SF-20, SF-21). |
| AC-A-09 | No step enforces a timeout shorter than five minutes; all timed steps warn before expiry and offer a working one-tap extension without data loss (SF-23). |
| AC-A-10 | Every irreversible action requires a consequence-naming confirmation (SF-24). |
| AC-A-11 | The Accessibility Conformance Report (D-12) is submitted and accepted, with any exception carrying a documented, tested alternative path. |
| AC-A-12 | Every gesture-based action has a demonstrated simple-tap equivalent (SF-14). |
| AC-A-13 | Pseudo-localisation with longest-string sampling produces zero truncation or layout breakage on any screen at 200% font scale (SF-16). |

## 9.4 Senior-User Testing Acceptance (Gate for M5)

Testing MUST be conducted per SF-36 to SF-40. The following thresholds are **mandatory acceptance criteria**:

| ID | Criterion | Threshold |
|---|---|---|
| AC-S-01 | Unassisted completion of the full onboarding flow (Screens 1–10) by participants aged 60+ | **≥ 90%** of participants |
| AC-S-02 | Unassisted completion of the core transaction task (upload a document and submit a notarization request) by participants aged 60+ | **≥ 80%** of participants |
| AC-S-03 | Unassisted completion of joining a notarial video session by participants aged 60+ | **≥ 80%** of participants |
| AC-S-04 | Critical usability failures — any point at which a senior participant could not proceed without help | **Zero** unresolved at acceptance |
| AC-S-05 | Participants able to locate human help when asked to do so | **100%** of participants, within 10 seconds |
| AC-S-06 | Post-task ease-of-use rating by senior participants (5-point scale) | Mean **≥ 4.0** |
| AC-S-07 | Blocking findings remediated **and re-tested with senior participants** | **100%** (SF-40) |

**Protocol requirements.** Sessions are conducted in the participant's preferred language/register; moderators use a Client-approved script; each session is recorded with consent; participants are compensated per the Client's policy [TO BE CONFIRMED]; the moderator MUST NOT be the designer or developer of the screen being tested.

## 9.5 Non-Functional Acceptance

| ID | Criterion |
|---|---|
| AC-N-01 | All Section 5.3 performance targets met on the approved device matrix, evidenced by D-14, with the PERF-01/PERF-02 first pass evidenced at M2. |
| AC-N-02 | Offline and degraded-connectivity behaviours (Section 5.4) verified, including offline viewing of the document list, downloaded notarized documents and help content, and hotline reachability with no connectivity (NFR-OFF-04). |
| AC-N-03 | Security assessment (D-13) shows no open High or Critical findings; SBOM submitted with no known High/Critical vulnerable dependencies; the M2 assessment pass is evidenced separately from the M5 pass (SEC-13). |
| AC-N-04 | Data-privacy requirements verified: consent capture, no sensitive data in logs or analytics, secure storage, purge on sign-out, and functioning data-subject-rights flows (SEC-07, SEC-08, SEC-12). |
| AC-N-05 | Automated test coverage meets NFR-REL-04; CI pipeline green; no hard-coded display strings present (NFR-LOC-01) and no raw colour literals in screen code (DES-12), both enforced by lint. |
| AC-N-06 | Both applications are approved and published on the App Store and Google Play under the Client's accounts. |
| AC-N-07 | The OBJ-03 onboarding funnel is live and reporting from M2 onward, with no personal data in any emitted payload (NFR-REL-06, SEC-09). |

## 9.6 Defect Severity and Resolution

| Severity | Definition | Resolution Target (during development/UAT) |
|---|---|---|
| **S1 — Critical** | Crash, data loss, security or privacy breach, payment error, inability to complete a notarial transaction, or a defect that blocks a senior user from completing a core task | 24 hours |
| **S2 — Major** | Core function impaired with no reasonable workaround; accessibility failure of any SF **MUST** requirement; design non-conformance to Annex A or Annex A-2 | 3 working days |
| **S3 — Moderate** | Function impaired with a workaround; minor design or copy deviation | 10 working days |
| **S4 — Minor** | Cosmetic; no functional impact | Next release |

**Release gate.** No release to production while any S1 or S2 defect is open. S3 defects at release require written Client acceptance and a committed fix date.

## 9.7 UAT Process

The Client conducts UAT over a period of [TO BE CONFIRMED — recommended 10 working days] per major milestone, using the Test Cases in D-09 plus exploratory testing. Defects are logged in the agreed tracker with severity per Section 9.6. **The Developer SHALL provide a named engineer for UAT support during business hours for the full duration of each UAT window.** UAT concludes with a written sign-off or a written rejection stating the failing criteria.

---

# 10. Roles and Responsibilities

## 10.1 The Client — Quanby Solutions, Inc.

1. Appoint a **Project Owner** with decision-making authority and a **Technical Focal Person**.
2. Provide Annex A and Annex A-2 and the complete brand asset pack, including the Qee asset set.
3. Provide backend API access, documentation, environments (development, staging, production) and test accounts.
4. Provide and pay for third-party accounts, credentials and sandboxes (Section 3.5), and the Apple Developer and Google Play accounts.
5. Provide all legal and regulatory copy (Terms, Privacy Notice, consent texts) and all translations for approval.
6. Confirm the Annex E open items, including the signing-service determination (open item #24) required before Module K.1 can be built.
7. Review submitted deliverables within five (5) working days and issue written approval or consolidated, actionable feedback.
8. Recruit or fund recruitment of usability-test participants, including the senior cohort (SF-36), unless otherwise agreed.
9. Conduct UAT and issue milestone acceptance in writing.
10. Own the published applications and all production accounts.

## 10.2 The Developer

1. Deliver the full scope in Sections 3–6 to the standards in Section 9, sequenced per Annex F.
2. Assign a named team for the duration, at minimum: Project Manager, Technical Lead, two Mobile Engineers, UI/UX Designer, QA Engineer (with demonstrable accessibility-testing experience). Key personnel MUST NOT be replaced without Client approval and an equivalent-or-better replacement.
3. Implement the approved design faithfully and raise, in writing, every conflict between the design, platform conventions, accessibility requirements and legal requirements rather than resolving them unilaterally.
4. Maintain the Requirements Traceability Matrix and submit it at every milestone.
5. Conduct all testing in Section 9, including functional regression and the senior-user round, and remediate findings.
6. Provide weekly written progress reports and attend a weekly progress meeting; escalate blockers within two (2) working days.
7. Maintain the risk register and propose mitigations.
8. Comply with SEC-14 and SEC-15 in handling any Client or user data.
9. Deliver knowledge transfer sufficient for Client engineers to build, release and maintain the applications independently.
10. Provide warranty support per Section 12.

## 10.3 Governance

| Forum | Frequency | Participants | Purpose |
|---|---|---|---|
| Weekly progress meeting | Weekly | Client Technical Focal Person, Developer PM and Tech Lead | Progress, blockers, risks |
| Design review | Per design submission | Client Project Owner, Developer Designer | Approve designs against Annex A / A-2 |
| Milestone review | Per milestone | Client Project Owner, Developer PM | Acceptance decision |
| Steering committee | Monthly | Client management, Developer management | Escalation, scope and schedule decisions |

## 10.4 Change Control

Any change to scope, design (DES-03), timeline or cost MUST be raised as a written Change Request stating the change, its rationale, its impact on scope/schedule/cost/risk, and the accessibility and legal implications. The Developer SHALL maintain the Change Request log and present it at each milestone review. No change is effective until approved in writing by the Client's authorized signatory. Work performed on unapproved changes is at the Developer's risk and cost.

## 10.5 Risk Management

The Developer SHALL maintain a risk register from M0, reviewed weekly. At minimum it MUST track: the four backend enablement dependencies (bearer tokens, mobile MFA, push infrastructure, native KYC SDK invocation — Section 3.5); third-party SDK behaviour and accessibility limitations (notably the KYC/liveness SDK, FR-ON-09); the pending signing-service determination (open item #24); app-store review outcomes; device fragmentation on low-tier Android; and senior-user testing outcomes requiring redesign.

## 10.6 Intellectual Property, Confidentiality and Data

1. All deliverables — source code, designs, assets, documentation and test artefacts — are **works made for hire** and become the exclusive property of the Client upon full payment. The Developer assigns all rights, title and interest therein.
2. Pre-existing Developer IP incorporated into the deliverables MUST be declared before use and licensed to the Client perpetually, irrevocably, royalty-free and worldwide for all purposes connected with the product.
3. Open-source components MUST be declared in the SBOM with licences; components under copyleft licences that would compel disclosure of the Client's proprietary code are prohibited without prior written approval.
4. The Developer and its personnel are bound by confidentiality covering all Client materials, user data and platform information, surviving termination.
5. The Developer MUST NOT publicise the engagement, publish screenshots, or use the Client's marks in marketing without prior written consent.
6. The Developer MUST NOT retain any Client or user data after handover, and MUST certify secure deletion at closeout.

---

# 11. Budget and Payment Terms

| Item | Detail |
|---|---|
| Approved budget / ceiling | **[TO BE CONFIRMED]** |
| Currency | Philippine Peso (PHP) |
| Basis of engagement | **[TO BE CONFIRMED — fixed price for the defined scope is preferred]** |
| Taxes | All applicable Philippine taxes are deemed included in the contract price unless otherwise stated; withholding as required by law |
| Third-party costs | Borne by the Client (Section 3.6), unless a bidder states otherwise with justification |

## 11.1 Indicative Payment Schedule

Payments are milestone-based and released only against **written milestone acceptance** under Section 7.3.

| Tranche | Trigger | Share |
|---|---|---|
| 1 | Contract signing and acceptance of M0 | [TO BE CONFIRMED] |
| 2 | Acceptance of M1 (Design Completion) | [TO BE CONFIRMED] |
| 3 | Acceptance of M2 (Onboarding Release) | [TO BE CONFIRMED] |
| 4 | Acceptance of M3 (Core Transaction Release) | [TO BE CONFIRMED] |
| 5 | Acceptance of M4 (Session, Delivery and Engagement Release) | [TO BE CONFIRMED] |
| 6 | Acceptance of M5 (Quality, Accessibility and Senior-User Testing) | [TO BE CONFIRMED] |
| 7 | Acceptance of M6 (Production Release) | [TO BE CONFIRMED] |
| 8 | Retention released at the end of the warranty period (Section 12) | [TO BE CONFIRMED — recommended 10% retention] |

## 11.2 Bid Submission Requirements

Bidders SHALL submit: (a) a technical proposal addressing every section of this TOR, with a compliance matrix marking each requirement as Comply / Partially Comply / Not Comply with remarks; (b) a financial proposal broken down by milestone and by role/effort; (c) the proposed team with CVs, including evidence of accessibility and senior-user design experience; (d) at least two comparable references, preferably involving regulated services or accessibility-focused products; (e) the proposed timeline per Section 8, reconciled against the Annex F build sequence; and (f) a statement of any assumptions, exclusions and dependencies.

## 11.3 Evaluation Criteria (Indicative)

| Criterion | Weight |
|---|---|
| Technical approach and understanding of the senior-friendly mandate | [TO BE CONFIRMED] |
| Demonstrated accessibility and inclusive-design capability | [TO BE CONFIRMED] |
| Team qualifications and availability | [TO BE CONFIRMED] |
| Relevant experience (mobile, regulated/fintech/legaltech, video and KYC integrations) | [TO BE CONFIRMED] |
| Timeline realism | [TO BE CONFIRMED] |
| Financial proposal | [TO BE CONFIRMED] |

## 11.4 Liquidated Damages

Delay attributable to the Developer beyond an approved milestone date SHALL incur liquidated damages of [TO BE CONFIRMED — e.g. one-tenth of one percent of the contract price per day of delay], capped at [TO BE CONFIRMED], without prejudice to the Client's other remedies.

---

# 12. Warranty and Support

## 12.1 Warranty Period

The Developer SHALL provide a warranty of **[TO BE CONFIRMED — minimum twelve (12) months recommended]** from the date of acceptance of M7, covering the correction, at no additional cost, of any defect arising from the Developer's work, including failures to meet the requirements of this TOR discovered after acceptance.

## 12.2 Warranty Coverage

Included: defect correction; crashes and regressions; accessibility regressions against Section 5.1; security fixes for vulnerabilities in Developer-authored code; compatibility fixes required by **new iOS and Android major releases** occurring during the warranty period; fixes required by app-store policy changes to keep the apps published; and dependency updates required to remediate High/Critical vulnerabilities.

Excluded: new features; changes to the approved design requested after acceptance; failures caused by Client-side backend changes made without notice; and third-party provider outages (though the Developer SHALL assist in diagnosis).

## 12.3 Support Service Levels (Warranty Period)

| Severity | Response Time | Resolution Target |
|---|---|---|
| S1 — Critical | 2 hours (24×7) | 24 hours |
| S2 — Major | 4 business hours | 3 business days |
| S3 — Moderate | 1 business day | 10 business days |
| S4 — Minor | 3 business days | Next scheduled release |

Support hours, escalation contacts and the ticketing channel: [TO BE CONFIRMED]. Philippine Standard Time (UTC+8) applies.

## 12.4 Post-Warranty Support

Bidders SHOULD quote an optional annual support and maintenance package covering the service levels above plus a stated allowance of enhancement effort. Indicative annual fee: [TO BE CONFIRMED]. The Client is under no obligation to engage it.

## 12.5 Source Code and Continuity

All source, assets, pipeline configuration and signing procedures reside with the Client from M7 (Section 10.6). The Developer SHALL, at no additional cost, provide up to [TO BE CONFIRMED — recommended 16 hours] of transition assistance to the Client or a successor developer within six (6) months of warranty expiry.

---

# ANNEXES

## Annex A — Approved Onboarding UI Mockup (Design Source of Truth)

*[ATTACH: the approved QLegal mobile onboarding UI mockup, 10 screens, as approved by the Client. Full sheet: `quanby-legal-onboarding-rebrand.png`. This annex forms an integral and binding part of this TOR — see Section 6.1.]*

| # | Screen | Asset | Governing Requirement |
|---|---|---|---|
| 1 | Welcome (with mascot Qee) | `01-welcome.png` | FR-ON-01 |
| 2 | How it works | `02-how-it-works.png` | FR-ON-02 |
| 3 | Choose an option (notarize / sign / invited to sign / exploring) | `03-choose-option.png` | FR-ON-03 |
| 4 | Enter name | `04-your-name.png` | FR-ON-04 |
| 5 | Enter email | `05-your-email.png` | FR-ON-05 |
| 6 | Email verification via link | `06-verify-email.png` | FR-ON-06 |
| 7 | Identity verification introduction | `07-identity-intro.png` | FR-ON-07 |
| 8 | ID photo capture (e.g. Philippine driver's licence) | `08-id-verification.png` | FR-ON-08 |
| 9 | Liveness check with head-turn instructions | `09-liveness-check.png` | FR-ON-09 |
| 10 | Success screen into the main app | `10-completed.png` | FR-ON-10 |
| — | Persistent support access (chat and phone) | `11-help-support.png` | SF-27, FR-SUP-01 |
| — | Data-security notice | `12-security-notice.png` | FR-ON-07, SEC-08 |

## Annex A-2 — Approved In-App UI Mockup, Rebranded (Design Source of Truth)

*[ATTACH: the approved QLegal in-app UI mockup, 11 screens, rebranded to Quanby Legal, as approved by the Client. Full sheet: `quanby-legal-inapp-rebrand.png`. This annex forms an integral and binding part of this TOR — see Section 6.1. It is binding on the same terms as Annex A, and is covered by the same design-conformance gate (DES-35, DES-36).]*

| # | Screen | Asset | Governing Requirement |
|---|---|---|---|
| 1 | App home | `inapp_01-home.png` | FR-NAV-01, FR-NAV-02 |
| 2 | Document upload | `inapp_03-upload.png` | FR-DOC-01, FR-DOC-02 |
| 3–4 | Document list and status | `inapp_doc2_pair.png` | FR-DOC-05, FR-DOC-06 |
| 5–6 | Notarization request wizard | `inapp_req1_pair.png` | FR-REQ-01 to FR-REQ-05 |
| 7 | Notary ready / pre-join | `inapp_06-notary-ready.png` | FR-VID-01 to FR-VID-03 |
| 8–9 | Live notarial session | `inapp_vid2_pair.png` | FR-VID-04 to FR-VID-10 |
| 10 | Completed / notarized document delivery | `inapp_09-completed.png` | FR-DEL-01 to FR-DEL-04 |
| 11 | Notifications | `inapp_11-notifications.png` | FR-NOT-03, FR-NOT-04 |

**Navigation pattern.** The persistent navigation bar as shown in Annex A-2 is binding under DES-01. Any placeholder or proposed design that shows a different navigation pattern MUST be reconciled to Annex A-2 during the DES-02 approval process; Annex A-2 governs.

## Annex B — Glossary

| Term | Meaning |
|---|---|
| **ENF** | Electronic Notarization Facility accredited by the Supreme Court of the Philippines |
| **ENP** | Electronic Notary Public — a lawyer commissioned to perform notarial acts electronically |
| **Acknowledgment** | A notarial act in which a person declares to the notary that they executed the document freely |
| **Jurat** | A notarial act in which a person signs and swears to the truth of a document before the notary |
| **KYC** | Know Your Customer — identity verification |
| **Liveness check** | Verification that a live person, not a photograph or recording, is present |
| **REN / IEN** | Remote / In-person electronic notarization |
| **Qee** | The QLegal owl mascot that guides users through the app |
| **WCAG 2.1 AA** | Web Content Accessibility Guidelines, Level AA conformance |
| **DPA** | Data Privacy Act of 2012 (RA 10173) |
| **NPC** | National Privacy Commission |
| **MASVS** | OWASP Mobile Application Security Verification Standard |
| **UAT** | User Acceptance Testing |
| **Wave gate** | A checkpoint in Annex F that must be cleared before the next wave of tickets may be accepted |

## Annex C — Requirements Traceability Matrix (Template)

| Req ID | Requirement Summary | Design Ref (Annex A / A-2 / D-04) | Owning Ticket (Annex F) | Implementation Ref (module/file) | Test Case ID (D-09) | Test Result | Evidence | Status |
|---|---|---|---|---|---|---|---|---|
| FR-ON-01 | | | ONB-1 | | | | | |
| … | | | | | | | | |

The Developer maintains one row per **MUST** requirement in this TOR and submits the matrix with every milestone. No row may be left without an owning ticket.

## Annex D — Compliance Checklist

| Area | Requirement | Evidence | Confirmed |
|---|---|---|---|
| Supreme Court rules on electronic notarization | Workflows align with the applicable rules and the Client's ENF accreditation | Client legal review | ☐ |
| RA 10173 (Data Privacy Act) and IRR | Lawful basis, consent capture, proportionality, security measures | D-13, privacy review | ☐ |
| NPC issuances | Privacy Notice content and data-subject rights implemented | SEC-12 test evidence | ☐ |
| RA 8792 (E-Commerce Act) / Rules on Electronic Evidence | Electronic signature and record handling as specified by the platform | Client legal review | ☐ |
| WCAG 2.1 Level AA | All 21 approved screens plus all extended screens conform | D-12 | ☐ |
| Apple App Store Review Guidelines | Submission accepted; privacy labels accurate | D-16 | ☐ |
| Google Play Developer Program Policies | Submission accepted; data-safety form accurate | D-16 | ☐ |
| OWASP MASVS | L1 minimum; L2 for identity and session components; M2 and M5 passes | D-13 | ☐ |

## Annex E — Open Items for Client Confirmation

| # | Item | Section | Needed By |
|---|---|---|---|
| 1 | Reference number, issue date and proposal deadline | Cover | Issuance |
| 2 | Approving authority and technical focal person | Document Control | Issuance |
| 3 | Target onboarding completion rate (OBJ-03) | 2.2 | M2 |
| 4 | Approved device test matrix | TS-03 | M0 |
| 5 | Live chat vendor; analytics and crash-reporting vendors | INT-09, INT-10 | M2 |
| 6 | Accepted government ID list | FR-ON-07 | M2 |
| 7 | Email verification link validity period | FR-ON-06 | M2 |
| 8 | Supported file types and maximum upload size | FR-DOC-03 | M3 |
| 9 | Support hotline number and operating hours | FR-SUP-02 | M2 |
| 10 | Language configuration (English / Filipino / Taglish) | SF-16, FR-SET-02 | M2 |
| 11 | Dark mode scope | NFR-LOC-04 | M1 |
| 12 | Licensed typeface family | DES-16 | M1 |
| 13 | Brand asset pack and brand guidelines, including Qee asset set | DES-07, DES-10 | M1 |
| 14 | Local document retention limit; data residency | SEC-05, SEC-09 | M2 |
| 15 | Rooted/jailbroken device policy | SEC-11 | M2 |
| 16 | Binary size and battery consumption targets | PERF-06, PERF-08 | M5 |
| 17 | Abandonment reminder communications policy | FR-ON-RES-04 | M3 |
| 18 | Usability-test participant compensation policy | 9.4 | M5 |
| 19 | Full timeline and milestone dates | 7.2, 8 | Issuance |
| 20 | Budget ceiling, payment split, retention, liquidated damages | 11 | Issuance |
| 21 | Evaluation criteria weights | 11.3 | Issuance |
| 22 | Warranty duration, support hours and channels | 12.1, 12.3 | Issuance |
| 23 | Post-warranty support and transition-assistance allowances | 12.4, 12.5 | M7 |
| 24 | **Signing-service determination** — whether *"I want to sign a document"* (FR-ON-03 intent (b)) is a distinct non-notarial electronic-signature service or a variant of the Module D request wizard | FR-SGN-01 | **M1** — blocks design of Module K.1 |
| 25 | Whether pending-invitation items appear as a distinct navigation destination or only within the document list | FR-INV-04, FR-NAV-02 | M1 |

---

## Annex F — Work Breakdown and Build Sequence

This annex decomposes the TOR into **50 tickets across 22 epics**, with a mandated build sequence. It is the authoritative source for the Developer's ticket backlog: every ticket in the backlog MUST cite the TOR requirement IDs listed here, and every **MUST** requirement in this TOR MUST appear against an owning ticket in Annex C.

Where Annex F and the body of this TOR appear to differ on *what* is required, the body governs. Annex F governs *sequence and ownership*.

### F.1 Epic map

| Epic key | Label | TOR source | Note |
|---|---|---|---|
| `GOV` | Inception & Governance | D-01, D-02; TS-01..05; Sec. 10 | M0 in ticket form. Everything depends on it. |
| `FND` | Senior-Friendly Foundations | Sec. 5.1; DES-05, DES-12..30; FR-GEN-11 | Tokens, text sizing, assistive baseline, app shell, support affordance, security notice. |
| `DSG` | Extended Designs & Copy Deck | DES-02, DES-31..33; D-04, D-05 | Continuous workstream running ahead of build. |
| `LOC` | Localisation & Formats | NFR-LOC-01/02; SF-16; FR-SET-02 | **Blocking wave** — must precede the first product screen. |
| `REL` | Build, Release & Stores | TS-06..08; NFR-REL-03/04; DES-34; D-15, D-16 | Pipeline day one; publication at M6. |
| `OBS` | Analytics & Crash Reporting | NFR-REL-01/06; SEC-09; OBJ-03; INT-10 | Instrumentation in the blocking wave; vendor and dashboard in core. |
| `ONB` | Onboarding (Annex A, Screens 1–10) | Module A; FR-ON-01..10, FR-ON-RES | One ticket per approved screen. Gates M2. |
| `AUTH` | Account, Auth & Session | Module B; FR-AU-01..08 | AUTH-1 precedes ONB-6 (session issuance on verify). |
| `NAV` | App Home & Navigation | Module J; FR-NAV-01..07 | Post-onboarding destination and shell; Annex A-2 screen 1. |
| `DOC` | Document Upload & Management | Module C; FR-DOC-01..09 | Capture, upload resilience, scan status, list/preview, offline list. |
| `REQ` | Request, Notary & Payment | Module D; FR-REQ-01..09 | One-task-per-screen wizard; explicit payment outcomes. |
| `SGN` | Signing Flow | Module K.1; FR-SGN-01..06 | Destination for onboarding intent (b). Blocked on open item #24. |
| `INV` | Signer Invitation Flow | Module K.2; FR-INV-01..06 | Destination for onboarding intent (c). |
| `VID` | Notary Video Session | Module E; FR-VID-01..10 | Lobby first; large controls; reconnection. |
| `DEL` | Notarized Document Delivery | Module F; FR-DEL-01..05 | Notify, view, download, share, verify, offline view. |
| `NOT` | Notifications | Module G; FR-NOT-01..06 | Push + in-app centre; contextual permission ask. |
| `SET` | Settings, Profile & Privacy | Module I; FR-SET-01..06, SEC-12 | Text size, language, consents, data-subject rights. |
| `SUP` | Help Content | Module H; FR-SUP-04/05/07 | Contextual help, FAQ, refresher, offline help. |
| `OPS` | Operability | FR-GEN-10; NFR-REL-02/05 | Maintenance kill-switch, forced update, feature flags. |
| `HRD` | Client Security Hardening | Sec. 5.2; D-13 | Controls at M2; MASVS evidence and SBOM automation at M5. |
| `QA` | Quality Gates | Sec. 9; SF-35..40; DES-35/36; PERF; D-09..D-14 | Design conformance, accessibility, functional, performance, senior-user. |
| `CLO` | Handover & Closeout | D-17..D-21; OBJ-07; Sec. 10.6 | Docs, knowledge transfer, final RTM, IP transfer; warranty starts here. |

### F.2 Ticket register

| Ticket | Title | TOR requirements owned |
|---|---|---|
| GOV-1 | Inception: work plan, technical architecture and governance | D-01, D-02; TS-01..05; Sec. 10.4, 10.5; Annex C initialisation |
| DSG-1 | Extended screen designs (DES-02) and the Copy Deck | DES-02, DES-31..33; D-04, D-05; SF-15, SF-16 |
| REL-1 | CI/CD, signing, environments and test distribution | TS-06..08; NFR-REL-03, NFR-REL-04; D-15 |
| REL-2 | Store readiness and publication | DES-34; NFR-LOC-03/04; D-16; AC-N-06 |
| FND-1 | Design tokens, type scale and component library | DES-05, DES-12..30; SF-01, SF-05, SF-10, SF-11, SF-14, SF-24; FR-GEN-11 |
| FND-2 | In-app text-size setting and 200% font-scale support | SF-02, SF-03; FR-SET-01; AC-A-01 |
| FND-3 | Assistive-technology baseline | SF-09, SF-30..34; FR-GEN-08; AC-A-05, AC-A-06, AC-A-12 |
| FND-4 | Persistent one-tap human help on every screen | SF-27..29; FR-SUP-01..03, FR-SUP-06; FR-GEN-03; AC-F-06 |
| FND-5 | Data-security notice component | Annex A persistent elements; FR-ON-07; SEC-07, SEC-08 |
| FND-6 | App shell: errors, loading, connectivity, offline, timeout extension | FR-GEN-05, FR-GEN-09, FR-GEN-11; **SF-23**; SF-26; NFR-OFF-01, 03, 06, 07 |
| LOC-1 | Localisation architecture: Taglish-ready strings and PH formats | NFR-LOC-01, NFR-LOC-02; SF-16; FR-SET-02; AC-A-13, AC-N-05 |
| OBS-1 | Analytics and crash-reporting instrumentation (foundation) | NFR-REL-01, NFR-REL-06; SEC-09; AC-N-07 |
| OBS-2 | Vendor integration, OBJ-03 funnel and production thresholds | OBJ-03; PERF-10, PERF-11 monitoring; INT-10 |
| AUTH-1 | Sign-in, session lifecycle and secure storage | FR-AU-01, 04, 05, 06, 08; SEC-01..05; INT-02 |
| AUTH-2 | OTP multi-factor flow | FR-AU-02, FR-AU-03; SF-19, SF-23 |
| AUTH-3 | Account recovery | FR-AU-07; SF-15, SF-22, SF-26 |
| ONB-1 | Screen 1: Welcome | FR-ON-01; SF-17, SF-27; SEC-10; DES-06..09 |
| ONB-2 | Screen 2: How it works | FR-ON-02; SF-15, SF-18, SF-20 |
| ONB-3 | Screen 3: Choose an option (intent routing) | FR-ON-03; SF-10, SF-12; AC-F-08 |
| ONB-4 | Screen 4: Enter name | FR-ON-04; SF-13, SF-19 |
| ONB-5 | Screen 5: Enter email | FR-ON-05; SF-19 |
| ONB-6 | Screen 6: Email verification | FR-ON-06; SF-22, SF-23, SF-26 |
| ONB-7 | Screen 7: Identity intro and consent | FR-ON-07; SEC-08, SEC-10 |
| ONB-8 | Screen 8: Government ID capture | FR-ON-08; SF-10, SF-22, SF-29; INT-03 |
| ONB-9 | Screen 9: Liveness check | FR-ON-09; SF-18, SF-23, SF-31, **SF-32**; SF-35 exception path; INT-03 |
| ONB-10 | Screen 10: Success | FR-ON-10; SF-15; AC-F-08 |
| ONB-11 | Onboarding resume, persistence and exit | FR-ON-RES-01..05; FR-GEN-07; SF-25; AC-F-04 |
| NAV-1 | App home and navigation shell | FR-NAV-01..07; FR-GEN-01..03; SF-07, SF-10, SF-12; Annex A-2 |
| DOC-1 | Add a document: camera, files, cloud, resilient upload | FR-DOC-01..04; SF-14; NFR-OFF-02 |
| DOC-2 | Document list, plain-language status, offline list | FR-DOC-05, FR-DOC-06, **FR-DOC-09**; SF-07; NFR-OFF-04 |
| DOC-3 | Document preview, rename and confirmed delete | FR-DOC-07, FR-DOC-08; SF-24 |
| REQ-1 | Notarization request wizard (incl. notary selection) | FR-REQ-01..05; SF-12, SF-20; NFR-LOC-02 |
| REQ-2 | In-app payment with explicit outcomes | FR-REQ-06..09; NFR-OFF-07; INT-06 |
| SGN-1 | Signing flow — onboarding intent (b) | **FR-SGN-01..06**; open item #24 |
| INV-1 | Signer invitation resolution and invited-signer journey | **FR-INV-01..06**; FR-ON-RES-05; SF-26; INT-07 |
| VID-1 | Pre-join lobby: device, connection, readiness | FR-VID-01..03; NFR-OFF-05; SEC-10; INT-04 |
| VID-2 | Live session: controls, signature, reconnection | FR-VID-04..10; SEC-06, SEC-08; INT-04, INT-05 |
| DEL-1 | Notarized document delivery, download, share, verify | FR-DEL-01..05; SEC-05; NFR-OFF-04 |
| NOT-1 | Push and in-app notifications | FR-NOT-01..06; SEC-10; INT-08; AC-F-05 |
| SET-1 | Settings, profile, consents and data-subject rights | FR-SET-01..06; SEC-12; SF-02, **SF-16**, SF-32 |
| SUP-1 | Contextual help, FAQ and How-it-works refresher | FR-SUP-04, FR-SUP-05, **FR-SUP-07**; SF-15; NFR-OFF-04; DES-32 |
| OPS-1 | Maintenance mode, forced update and feature flags | FR-GEN-10; NFR-REL-02, NFR-REL-05; INT-05 |
| HRD-1 | Client security hardening controls + M2 MASVS pass | SEC-01..06, SEC-11, SEC-14; SEC-13 (first pass) |
| HRD-2 | Final MASVS assessment, SBOM automation and remediation closure | SEC-13 (second pass), SEC-16; D-13; AC-N-03 |
| QA-1 | Design Conformance Pack — Annex A and Annex A-2 | DES-35, DES-36; AC-F-01; D-11 |
| QA-2 | Accessibility Conformance audit and report | SF-35; AC-A-01..13; D-12 |
| QA-3 | Senior-user testing round | SF-36..40; AC-S-01..07; D-10 |
| QA-4 | Performance verification | PERF-01..11; TS-03; AC-N-01; D-14 |
| QA-5 | Functional test plan, end-to-end journey, negative paths, regression and UAT support | **D-09**; AC-F-02, AC-F-03, AC-F-07, AC-F-08; Sec. 9.6, Sec. 9.7 |
| CLO-1 | Handover, documentation, knowledge transfer and closeout | D-17..D-21; OBJ-07; Sec. 10.6 |

### F.3 Build sequence

Tickets MUST be built in the order below. Waves are separated by **gates**; a gate must be cleared before the corresponding milestone may be accepted.

**Wave 1 — BLOCKING (delivers M2)**

| # | Ticket | Why here |
|---|---|---|
| 1 | GOV-1 | Plan, architecture and risk register precede all build work |
| 2 | DSG-1 | Opens as a continuous workstream, running one to two sprints ahead of build throughout the engagement (DES-02) |
| 3 | REL-1 | A failing pipeline is grounds for rejecting a submission (Sec. 9.1); it must exist before the first merge |
| 4 | FND-1 | Token and component vocabulary that every later ticket consumes |
| 5 | **LOC-1** | **Must precede the first product screen (NFR-LOC-01)** — building onboarding first would embed strings and force a retrofit that re-opens the QA-1 conformance pack |
| 6 | FND-2 | The 200% font-scale harness becomes the pre-merge acceptance tool for every screen ticket |
| 7 | FND-3 | Assistive defaults and lint rules, before any screen can ship unlabelled controls |
| 8 | FND-6 | Shared error, loading, connectivity, offline and timeout-extension layer |
| 9 | FND-4 | Route-level support affordance, so new screens inherit coverage by default |
| 10 | FND-5 | Data-security notice component, consumed by ONB-7 |
| 11 | **OBS-1** | **Instrumentation must be inside the shared components before onboarding is built (NFR-REL-06)**, so the OBJ-03 funnel carries data from first UAT |
| 12 | **AUTH-1** | **Moved ahead of ONB-6** — email verification issues a session, so the session layer cannot follow it |
| 13–22 | ONB-1 → ONB-10 | The ten approved screens, in flow order |
| 23 | ONB-11 | Resume and persistence contract that every ONB screen relies on |
| 24 | **HRD-1** | **Controls and the first MASVS pass land at M2**, when the app first handles identity data (SEC-13) |

**Gate M2** — clear before M2 acceptance: **QA-1** (Annex A conformance pack, DES-36) · **QA-2** (accessibility pass 1) · **QA-4** (performance pass 1: PERF-01, PERF-02) · **QA-5** (D-09 v1 and the onboarding negative-path suite) · zero open S1/S2.

**Wave 2 — CORE (delivers M3: Modules C, D, J, K)**

| # | Ticket | Why here |
|---|---|---|
| 25 | AUTH-2 | OTP, once the session layer is proven |
| 26 | AUTH-3 | Recovery, reusing ONB-6 link infrastructure |
| 27 | OBS-2 | Vendor integration and the funnel dashboard over the Wave 1 instrumentation |
| 28 | NAV-1 | The shell every Module C–K screen mounts inside |
| 29 | DOC-1 | Add a document |
| 30 | DOC-2 | List, status and offline list |
| 31 | DOC-3 | Preview, rename, confirmed delete |
| 32 | REQ-1 | Request wizard including notary selection |
| 33 | REQ-2 | Payment with explicit outcomes |
| 34 | SGN-1 | Signing flow — **blocked until open item #24 is confirmed** |
| 35 | INV-1 | Invitation resolution and invited-signer journey |

**Gate M3** — clear before M3 acceptance: **QA-1** (conformance for the Annex A-2 screens delivered in this wave) · **QA-2** (accessibility pass 2) · **QA-5** (D-09 v2, transaction negative paths, cross-device regression) · zero open S1/S2.

**Wave 3 — SESSION, DELIVERY & ENGAGEMENT (delivers M4: Modules E, F, G, H, I)**

| # | Ticket | Why here |
|---|---|---|
| 36 | VID-1 | Pre-join lobby |
| 37 | VID-2 | Live session and signature |
| 38 | NOT-1 | **Moved ahead of DEL-1** — delivery notification depends on the notification layer |
| 39 | DEL-1 | Notarized document delivery |
| 40 | SET-1 | Settings, profile and privacy rights |
| 41 | SUP-1 | Contextual help, FAQ and refresher |
| 42 | OPS-1 | Maintenance, forced update, feature flags |

**Gate M4** — clear before M4 acceptance: **QA-1** (remaining screens) · **QA-2** (accessibility pass 3) · **QA-5** (full negative-path suite including maintenance and forced update) · zero open S1/S2.

**Wave 4 — QUALITY & RELEASE (delivers M5, M6, M7)**

| # | Ticket | Why here |
|---|---|---|
| 43 | HRD-2 | Final MASVS assessment, SBOM automation, remediation closure |
| 44 | QA-2 (final) | Accessibility Conformance Report compiled and accepted (D-12) |
| 45 | QA-4 (final) | Full performance verification across the device matrix (D-14) |
| 46 | QA-5 (final) | Full functional regression and final D-09 |
| 47 | **QA-3** | Senior-user testing round — **blocks M6** (Sec. 8, constraint 2) |
| 48 | QA-3 (re-test) | Re-test of blocking findings with senior participants (SF-40) |
| 49 | REL-2 | Store readiness and publication |
| 50 | CLO-1 | Handover, knowledge transfer, closeout — warranty commences |

### F.4 Sequencing rules

1. No milestone is accepted with an open S1 or S2 defect (Sec. 9.6).
2. Design non-conformance to Annex A or Annex A-2 is S2 by definition (DES-36).
3. QA-1, QA-2, QA-4 and QA-5 are **recurring gates**, not end-of-project activities. Each runs a pass at every wave gate and a final compilation in Wave 4.
4. DSG-1 approval for a screen MUST precede build of the ticket that owns it (DES-02).
5. A ticket blocked on an Annex E open item MUST NOT proceed on an assumed value; it is logged in the risk register with an owner and needed-by date (Sec. 10.5).
6. Backend enablement dependencies (Sec. 3.5) MUST NOT be worked around with insecure client-side substitutes; slippage is a risk-register entry, not a silent scope deferral.

### F.5 Reconciliation notes for backlogs derived from earlier drafts

Backlogs drafted against TOR v1.0 MUST be reconciled to this annex. The differences are:

| # | Change | Reason |
|---|---|---|
| 1 | Annex A-2 added as a binding reference; QA-1 extended from 10 to 21 screens | v1.0 bound only Annex A, leaving 11 approved in-app screens contractually unbound and outside the conformance gate |
| 2 | **QA-5 added** | D-09 (Test Plan and Test Cases), AC-F-02, AC-F-03, AC-F-07 and UAT support had no owning ticket |
| 3 | **SGN-1 added** | Onboarding intent (b) "I want to sign a document" had no destination |
| 4 | **OBS-1 split into OBS-1 / OBS-2**, OBS-1 moved to Wave 1 | Instrumenting the funnel after onboarding was built left OBJ-03 without data at M2 |
| 5 | **HRD-1 split into HRD-1 / HRD-2**, HRD-1 moved to Wave 1 | SEC-13 requires a MASVS pass at M2, not only at M5 |
| 6 | **LOC-1 moved from Wave 2 to Wave 1** | Building ten screens before the localisation architecture guarantees hard-coded strings, contradicting NFR-LOC-01 |
| 7 | **AUTH-1 moved ahead of ONB-6** | ONB-6 depended on a ticket sequenced after it |
| 8 | **NOT-1 moved ahead of DEL-1** | DEL-1 depended on a ticket sequenced after it |
| 9 | **QA-1, QA-2, QA-4, QA-5 restructured as recurring wave gates** | Tickets described as "gates M2" were sequenced in the M5/M6 wave |
| 10 | Module F (delivery) moved from M3 to M4 | Delivery depends on the notarial session, which is M4 |
| 11 | SF-23 timeout extension assigned to FND-6; NFR-OFF-04 offline scope assigned to DOC-2, DEL-1 and SUP-1; SF-11 and SF-14 assigned to FND-1/FND-3 via FR-GEN-11 | These requirements had no explicit owner |
| 12 | Liveness feedback settings cite **SF-32**, not SF-17 | SF-17 is the Qee-guidance requirement; haptic/audio feedback is SF-32 |
| 13 | Settings language selection cites **SF-16**, not SF-06 | SF-06 is contrast; Taglish/language support is SF-16 |

---

**END OF TERMS OF REFERENCE**

*Prepared for Quanby Solutions, Inc. — Quanby Legal (QLegal). Annex A, Annex A-2 (approved UI mockups) and Annex F (work breakdown and build sequence) form integral parts of this document.*
