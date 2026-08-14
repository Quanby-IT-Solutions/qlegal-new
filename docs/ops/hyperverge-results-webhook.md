# HyperVerge Results webhook (immediate approve/decline)

QLegal already exposes `POST /api/v1/onboarding/hyperverge/webhook`. When HyperVerge Cloud posts dashboard **manually approved** / **manually declined** outcomes here, the KYC row and user identity profile update immediately. The 5-minute reconcile cron remains a backstop.

## URLs

| Environment | Results webhook URL                                                                              |
| ----------- | ------------------------------------------------------------------------------------------------ |
| Local       | `https://<ngrok-host>/api/v1/onboarding/hyperverge/webhook` (tunnel Nest `PORT`, default `3080`) |
| Staging     | `https://stg-qlegal.quanbyai.com/api/v1/onboarding/hyperverge/webhook`                           |
| Production  | `https://qlegal.quanbyit.com/api/v1/onboarding/hyperverge/webhook`                               |

Signature: header `x-hyperverge-signature` (or `HYPERVERGE_WEBHOOK_SIGNATURE_HEADER`) = hex HMAC-SHA256 of the **raw** JSON body using `HYPERVERGE_WEBHOOK_SECRET`.

## Checklist

1. Generate a secret: `openssl rand -hex 32` (prefer one secret per environment).
2. Set `HYPERVERGE_WEBHOOK_SECRET` (and other `HYPERVERGE_*` vars) on the deploy host / SSM / ECS task env that feeds docker-compose.
3. In HyperVerge Cloud → Results webhook, set the **same** secret and the URL for that environment.
4. Redeploy so [`docker-compose.staging.yml`](../../docker-compose.staging.yml) / [`docker-compose.production.yml`](../../docker-compose.production.yml) inject the vars into the backend container.
5. Confirm backend boot no longer logs `HYPERVERGE_WEBHOOK_SECRET is unset`.
6. Smoke test: approve or decline a `needs_review` case in HyperVerge → QLegal KYC status and profile update without waiting for the cron.

## Local

```bash
# apps/backend/.env must include HYPERVERGE_WEBHOOK_SECRET
ngrok http 3080
```

Point HyperVerge Results webhook at the ngrok URL above. One HyperVerge app usually has a **single** webhook URL — retargeting to ngrok pauses staging/production events until you switch back. Prefer a separate HV app for local, or only retarget while testing.
