# HyperVerge Results webhook (KYC + liveness)

QLegal exposes `POST /api/v1/onboarding/hyperverge/webhook`. HyperVerge Cloud posts Results webhook events here for **both** onboarding KYC and hosted **liveness** transactions.

## Flow

1. **Webhook** arrives with `applicationStatus` (`auto_approved`, `auto_declined`, `needs_review`, `user_cancelled`, `error`, dashboard approve/decline, …).
2. We update `hyperverge_transactions` (`status`, `webhookReceivedAt`).
3. **KYC**: apply identity profile from status, then enrich via Logs when needed.
4. **Liveness**: after a finishing status (not intermediate / still in progress), call Output/Logs (`getWorkflowOutput`) and persist pass/fail on `daily_liveness_validations` or `liveness_validations`. Lobby `complete*` prefers a rich DB decision from the webhook path; if the webhook is late or missing, it may call Output/Logs as a fallback. That fallback is **rate-guarded**: per-`transactionId` cooldown (default 5s) and a process-wide Results RPM budget (default 80/min, under HV’s ~100 RPM).

## Subscribe to these events

In HyperVerge Cloud (or their webhook config API), subscribe at least:

| Event                         | Why                                                                                                           |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `FINISH_TRANSACTION_WEBHOOK`  | SDK / onboard link completed (`auto_approved`, `auto_declined`, `needs_review`, `user_cancelled`, `error`, …) |
| `MANUAL_REVIEW_STATUS_UPDATE` | Dashboard approve / decline after `needs_review`                                                              |

Skip deciding on `INTERMEDIATE_TRANSACTION_WEBHOOK` (`kyc_in_progress`) — audit / txn update only; no liveness pass/fail until a finishing event.

The **same URL** handles KYC and liveness. Production should still configure the Results webhook; `complete*` can fall back to Output if delivery is delayed.

## URLs

| Environment | Results webhook URL                                                                              |
| ----------- | ------------------------------------------------------------------------------------------------ |
| Local       | `https://<ngrok-host>/api/v1/onboarding/hyperverge/webhook` (tunnel Nest `PORT`, default `3080`) |
| Staging     | `https://stg-qlegal.quanbyai.com/api/v1/onboarding/hyperverge/webhook`                           |
| Production  | `https://qlegal.quanbyit.com/api/v1/onboarding/hyperverge/webhook`                               |

## Signature

We accept **either** scheme (OR) using `HYPERVERGE_WEBHOOK_SECRET`:

| Scheme                   | Header                                                              | Algorithm                                                                                    |
| ------------------------ | ------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| **Official (preferred)** | `x-hv-signature`                                                    | `HMAC-SHA256(secret, transactionId + "_" + canonicalJson)` — HyperVerge Results webhook docs |
| **Legacy**               | `x-hyperverge-signature` (or `HYPERVERGE_WEBHOOK_SIGNATURE_HEADER`) | hex `HMAC-SHA256(secret, rawBody)`                                                           |

Prefer aligning to the official scheme: create/rotate the signing secret with HyperVerge’s config API (`updateSecret: "yes"` on POST/PUT, or `fetchsecret: yes` on GET) and store that value in `HYPERVERGE_WEBHOOK_SECRET`. Legacy raw-body HMAC remains accepted so existing KYC subscriptions keep working during transition.

## Checklist

1. Prefer HV signing secret: `updateSecret` / `fetchsecret` on the Results webhook config API, or `openssl rand -hex 32` if still using legacy raw-body HMAC with a dashboard-configured secret.
2. Set `HYPERVERGE_WEBHOOK_SECRET` (and other `HYPERVERGE_*` vars) on the deploy host / SSM / ECS task env that feeds docker-compose.
3. In HyperVerge Cloud → Results webhook, set the URL for that environment, and events including `FINISH_TRANSACTION_WEBHOOK` + `MANUAL_REVIEW_STATUS_UPDATE`. Ensure the signing secret matches `HYPERVERGE_WEBHOOK_SECRET`.
4. Redeploy so [`docker-compose.staging.yml`](../../docker-compose.staging.yml) / [`docker-compose.production.yml`](../../docker-compose.production.yml) inject the vars into the backend container.
5. Confirm backend boot no longer logs `HYPERVERGE_WEBHOOK_SECRET is unset`.
6. Smoke test KYC: approve or decline a `needs_review` case in HyperVerge → QLegal KYC status and profile update without waiting for the cron.
7. Smoke test liveness: complete hosted liveness → webhook and/or Output fallback → daily/session row shows pass/fail → lobby callback leaves “Verifying…”.
8. Confirm staging delivers `x-hv-signature` (or legacy header still verifies).

## Local

```bash
# apps/backend/.env must include HYPERVERGE_WEBHOOK_SECRET
ngrok http 3080
```

Point HyperVerge Results webhook at the ngrok URL above when you want dashboard/manual events and webhook-driven enrich. **Liveness can still complete locally without a tunnel** via the `complete*` Output/Logs fallback (cooldown + RPM-capped under HV’s ~100 RPM); webhook remains preferred for KYC and for aligning with HV’s Results model. One HyperVerge app usually has a **single** webhook URL — retargeting to ngrok pauses staging/production events until you switch back. Prefer a separate HV app for local, or only retarget while testing.
