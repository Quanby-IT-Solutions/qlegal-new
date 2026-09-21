# Notarization Parity Integration Ledger

This ledger records the semantic reconciliation of the authenticated client notarization journey from `origin/dev` into the `mobile` branch. It is evidence for `NPF-1`, not a blanket merge record.

## Baseline

- Refreshed: 2026-09-21 (Asia/Manila)
- `origin/dev`: `b7b1a0bc06c17ff20a823a82eeb3a8d27665d309`
- `origin/mobile`: `dca926c4ebba6105437110617c7a91bf5c273342`
- Merge base: `c5d07fe7ad0919ad0d9c4ae5528d2e731af8b61f`
- Unique commits (`dev`, `mobile`): `18`, `415`
- Reconciliation rule: port focused behavior and tests; do not replace divergent files wholesale.

## Unique dev commits

| Commit                                     | Parents                                                                                | Disposition         | Relevant paths / rationale                                                                                             | Conflict notes                                                                                | Final evidence                                 |
| ------------------------------------------ | -------------------------------------------------------------------------------------- | ------------------- | ---------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| `c507f0f953af3f2f6b079221258f8ea35fd51d6c` | `eb67d5b466b6bc654451a8eedf1af5ca7d93a15c`                                             | Superseded          | Browser-local notary rating under web appointments/notary-directory is superseded by NPR-6 server-backed rating.       | Do not introduce `localStorage` as cross-device authority.                                    | Pending NPR-6.                                 |
| `bfecddc4ca2115905b2ef4b356943c20e2f123ef` | `c507f0f953af3f2f6b079221258f8ea35fd51d6c`, `e0ea3255827a872e32b3b59bd60d6fa0c671819b` | Topology only       | Merge commit; non-merge child behavior is classified independently.                                                    | No independent patch.                                                                         | Commit graph recorded.                         |
| `68879ca71325c2a3f6f1c063c569f82bab34561a` | `e0ea3255827a872e32b3b59bd60d6fa0c671819b`                                             | Included            | Appointment/open-slot/calendar time-zone and error handling; appointment schema; principal upload scheduling behavior. | Preserve mobile shared/split REN and IEN behavior while applying focused hunks.               | Open-slot/calendar fallback tests pass.        |
| `b1bdf4f637aff9d98837bfee9a2a36689581f4c7` | `68879ca71325c2a3f6f1c063c569f82bab34561a`, `bfecddc4ca2115905b2ef4b356943c20e2f123ef` | Topology only       | Merge commit; non-merge child behavior is classified independently.                                                    | No independent patch.                                                                         | Commit graph recorded.                         |
| `2b5f9618163f607129344788b1434fa7f4854d2e` | `b1bdf4f637aff9d98837bfee9a2a36689581f4c7`                                             | Superseded          | Adds the same browser-local rating surface as `c507f0f95`.                                                             | NPR-6 must use server persistence.                                                            | Pending NPR-6.                                 |
| `288bd4afde80beaeee1e34b599c66c3e579600ab` | `2b5f9618163f607129344788b1434fa7f4854d2e`, `d4b41f97f922155d6a39abb50ffb7879868045b7` | Topology only       | Merge commit.                                                                                                          | No independent patch.                                                                         | Commit graph recorded.                         |
| `3a5f2f4e2990714c0550f7a98cedf1389d5ec55c` | `288bd4afde80beaeee1e34b599c66c3e579600ab`, `2611cc80efa9389125dda52921c8ed3e6c8ee445` | Topology only       | Merge commit.                                                                                                          | No independent patch.                                                                         | Commit graph recorded.                         |
| `2ac14c8fadadab1b1fda66acf47b22355002515e` | `3a5f2f4e2990714c0550f7a98cedf1389d5ec55c`                                             | Excluded            | Find-a-Notary consultation UI only.                                                                                    | Explicitly outside authenticated client notarization scope.                                   | Exclusion recorded in `docs/align-tickets.md`. |
| `443c9e390fd999c21e5ceb6d81d4242f0e7e30de` | `2611cc80efa9389125dda52921c8ed3e6c8ee445`                                             | Included            | CTC quote contract, DB columns/migration, registry/signed services, and required web quote/payment surfaces.           | Reconcile with mobile branch's newer payment and legal-document behavior.                     | Contract/backend/web tests and migration pass. |
| `7a874eb8e8c5d9e52da5ccd2946c34705bcab10a` | `443c9e390fd999c21e5ceb6d81d4242f0e7e30de`, `c5d07fe7ad0919ad0d9c4ae5528d2e731af8b61f` | Topology only       | Merge commit.                                                                                                          | No independent patch.                                                                         | Commit graph recorded.                         |
| `0ee35ef42c1b9d97e153fe3ad8255575311117c8` | `7a874eb8e8c5d9e52da5ccd2946c34705bcab10a`                                             | Included            | CTC wallet status/payment, idempotency, wallet service integration, signed routes/hooks/components.                    | Existing TLPE behavior must remain available where applicable; wallet debit must be one-time. | Retry/concurrency guards and tests pass.       |
| `d6a5dd36b1f20614e09ae3c48f36125c3295e84a` | `0ee35ef42c1b9d97e153fe3ad8255575311117c8`, `2ac14c8fadadab1b1fda66acf47b22355002515e` | Topology only       | Merge pull request.                                                                                                    | No independent patch.                                                                         | Commit graph recorded.                         |
| `c4fc49c0a484d9fafac807477d31605667043afd` | `d6a5dd36b1f20614e09ae3c48f36125c3295e84a`                                             | Included in part    | Final CTC quote-dialog corrections. Sample ended-session data is not authoritative and is excluded.                    | Port only the production quote behavior.                                                      | Component tests and visual QA pass.            |
| `252102e87317faa769ce65df9f83670f840ce438` | `c4fc49c0a484d9fafac807477d31605667043afd`                                             | Shared prerequisite | Removes KYC charging from bootstrap and starts signup-bonus reconciliation.                                            | Preserve the notarization KYC authorization gate.                                             | Bootstrap and signup-bonus tests pass.         |
| `c2137c0bf104367132393cf39b4351425a324295` | `252102e87317faa769ce65df9f83670f840ce438`                                             | Shared prerequisite | Removes KYC token charging from HyperVerge webhook completion.                                                         | Webhook retries must remain idempotent.                                                       | Focused onboarding tests pass.                 |
| `21ef3742402aba59ba064b69b22adf606b993833` | `c2137c0bf104367132393cf39b4351425a324295`                                             | Shared prerequisite | Idempotent KYC-charge forgiveness and signup-bonus data migration.                                                     | Add a new migration; never rewrite migration history.                                         | Double-application migration proof passes.     |
| `bac97d8282f098c2dcd91a34e435d8e90a56026d` | `21ef3742402aba59ba064b69b22adf606b993833`                                             | Shared prerequisite | Removes onboarding's token-service dependency and KYC token charge.                                                    | Retain identity verification behavior.                                                        | Focused onboarding tests pass.                 |
| `b7b1a0bc06c17ff20a823a82eeb3a8d27665d309` | `bac97d8282f098c2dcd91a34e435d8e90a56026d`                                             | Shared prerequisite | Exactly-once personal signup bonus and removal of obsolete KYC token methods.                                          | Port only bonus/KYC accounting behavior from the broad commit.                                | Bonus idempotency tests and migration pass.    |

