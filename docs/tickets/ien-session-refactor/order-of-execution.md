# IEN Session Refactor — Order Of Execution

Read `plan.md` first. Work one ticket at a time. After a ticket is verified, commit only that ticket's implementation with explicit paths, then rename that ticket file to `*-DONE.md` in a separate small commit or include the rename only if the branch convention requires it. Never stage unrelated unstaged work.

## Single-Agent Order

1. `frontend/ien-1-route-rename-and-redirect.md`
   - Establish `/ien-session` and preserve `/quicksign` as a redirect.
   - Commit: `feat: add ien session route`

2. `frontend/ien-2-ien-only-entry-and-copy.md`
   - Remove normal access to the standalone QuickSign wizard and update visible IEN copy.
   - Commit: `fix: make ien session route ien only`

3. `frontend/ien-3-merge-initiate-signing-into-continue.md`
   - Fold signing-project initiation into `Continue to send links`.
   - Commit: `fix: combine ien signing initiation with continue`

4. `frontend/ien-4-exit-to-appointments.md`
   - Make `Exit` clear session state and navigate to `/appointments`.
   - Commit: `fix: exit ien session to appointments`

5. `frontend/ien-5-update-return-paths-guided-tours-and-links.md`
   - Update DocuSign return paths, guided tours, dashboard links, robots, and helper path checks.
   - Commit: `fix: update ien session links and return paths`

6. `frontend/ien-6-verification-and-quicksign-copy-cleanup.md`
   - Add regression tests and remove remaining user-facing QuickSign copy in the IEN path.
   - Commit: `test: cover ien session refactor`

## Completion Rule

For each ticket:

1. Run `git status --short`.
2. Confirm which existing unstaged files are unrelated.
3. Implement only the current ticket.
4. Run the ticket's verification commands.
5. Stage explicit files only, for example:

```bash
git add apps/web/app/'(site)'/ien-session/page.tsx apps/web/app/'(site)'/quicksign/page.tsx
```

6. Commit the ticket.
7. Rename the completed ticket to `*-DONE.md` without touching other tickets.

