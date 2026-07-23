# Secretary Console Design

## Goal

Add an ENP-scoped secretary role that can monitor assigned ENPs' notarization work and communicate with connected clients without receiving operational authority over notarization actions.

## Role Model

Secretaries are operator-style email/password accounts, not Google OAuth onboarding users and not ENP/client profile users. A superadmin creates each secretary account with name and email, and the backend returns a generated temporary password for out-of-band sharing.

Superadmins are the only users who can create secretary accounts, deactivate secretary accounts, and assign or unassign ENPs. ENPs cannot grant secretary access.

Secretary access is many-to-many:

- one secretary can monitor multiple ENPs
- one ENP can have multiple secretaries
- all secretary data access is derived from active ENP assignments

## Permission Boundary

Secretaries are read-only for notarization operations. They can view assigned ENP queues, details, reports, analytics, registry records, ENB access requests, and notarization progress, but they cannot approve, reject, quote, schedule, start sessions, edit registry records, sign documents, notarize documents, grant ENB access, refuse ENB access, manage users, or manage assignments.

The only write action available to secretaries is direct messaging. Secretary messages are sent as the secretary account, with the secretary's own name and role visible to the client.

## Connected Client Boundary

Secretaries can message only clients connected to assigned ENPs through existing business records:

- appointments
- document review requests
- QuickSign projects
- registry/notarial book acts
- ENB access or certified true copy requests

Secretaries cannot search or message unrelated platform clients.

## Product Surface

Secretaries get a separate `/secretary` console with dedicated navigation. The console should not reuse ENP operational screens because those screens contain action controls. The secretary console includes:

- Overview
- Requests
- ENB Access
- Registry
- Reports
- Messages

The console defaults to all assigned ENPs and includes an ENP filter where the data set can span multiple ENPs.

## Backend Architecture

Add `secretary` to the platform role system and session role derivation. Add a `secretary_enp_assignments` table with `secretary_user_id`, `enp_user_id`, assignment status, created metadata, and indexes for both directions.

Add superadmin-only admin endpoints for secretary account creation and assignment management. Account creation uses Better Auth email/password storage by calling the same auth-compatible path used by operator bootstrap or an equivalent service helper, then sets `users.platform_role = "secretary"`.

Add a secretary API module with read-only endpoints that aggregate assigned ENP data from existing tables:

- appointments
- document review requests
- QuickSign projects
- registry acts
- ENB access requests
- live/session usage and notarization progress where already available

Add secretary-specific messaging checks to limit DM peer search/opening to connected clients only.

## Frontend Architecture

Add `/secretary` as a separate route group and shell. Add secretary role routing after login so secretary accounts land in `/secretary`.

Build secretary screens as read-only views using existing table, badge, filter, pagination, and chart patterns from admin/compliance/dashboard features. Do not place action controls from ENP workflows on secretary screens.

Add superadmin UI in the admin area for creating secretary accounts, viewing generated temporary passwords once, deactivating secretaries, and managing ENP assignments.

## Acceptance Criteria

- A superadmin can create a secretary account and receive a generated temporary password.
- A secretary can sign in with email/password and is routed to `/secretary`.
- A secretary can see only data for assigned ENPs.
- A secretary can filter multi-ENP data by assigned ENP.
- A secretary can view appointments, document review requests, QuickSign/notarization progress, ENB access requests, registry records, analytics, and reports for assigned ENPs.
- A secretary cannot perform ENP operational actions.
- A secretary can start and send direct messages only with connected clients.
- Client DM threads show the secretary as the sender.
- Admin and ENP permissions remain unchanged.
- Superadmin-only secretary management is audited.

## Out Of Scope

- Secretary self-registration.
- Google OAuth secretary onboarding.
- ENP-managed secretary invitations.
- Secretary approval, quote, schedule, session, registry edit, signing, notarization, or ENB decision actions.
- Messaging unrelated clients.