## Contract rulings

1. `documents[].documentType` is optional at client request creation. The ENP supplies the instrument classification when sending the quote; response files may contain that ENP-populated value after quote materialization.
2. A notarization request must contain at least one document; consultation-only behavior is outside this parity effort.
3. CTC fees, payment status, wallet balance, and debit results are server-authoritative. A legacy request with no quote is readable but not payable.
4. Identity/KYC remains an authorization gate, but KYC itself no longer charges Qredits. The configured personal signup bonus is granted once.

## Protected pre-existing work

The following paths were dirty before NPF-1 began and must not be staged or modified by this ticket:

```text
apps/mobile/lib/core/brand/brand_assets.dart
apps/mobile/lib/core/l10n/arb/app_en.arb
apps/mobile/lib/core/l10n/arb/app_en_XA.arb
apps/mobile/lib/core/l10n/generated/app_localizations.dart
apps/mobile/lib/core/l10n/generated/app_localizations_en.dart
apps/mobile/lib/core/navigation/app_router.dart
apps/mobile/lib/features/onboarding/presentation/screens/choose_option_screen.dart
apps/mobile/lib/features/onboarding/presentation/screens/how_it_works_screen.dart
apps/mobile/lib/features/onboarding/presentation/screens/id_capture_screen.dart
apps/mobile/lib/features/onboarding/presentation/screens/id_review_screen.dart
apps/mobile/lib/features/onboarding/presentation/screens/identity_intro_screen.dart
apps/mobile/lib/features/onboarding/presentation/screens/liveness_screen.dart
apps/mobile/lib/features/onboarding/presentation/screens/verify_email_screen.dart
apps/mobile/lib/features/onboarding/presentation/screens/welcome_screen.dart
apps/mobile/lib/features/onboarding/presentation/screens/your_email_screen.dart
apps/mobile/lib/features/onboarding/presentation/screens/your_name_screen.dart
apps/mobile/lib/shared/widgets/q_icon.dart
apps/mobile/lib/shared/widgets/q_progress_bar.dart
apps/mobile/lib/shared/widgets/q_step_list.dart
apps/mobile/lib/shared/widgets/widgets.dart
apps/mobile/pubspec.yaml
apps/mobile/test/core/brand/mascot_slot_test.dart
apps/mobile/assets/brand/motifs/
apps/mobile/assets/brand/onboarding-waves.svg
apps/mobile/assets/icons/
apps/mobile/lib/core/brand/page_backdrop.dart
apps/mobile/lib/shared/widgets/q_language_chip.dart
apps/mobile/lib/shared/widgets/q_onboarding_scaffold.dart
apps/mobile/lib/shared/widgets/q_pillar_row.dart
apps/mobile/lib/shared/widgets/q_speech_bubble.dart
apps/mobile/lib/shared/widgets/q_trust_footer.dart
apps/mobile/test/core/brand/backdrop_assets_test.dart
qlegal-screens/
```

