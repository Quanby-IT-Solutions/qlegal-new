# PAdES long-term validation: timestamps, DSS, and what the seal actually emits

## What changes, and what does not

Nothing changes until `SIGNING_TSA_URL` is set. Unconfigured, the notarial seal produces the same
PAdES **B-B** package it always has: two signatures (the ENP's, then the platform seal's), with the
signing time taken from the server clock.

With a timestamp authority configured, the seal raises each package as far as it can:

| Level     | What is added                                                          | What it buys                                                |
| --------- | ---------------------------------------------------------------------- | ----------------------------------------------------------- |
| **B-B**   | the signatures alone                                                   | the default before this existed                             |
| **B-T**   | an RFC 3161 timestamp on each signature                                | the signing time is a third party's evidence, not our claim |
| **B-LT**  | the chains and the Quanby Signing CA CRL, in a Document Security Store | verifiable offline after our endpoints are gone             |
| **B-LTA** | a document timestamp over the whole file                               | proves the evidence predated the ENP certificate's expiry   |

B-LTA is the level that matters for a notarization, because the act has to be relied on long after
the ENP's two-year certificate has expired. The document timestamp is what lets a validator years
from now conclude "this certificate was valid _at signing time_" rather than merely "this
certificate expired in 2028".

## Configuration

```
SIGNING_TSA_URL=            # RFC 3161 endpoint. Unset = B-B, unchanged behaviour.
SIGNING_TSA_TIMEOUT_MS=5000 # Per request.
SIGNING_TSA_OUTAGE_POLICY=proceed
```

Only the SHA-256 digest of a signature is sent to the authority. The document never leaves.

### The outage policy

`proceed` (the default) keeps the notarial act when the authority is unreachable. By the time a
timestamp is attempted the document is already signed, and voiding the act because a third party is
down serves nobody. The package goes out at the lower level it actually reached, and `padesNotes`
records that level, the step that failed, and the reason — see _Reading what was emitted_ below.

`refuse` used to roll the seal back. That left the appointment In Session with no PDF when a
timestamp, the CRL step, the validation store, or the document timestamp failed (QUA-724). Both
policies now keep the act. `refuse` only adds a sentence to the note. A deployment does not need
an environment change. The first timestamp failure still stops the remaining timestamp attempts,
so an outage costs one timeout rather than three. The timeout is deliberately short because these
calls run inside the signing transaction, which holds the ceremony lock; the whole seal is
separately capped by `QSIGN_SEAL_TIMEOUT_MS` (120s).

A failure loading the seal certificate or applying the ENP or platform signature still fails the
seal. That failure rolls the signing transaction back, so Complete can be retried. The CRL is
built before the lock; if that step fails, the note is kept and the package does not claim B-LT.
This host does not fetch OCSP. A DSS or document-timestamp throw is recorded and the bytes from
the previous step are what get sealed.

## Reading what was emitted

The level is never inferred from configuration — a deployment with an authority configured still
emits B-B while that authority is down, and the two cases are indistinguishable after the fact. So
every seal records what it achieved on the `sealed` audit event:

```json
{ "padesLevel": "B-LTA", "padesNotes": [] }
```

`padesNotes` carries one line per skipped step. The same lines are logged as warnings at seal time
(`Sealed project <id> at PAdES B-B: …`).

To audit emitted levels:

```sql
SELECT metadata->>'padesLevel' AS level, count(*)
FROM signing_audit_events
WHERE event = 'sealed'
GROUP BY 1 ORDER BY 2 DESC;
```

## Where it runs

- `packages/signing/src/ltv.ts` — `PadesArchiver`, the level bookkeeping and the outage policy.
  Framework-free; it takes bytes and an injected authority.
- `apps/backend/src/common/signing/pades-ltv.service.ts` — builds the RFC 3161 client from the
  environment and sources the CRL.
- `apps/backend/src/modules/v1/qsign-signing/qsign-notarize-package.ts` — `signPackage` applies it.

### Two ordering rules the implementation depends on

**Each signature is timestamped before the next one is applied.** A signature timestamp rewrites
the `/Contents` of its own signature, and the platform seal covers those bytes; timestamping the
ENP signature after the seal existed would invalidate the seal. The rewrite is padded to the
identical length, so doing it in this order moves no offset.

**The CRL is read before the signing transaction opens.** Building it reads the database, and the
transaction must not take a second pool connection while it holds the ceremony lock (QUA-633). The
seal's `prepare` step fetches it onto `ctx.prepared.ltvCrls`.

## Encrypted packages stop at B-T

When `QSIGN_ENCRYPT_NOTARIZED_PDF` is on, the package is qpdf-encrypted before signing. Signature
timestamps still apply — a signature's `/Contents` is never encrypted — but the DSS and the
document timestamp are skipped, and `padesNotes` says so.

A DSS is an incremental update carrying new streams, and in an encrypted document every stream must
be encrypted with the file's key. Writing plaintext streams into one would produce a validation
store no reader can parse: a corrupt file that still looks signed. Raising these packages past B-T
needs an encryption-aware DSS writer, which is not built.

## This is not the same thing as public trust

A B-LTA document signed by the Quanby Signing CA is still signed by a CA that no OS or Adobe root
store knows. Readers will report a well-formed, timestamped, archivable signature from an untrusted
issuer. Public trust (AATL, or a Philippine-accredited CA) is a separate decision — see
[crl-and-trust.md](./crl-and-trust.md).

The TSA you point at should itself be publicly trusted, or the timestamps inherit the same problem.

## Verification

`verifyPadesSignatures` understands archived documents:

- a `/DocTimeStamp` entry is reported with `isDocumentTimestamp: true`, and judged by whether its
  TSTInfo imprint matches the bytes it covers — not as a detached signature, which it is not;
- a signature whose later revision added only validation data reports
  `laterRevisionIsValidationDataOnly: true`, so an archived file does not accuse itself of the
  incremental-update attack. A later revision that added a real signature still reports `false`.
