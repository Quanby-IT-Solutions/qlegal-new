# Pre-production security audit — review and sign-off summary

**Date:** 2026-08-10  
**Canonical evidence:** [pre-production-security-audit.md](./pre-production-security-audit.md)

## Decision

**NO-GO.** The repository has 3 Critical and 11 unconditional High in-repo findings, which block G2 Criterion 4. One additional conditional High requires runtime topology verification; it does not independently drive the verdict and must be remediated or disproved before sign-off.

## Top risks

1. `QL-PAY-001` / `QL-PAY-002` — payment settlement is not reliably bound to authoritative value.
2. `QL-AUTHZ-001` — ordinary admins can reach super-admin/platform-wide mutations.
3. `QL-PAY-003` through `QL-PAY-005` — wallet/refund concurrency and replay can overspend or mint value.
4. `QL-AUTHN-001` through `QL-AUTHN-003` — MFA bypass and unbounded OTP guessing.
5. `QL-RATE-001`, `QL-RATE-002`, `QL-FILE-001`, `QL-FILE-002` — fail-open/spoofable limits and unsafe file trust/serving.

## Release blockers

| ID | Severity | Required closure |
| --- | --- | --- |
| QL-AUTHZ-001 | Critical | Super-admin capability boundary, transactional actor checks, audit/session response, tests |
| QL-PAY-001 | Critical | Remove/gate stub path; server-authoritative payment value |
| QL-PAY-002 | Critical | Provider-authoritative value and monotonic transactional capture |
| QL-AUTHN-001 | High | MFA preference requires completed factor/recovery proof |
| QL-AUTHN-002 | High | Remove role-only MFA verification shortcut |
| QL-AUTHN-003 | High | Atomic attempt caps and distributed verify limits |
| QL-RATE-001 | High | Sensitive limits fail closed with outage/recovery evidence |
| QL-RATE-002 | High | Bounded proxy trust and canonical client identity |
| QL-PAY-003 | High | Atomic wallet debit/allocation and DB invariants |
| QL-PAY-004 | High | Atomic, idempotent refund reservation |
| QL-PAY-005 | High | Expected-state terminal transition and unique ledger entry |
| QL-HOOK-001 | High | Remove stub webhook or add freshness/replay/state/outbox controls |
| QL-FILE-001 | High | Byte/structure validation and quarantine |
| QL-FILE-002 | High | Clean-scan invariant across every consumer |
| QL-INFRA-001 | High (conditional) | Remediate or disprove direct backend reachability in runtime topology |

Use one architectural authorization recommendation across applicable findings: global default-deny capabilities with explicit public/self opt-outs and one immutable principal. Every blocker still requires its local patch.

## G2 Criterion-4 status

| Topic | Status |
| --- | --- |
| PII at rest (RA 10173 alignment — infra + app minimization) | Fail — authorization/file blockers open |
| Webhook HMAC / signature verification (Hyperverge, payments, others) | Fail — payment/webhook blockers open |
| Secrets only in secret managers / GitHub Environments — not in repo | Review incomplete — schema/CI/supply-chain hardening open |
| CORS and cookie settings match deployed URLs | Fail pending cookie/proxy fixes and runtime verification |
| Rate limits appropriate for launch (see G1 runbook) | Fail — MFA/limiter/proxy blockers open |

### Finding-to-topic mapping

| G2 verification topic | Finding IDs |
| --- | --- |
| PII at rest (RA 10173 alignment — infra + app minimization) | QL-AUTHZ-001, QL-AUTHZ-002, QL-AUTHZ-003, QL-AUTHN-004, QL-AUTHN-006, QL-AUTHN-007, QL-FILE-001, QL-FILE-002, QL-FILE-003, QL-PRIV-001, QL-PRIV-002, QL-PRIV-003, QL-INFRA-003, QL-INFRA-007 |
| Webhook HMAC / signature verification (Hyperverge, payments, others) | QL-PAY-001, QL-PAY-002, QL-PAY-003, QL-PAY-004, QL-PAY-005, QL-HOOK-001, QL-HOOK-002, QL-HOOK-003, QL-HOOK-004 |
| Secrets only in secret managers / GitHub Environments — not in repo | QL-AUTHN-002, QL-AUTHN-008, QL-SECRET-001, QL-SECRET-002, QL-INJ-001, QL-INFRA-004, QL-INFRA-005, QL-INFRA-006, QL-DOC-002, QL-DEP-001, QL-DEP-002 |
| CORS and cookie settings match deployed URLs | QL-AUTHN-001, QL-AUTHN-005, QL-INFRA-001, QL-INFRA-002, QL-TRANSPORT-001, QL-TRANSPORT-002 |
| Rate limits appropriate for launch (see G1 runbook) | QL-AUTHN-003, QL-RATE-001, QL-RATE-002, QL-DOC-001 |

Mappings outside a natural topic are administrative only: wallet concurrency uses the closest payment/webhook topic, while CI/image/documentation/dependency supply-chain findings use the closest secrets/control topic. Each still requires its finding-specific remediation and evidence.

## Dependency-review limitation

Area 11 remains **incomplete** because no user-supplied `pnpm audit --json` was available. `drizzle-orm` is a production-path beta (`QL-DEP-001`), and direct Python pins lack transitive hash/advisory evidence (`QL-DEP-002`). Neither is presented as a known vulnerability or a reproducible Python environment without further evidence. Attach dated, tool-versioned `pnpm audit --json` and `pip-audit` (or equivalent) outputs plus a transitive hash lock/SBOM before sign-off.

## Sign-off condition

Close all unconditional Critical/High findings, remediate or disprove `QL-INFRA-001`, complete dependency scanning, and attach the runtime/concurrency/replay/tenant/file verification evidence named in the canonical report. Then update the G2 findings log and five verification topics before approval.
