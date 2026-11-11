# ENP notarization handoff

Notario.PH by Qlegal, operated by Quanby Solutions, Inc., finishes an ENP ceremony through `QsignEnpHandoff` (`QSIGN_ENP_HANDOFF`).

`completeSigning` holds one database transaction. After the parent-row `SELECT … FOR UPDATE` lock, and after the schedule, notary-last, field, and keystore checks, the notary path calls `handoff.complete(ctx, persistCeremony)`.

`persistCeremony` writes the notary `signed_at` and the `assent_accepted` and `completed` audit rows on `ctx.tx`. The default `UnavailableEnpNotarizationHandoff` does not call it. It throws 501 `NOTARIZE_PENDING_FEAT_008` (`Notarization is not available yet in Notario.PH by Qlegal.`). The transaction rolls back. A retry finds the same unsigned notary and throws 501 again, with no second audit and no second timestamp.

QUA-504 replaces that provider. The replacement runs in this same transaction: seal on `ctx.tx`, then call `persistCeremony`, or call `persistCeremony` and then seal on `ctx.tx`. If sealing fails, throw before the transaction commits. The notary must not stay signed when the seal does not commit. A saga that cannot share this transaction has to use the same rule: do not leave the notary signature committed when the seal fails.

`ctx` carries the transaction, scope, signing provider, actor, and `signedAt` (`Date`). It does not carry the passphrase or the p12 bytes. Those stay in the keystore check and are not logged or stored.
