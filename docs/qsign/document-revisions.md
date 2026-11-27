# Corrected copies of notarized QSign documents (T-015)

A Super Admin can issue a **corrected copy** of a sealed QSign document from
**Admin → Notarized Documents**. The original sealed PDF is never changed.

## Switches

| Variable | Default | Effect |
| --- | --- | --- |
| `QSIGN_DOCUMENT_REVISIONS_ENABLED` (backend) / `NEXT_PUBLIC_QSIGN_DOCUMENT_REVISIONS_ENABLED` (web) | `false` | Off: every route answers 404 and the nav item and pages are hidden. |
| `QSIGN_STAMP_TEXT_FIELDS` | `false` | When `true`, new seals also print the text/date fields signers filled (WinAnsi only; long values wrap/clip inside the field box). Off keeps standard sealing unchanged; a corrected copy can still opt in per revision. |

## Who

`super_admin` only. Not on the Operations Admin (`maxwell`) allow-list. Every handler
runs the flag guard, then the session guard, then `RoleGuard` with `@Roles("super_admin")`;
a denial is audited (`authorization_role_denied`). Parties see the issuer as
"Platform administrator".

## What can change

- Existing signer rows on the certificate: name, ID type, ID number, issued on/at. No signers
  are added or removed.
- The seal card position on each content page (not the certificate page).
- Free-text boxes on content pages (Helvetica, WinAnsi; overflow is refused at publish).
- Optionally, print the signers' text/date fields when the original did not.

Signature ink, the ENB entry (`registry_acts`) and the ENP signature are never touched. A
corrected name that no longer matches the ENB entry shows a warning; fix the ENB separately.

## Publishing

1. The draft is composed again from the original upload and the stored render snapshot
   (`qsign_render_snapshots`), with a 6 pt "Corrected copy · Revision N …" line on the
   certificate page.
2. With `ORG_SEAL_SOURCE` configured the copy gets the platform seal only (PAdES, PDF/A when
   enabled); without it the copy is stored unsigned. The ENP never re-signs.
3. One transaction (row locks, `lock_timeout` → 409 `REVISION_BUSY`) creates a new
   `qsign_document_access` row with a **new QS code and hash** (same verify password), marks
   the previous one superseded, repoints the project(s) and writes `revision_published` +
   `superseded` audit events (the reason is stored; the password never is).
4. After commit: emails to the ENP, principals (password reminder) and witnesses, a Messages
   notice, and a Supreme Court re-upload for acts already at the SC
   (`sc_upload_status = reupload_pending` → `uploaded` / `reupload_failed`; the sweep and the
   **Retry SC re-upload** button pick up failures).

Errors: `DRAFT_STALE`, `REVISION_BASE_STALE`, `DIFF_CHANGED` (the confirm hash no longer
matches), `ENTRY_VOIDED`, `TEXT_OVERFLOW`, `UNSUPPORTED_CHARACTERS`, `ORIGINAL_UNAVAILABLE`,
`ORIGINAL_INTEGRITY`, `REVISION_BUSY`, `NOT_REVISABLE` (no QS access row, e.g. legacy).

## Verification

- `/verify/document` for an old code: "Superseded by QS-…" and a link to the current copy. The
  reason and the issuer are never shown publicly.
- Party History: "Corrected copy issued (revision N): QS-…" with the reason, and
  "Superseded by corrected copy QS-…". Discarded drafts are admin-only.

## Migrations

- `20261127120000_qsign_notarized_revisions`: `qsign_render_snapshots`,
  `notarized_document_revisions`, supersede-chain columns, project revision columns, audit
  events.
- `20261127121000_qsign_original_pointer_backfill`: sets
  `quicksign_projects.original_notarized_file_object_id` for existing sealed projects.

## Backfill

Snapshots are rebuilt lazily when an editor first opens an older document. To warm up:

```sh
cd apps/backend
node --import tsx scripts/backfill-qsign-render-snapshots.ts --dry-run
node --import tsx scripts/backfill-qsign-render-snapshots.ts
```

A backfilled snapshot is re-derived from live data (profile, KYC, ENB), so the editor marks it
"rebuilt" and the admin should check the certificate before publishing.
