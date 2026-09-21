# TS-03 — Device test matrix

**Status:** **Blocked — Annex E open item #4** · **Raised:** 2026-08-27 (M0) · **Owner:** GOV-1 · **TOR:** TS-03

## Decision

**None. No matrix may be assumed.**

TS-03 requires verification on a **Client-approved** device matrix and defers the final list to Annex E open
item #4, whose needed-by date is **M0** — that is, now. The item is unconfirmed.

## What the TOR already fixes

The matrix must include at least:

| Tier | Requirement |
|---|---|
| Low-tier Android | ≤ 3 GB RAM |
| Mid-tier Android | — |
| iOS | The smallest supported iPhone screen |
| Large form factor | One large-screen / tablet device |

These are floors, not the matrix. The specific devices are the Client's approval to give.

## Why this cannot be assumed

QA-4 evidences PERF-01..11 **per device tier** (D-14), and PERF-07 requires a stable 30-minute video session
on the 3 GB device. Choosing devices ourselves would mean the entire performance deliverable is measured
against an unapproved baseline — and the low-tier Android choice in particular determines whether the
senior-user cohort's actual hardware is represented at all.

## Action to unblock

Confirm open item #4 at the M0 kick-off. Tracked in `open-items.md` (#4), escalated as `WN-001`, and carried
as risk **R-08** with the device-fragmentation exposure it drives.
