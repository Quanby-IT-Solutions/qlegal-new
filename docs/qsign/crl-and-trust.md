# Quanby Signing CA: CRL endpoint and trusting the root (QUA-662)

## Where the CRL is served

The CA certificates carry one CRL distribution point:
`<web origin>/crl/quanby-signing-ca.crl` (the value of `SIGNING_CA_CRL_URL` at `ca:init`).

The nginx edge sends only `/api/*` to Nest, so that path reaches Next:

1. `apps/web/app/crl/quanby-signing-ca.crl/route.ts` forwards the request, without cookies, to
2. `GET /api/v1/pki/crl/quanby-signing-ca.crl` (`apps/backend/src/modules/v1/pki`), which is public
   (`@AllowAnonymous()`), stays up in maintenance mode, and signs the list with the issuing CA.

The response is a DER CRL with `Content-Type: application/pkix-crl`. It lists every custodied ENP
certificate (`enp_signing_certificates`) whose `revokedAt` is set. It is built from the CA material
the backend already holds for ENP custody (`SIGNING_CA_ISSUING_CERT_PEM`,
`SIGNING_CA_ISSUING_KEY_PEM`, `SIGNING_CA_KEY_PASSPHRASE`) and cached for five minutes. Without that
material the endpoint answers 503; it never serves an unsigned list.

## Trusting the root on a tester's machine (staging)

Staging signatures stay "unknown/invalid" until the Quanby Signing CA Root is a trusted root. Get the
root from the certificate chain embedded in any signed PDF, or from `SIGNING_CA_ROOT_CERT_PEM`
(public certificate only; never export a key).

**Windows and Edge:** open `certmgr.msc` (or double-click the `.cer`), choose Install Certificate,
store location Current User, place it in "Trusted Root Certification Authorities". Edge and
any viewer that reads the Windows store will then trust the chain.

**Adobe Acrobat / Reader:** Edit > Preferences > Signatures > Identities & Trusted Certificates >
More > Trusted Certificates > Import, pick the root, then Edit Trust and tick "Use this certificate as
a trusted root". Alternatively, in Verification > More, tick "Validating Signatures: Trust all root
certificates in the Windows Certificate Store" after the Windows step.

This is a staging aid. Public trust — AATL, or a Philippine-accredited CA — remains a separate
production decision: trusting the root by hand is what makes a staging signature verify, and no
amount of signature engineering on our side substitutes for it.

The RFC 3161 timestamp and LTV half of that sentence is now built and wired, off by default. See
[long-term-validation.md](./long-term-validation.md): set `SIGNING_TSA_URL` and the seal emits
PAdES B-LTA instead of B-B. That makes a signature archivable and its signing time third-party
evidence; it does not make the issuer trusted.
