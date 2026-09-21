# DocuSign migration — `/goal` one-shot prompt

`/goal` caps the condition at 4000 characters, so the execution contract lives in
`docusign-tickets.md` **§0** (already-done, hard constraints, blocked tickets, reuse map,
proof obligations, pause list). The agent reads the file first, so §0 cannot be skipped.

Ticket IDs are namespaced `DS-*` (DS-CFG-1, DS-PRV-3, …) because this repo already uses
bare `CFG-*`, `PRV-*` and `HOOK-*` for its security series — see WN-214.

Keep §0.1 in sync with §2.0 as tickets land — that is the part that goes stale first.

Paste everything below the line into `/goal`.

---

Implement the tickets in /Users/sean/PROJECTS/qlegal-new/docs/docusign-tickets.md, one at a time, locally only.

Read the WHOLE file before doing anything. §0 "Agent execution contract" is binding: §0.1 already-done (do not redo), §0.2 hard constraints (a violation is a FAIL), §0.3 tickets blocked on a human decision, §0.4 reuse map, §0.5 proof obligations, §0.6 tickets that require a pause, §0.7 planning note. Also read §1 findings, §2.0 status, §2.1 switch behaviour, §3 Definition of Done, and docs/governance/written-notes.md WN-213.

The single rule above all others: DOCUMENT_SIGNING_PROVIDER stays `doconchain` in every committed file. See §0.2.1.

FIRST — plan:
- Build the dependency sequence from each ticket's Dependencies line. A ticket may start only when all of its dependencies are implemented.
- §2's Build order and waves are authoritative — reconcile your computed order against them and flag any discrepancy.
- Show me the sequence and wait for my go-ahead before building.

Per ticket, in that order:
1. Read it fully: findings cited, user story, every Given/When/Then, in-scope vs out-of-scope, technical notes, Dependencies. Confirm dependencies are implemented — if not, STOP and tell me.
2. Implement with root-cause changes, not patches, following existing codebase conventions and architecture. Reuse the shared code named in §0.4 rather than reimplementing it. Respect module and schema ownership — no ticket rewrites another's data or columns.
3. Validate: unit tests as *.spec.ts beside the changed file; `pnpm typecheck` and `pnpm lint` clean for the touched area; jest green; backend logs clean. This ticket set is almost entirely backend — apply browser and accessibility validation only where a ticket actually touches UI (the quicksign/docusign-return pages), and there require a clean console and network tab, keyboard nav, focus, labelled inputs, visible errors, no horizontal overflow on mobile.
4. Prove EVERY acceptance criterion explicitly, plus the four obligations in §0.5. Verify both branches of any permission or capability gate, any ordering or failure branch, and any idempotency the ticket calls for.
5. Only when genuinely PASS — implemented, validated, every criterion proven, logs clean — commit locally:
     git add -A && git commit -m "<ticket-id>: <short summary>"
   Confirm no .env file is staged first. Do NOT push.
6. Log the result: PASS/PARTIAL/BLOCKED/FAIL, files changed, what was validated, findings closed, commit confirmation. Then next ticket.

RULES:
- "Investigated" is NOT "done." Done means implemented, validated, proven, and committed locally.
- Any error, warning, failed request or unhandled rejection from the touched area is a defect — root-cause it until clean.
- If a ticket fails validation, keep fixing THAT ticket. Never move on with a broken one.
- If blocked, STOP and document what is blocked, why, what is missing, and the exact next action. Then wait.
- Pause for my review before committing each ticket named in §0.6.
- Never push, never branch, never open a PR. Local commits only.

OUTPUT: the computed build sequence first; then a running per-ticket log; at the end, totals (completed/partial/blocked/failed), confirmation that shared code was reused not duplicated, and explicit confirmation that DOCUMENT_SIGNING_PROVIDER is still `doconchain` in every committed file.
