# Commission Hearing Decision — Order of Execution

Goal: after a hearing ends, the ENA can **grant** or **deny** the application; granting **issues an
electronic notarial commission** (SC certificate form, 2-year term). The post-hearing experience
redirects everyone to a new **"Notice of Hearing" outcome page** instead of the "Open hearing lobby"
link — exactly the user's ask:

> "after ending the hearing it should automatically redirect to a notice of hearing page where there
> are buttons for the opposition or the granting, instead of seeing open hearing lobby again even
> tho it already ended."

Reference rules: commission valid 2 years from Jan 1 of the commissioning year; if granted after
Jan 1 of the first year, the remaining period counts as one full year → **term end = Dec 31 of
(commissioningYear + 1)**. Certificate "substantially in" the SC form citing **A.M. No. 24-10-14-SC**.

## Tickets

### Backend
- [x] **B01** — `backend/B01-enp-commissions-table.DONE.md` — `enpCommissions` table + status enum (+ `decisionReason`)
- [x] **B02** — `backend/B02-commission-term-helper.DONE.md` — pure term-end-date helper + unit test
- [x] **B03** — `backend/B03-contracts-decision.DONE.md` — grant/deny/getCommission contracts + extend app schema
- [x] **B04** — `backend/B04-service-grant-deny.DONE.md` — grant (issue commission) / deny service + controller

### Frontend
- [x] **F01** — `frontend/F01-decision-hooks.DONE.md` — decision query + grant/deny mutations
- [x] **F02** — `frontend/F02-notice-page-route.DONE.md` — `/commission-hearings/[id]/notice` route + content shell
- [x] **F03** — `frontend/F03-decision-panel-dialogs.DONE.md` — ENA grant/deny panel + dialogs
- [x] **F04** — `frontend/F04-commission-certificate.DONE.md` — issued commission certificate component
- [x] **F05** — `frontend/F05-post-end-redirect.DONE.md` — redirect to notice on hearing end (kill lobby loop)
- [x] **F06** — `frontend/F06-ended-link-swaps.DONE.md` — swap "Open hearing lobby" → "View hearing outcome"
- [x] **F07** — `frontend/F07-admin-detail-decision.DONE.md` — admin detail decision panel + certificate

## Execute in order

Backend: B01 → B02 → B03 → B04 (B02 is independent, can run parallel).
Frontend: F01 → F02 → F03 → F04, then F05/F06/F07. F09-equivalent redirect (F05) needs the notice
route (F02). Each frontend ticket pairs with the backend contract (B03/B04).

## Execution Rule

After EACH ticket: `pnpm lint && pnpm typecheck`; ONE commit (only that ticket's files), subject
`feat(commission-hearing): ... [B01]`; rename to `.DONE.md` and tick the box.
Commit trailer: `Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>`
