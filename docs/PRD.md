# QLegal Security Remediation — PRD

Source: *QLegal Monorepo — Pre-Production Security Audit* (2026-08-11, verdict NO-GO, 78 findings).
Stack: TypeScript monorepo (NestJS backend, Next.js web, Better Auth, Drizzle/Postgres, Redis, Docker Compose + Nginx edge, Python ai-service).

## Problem
The audit blocks release on a small set of exploitable defects — payment settlement (PAY-01/04), a committed super-admin backdoor (AUTH-01), a bypassed network edge (INFRA-01), defeatable MFA (AUTH-02/03/04), and ungated file serving (FILE-01/02) — plus a 30-day tier of abuse-limit, PII, and supply-chain gaps. The systemic pattern: controls exist in schema/helpers but are not enforced at the point of use.

## Goal
Ship the 🔴 blocking set fixed and verified (flips the audit verdict to GO), then complete the 🟠 30-day tier. Every fix lands as a vertical slice: code change + regression test that reproduces the vulnerability and proves it closed + audit/verification evidence.

## Primary users
Developers implementing fixes with AI assistance; the release owner verifying the blocking set; the security reviewer re-checking each finding ID.

## Non-goals
- Cloud-side controls (S3 policies, IAM, ALB/TLS/WAF) — residual risk per audit scope.
- Third-party provider behaviour (TLPE, Hyperverge, DocOnChain, LiveKit server-side).
- The VPS deploy scripts (unauditable here).
- 🟡 hardening-backlog items as full tickets (tracked in TICKETS.md Appendix so nothing is lost).
- New product features. Remediation only.

## Key constraints
- **Every fix must carry a failing-then-passing test** that encodes the exploit (e.g. a test that settles a mismatched-reference transaction must fail after PMT-1).
- **Enforce at the shared point, not per caller** — the audit's core lesson. Gates live in shared predicates/guards/middleware, never re-implemented per endpoint.
- **Fail closed** on ambiguity: guard errors, Redis outages on auth-class limits, missing env in production.
- **Ordering matters for FILE-01:** scan worker + backfill (FIL-1) ships before serve-path enforcement (FIL-2), or every existing file 404s.
- One finding-cluster per branch/PR, sized ~1–2 days.

## Non-functional requirements
- No production behaviour change for legitimate users except: email verification now required at signup (AUTH-07 decision) and new rate limits at documented thresholds.
- All environment gating keys off validated `NODE_ENV`, never ad-hoc flags.
- CI gains `pnpm audit --prod` and `pip-audit` (closing the audit's open gap).

## Definition of Ready
Ticket cites its finding ID(s) and file:line targets; acceptance criteria in Given/When/Then; dependencies identified; any Flow (A/B/C) it touches is referenced.

## Definition of Done
Code + tests merged · acceptance criteria pass · the original exploit path demonstrably closed by a test · audit/permission checks verified · PR reviewed · finding ID(s) marked remediated in the tracking sheet · docs updated.

## Decisions made
**Business-fact (asked, resolved by user "use your defaults"):**
1. **Scope = blocking + 30-day as full tickets; 🟡 backlog as titles-and-IDs appendix** — keeps the near-term board focused on unblocking release.
2. **AUTH-07: enable real email verification** (`requireEmailVerification: true`, remove forced `emailVerified`) — the audit's preferred branch.
3. **FILE-01: build a real ClamAV scan worker** (self-hosted container in compose) rather than enforce-with-skipped + risk acceptance — defensible for a platform serving files into a notary review queue.
4. **PII-02: configurable per-data-class retention; 30 days for non-notarial user data; notarial records excluded from automated purge pending legal review** (stated explicitly in PRV-4).

**Notable auto-resolved best-practice calls:**
- Ticket keys (PMT/ATH/EDG/THR/FIL/CFG/PRV/VAL) are distinct from audit finding IDs so "AUTH-03" always means the finding and "ATH-3" the ticket.
- Findings sharing one root cause or one file are merged into one ticket (e.g. PAY-01+PAY-04+HOOK-04; FILE-04+FILE-05; PII-03+PII-04), mirroring the audit's own roadmap groupings.
- Build order = the audit's 🔴 roadmap order 1–12, then 30-day by dependency.
- FIL-1 before FIL-2 (worker + backfill before enforcement) to avoid bricking existing files; existing rows backfilled `skipped`.
- SEC-04, CFG quick wins kept in Wave 2 per the audit's own tiering even though they are <1-day changes — the blocking wave stays exactly the audit's blocking set.
- Actor phrasing uses the platform's real enforcement vocabulary (`admin` / `super_admin` platform roles and named guards), since this codebase enforces roles via guards, not permission keys.