`docs/align-tickets.md` and `docs/superpowers/plans/2026-09-21-notarization-parity-foundation.md` are artifacts created for this parity effort and are not protected user work. All staging will be path-scoped; `git add -A` is prohibited for this effort.

## Acceptance evidence

| NPF-1 acceptance criterion                                               | Status | Evidence                                                                                                         |
| ------------------------------------------------------------------------ | ------ | ---------------------------------------------------------------------------------------------------------------- |
| Every functional dev change classified without blind conflict resolution | PASS   | Commit table above; focused behavior ported or explicitly superseded/excluded.                                   |
| Newer dev commits classified without unrelated scope expansion           | PASS   | All 18 unique commits classified; consultation and local-only rating explicitly excluded/superseded.             |
| Document-type ownership resolved                                         | PASS   | Contract ruling 1 plus request/response schema regression tests.                                                 |
| Dev scheduling/time-zone and error rules retained                        | PASS   | Open-slot resolver, calendar, and appointment fallback tests pass.                                               |
| CTC quote, wallet, provider, and result fields available end to end      | PASS   | Shared schemas/routes, registry/signed services, wallet debit, web states, and focused tests pass.               |
| Quoted-fee migration preserves old rows                                  | PASS   | PostgreSQL 16 proof: legacy null row readable; quoted row stores fee/time; migration applies twice.              |
| Mobile-only notarization behavior preserved                              | PASS   | No mobile path was modified; focused reconciliation preserved shared/split REN, IEN, signing, and delivery code. |
