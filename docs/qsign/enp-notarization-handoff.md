# ENP notarization handoff

Notario.PH by Qlegal, operated by Quanby Solutions, Inc., finishes an ENP ceremony through `QsignEnpHandoff` (`QSIGN_ENP_HANDOFF`).

`completeSigning` holds one database transaction. After the parent-row `SELECT … FOR UPDATE` lock, and after the schedule, notary-last, and field checks, the notary path opens the ENP keystore and calls `handoff.complete(ctx, persistCeremony, material)`.

`persistCeremony` writes the notary `signed_at` and the `assent_accepted` and `completed` audit rows on `ctx.tx`. The production handoff is `QsignNotarizeSealService`. It seals on `ctx.tx`, then calls `persistCeremony`. A throw rolls the notary signature, the package link, and the ceremony audits back together. The keystore is released after the transaction, including when the seal throws, and is never written to the database, disk, logs, or a cache.

`UnavailableEnpNotarizationHandoff` remains the fallback when no handoff is injected. It throws 501 `NOTARIZE_PENDING_FEAT_008` (`Notarization is not available yet in Notario.PH by Qlegal.`) before `persistCeremony`.

A second complete on an already sealed project throws 409 `ALREADY_NOTARIZED` and does not seal again. Trust anchors that are unset throw 422 before any project update, with the same message Qsign uses when certificate trust cannot be verified. That check runs after the already-sealed check, so a later change to the anchors does not turn a sealed document into a 422.

`ctx` carries the transaction, scope, signing provider, actor, and `signedAt` (`Date`). It does not carry the passphrase or the p12 bytes. The in-memory keystore is a separate argument and is released by `completeSigning`.
