# PayMongo Quote Checkout Integration

Platform PayMongo Hosted Checkout for consultation / notarization quote settlement. Funds land in the **platform** PayMongo account (Quanby Solutions Inc.). ENP wallets / Connect payouts are not wired yet.

## Summary of what we built

### 1. Shared contracts / DB

- Added `"paymongo"` to `QuotePaymentChannel` and payment provider enums (`packages/contracts`, `packages/db`).
- Quotes can persist `quotePaymentChannel: "paymongo"`.

### 2. Env / config

| Variable | Purpose |
| -------- | ------- |
| `PAYMONGO_SECRET_KEY` | API secret (`sk_test_…` / `sk_live_…`) |
| `PAYMONGO_WEBHOOK_SECRET` | Webhook signature verification |
| `PAYMONGO_API_URL` | Optional; defaults to `https://api.paymongo.com` |

- Documented in `apps/backend/.env.example`
- Staging / QA uses **test** keys (`sk_test_…`)

### 3. PayMongo service layer

Location: `apps/backend/src/services/paymongo/`

| File | Role |
| ---- | ---- |
| `paymongo.client.ts` | Auth header, base URL, timeouts |
| `paymongo-checkout-session.ts` | Create Hosted Checkout (`payment_method_types: ["card"]`, PHP, success/cancel URLs) |
| `paymongo-payment-link.ts` | Payment link helper (earlier path; quotes use checkout) |
| `paymongo-webhook.ts` | Signature verify + event parse |
| `paymongo-retrieve-checkout.ts` | Retrieve session (rollback when webhook is late/missed) |
| `paymongo.service.ts` / `paymongo.module.ts` | NestJS wrapper |

### 4. Quote issuance

Location: `apps/backend/src/modules/v1/quote-paymongo/`

- On send quote with channel `paymongo` → create `payment_intents` (`provider: "paymongo"`, purpose `meeting_session`)
- Create Hosted Checkout → store `externalId` = `cs_…`, `checkoutUrl`, metadata (`paymongoCheckoutSessionId`, card brand label)
- Retry issue if checkout URL is missing
- **No AltPayNet 3% MDR** on PayMongo (`shouldIncludeMeetingProcessingFee` returns `false` for `paymongo`)
- Used from booking appointments and document-review quote send paths

### 5. Webhook settle

- Endpoint: `POST /api/v1/payments/paymongo/webhook`
- Controller: `payment-paymongo-webhook.controller.ts`
- Service: `payment-paymongo-webhook.service.ts`
- Accepted event types:
  - `checkout_session.payment.paid`
  - `link.payment.paid`
  - `payment.paid`
- Marks intent succeeded → confirms appointment / document-review side effects + realtime events

### 6. Status sync (paid-but-UI-stuck fix)

- `trySyncMeetingPaymentFromRemote` → `trySyncMeetingPaymentFromPaymongo`
- Poll / **Check payment status** / `?payment=return` retrieve the Hosted Checkout session and settle if already paid
- Covers delayed or missed webhooks

### 7. Frontend

| Piece | Behavior |
| ----- | -------- |
| Send-quote picker | **Credit / Debit Card (PayMongo)** with Visa / Mastercard / JCB marks |
| Client quote panel | Pay with card → PayMongo Hosted Checkout; auto-poll + Check status |
| Return URL | `/book-appointments?payment=return&appointmentId=…` |
| Brand UI | `paymongo-card-brands.tsx` |

**Current UI state:** PayMongo is **temporarily disabled** in the send-quote picker (`paymongoEnabled = false` in booking + document-review dialogs). The option stays visible but is not selectable (“Temporarily unavailable”). Set `paymongoEnabled = true` to re-enable.

## End-to-end flow (when enabled)

1. ENP selects PayMongo on send quote
2. Backend creates payment intent + Hosted Checkout session
3. Client opens checkout URL and pays by card
4. PayMongo webhook **or** retrieve sync marks intent `succeeded`
5. Booking / review quote confirms (`quote_sent` → `confirmed`)
6. Visible in:
   - PayMongo dashboard → **Payments** (use **Test mode** for `sk_test_…`)
   - QLegal → `/admin/payments` or `/accounting/payments`

## International clients

- Checkout is always **PHP**, card-only
- Foreign Visa/Mastercard can work if PayMongo has foreign cards enabled on the account
- Settlement stays in PHP; local rails (GCash / QR Ph) are not used for this channel

## Key paths

```
apps/backend/src/services/paymongo/
apps/backend/src/modules/v1/quote-paymongo/
apps/backend/src/modules/v1/payments/payment-paymongo-webhook.*
apps/web/features/appointments/components/quote-payment-channel-fields.tsx
apps/web/features/appointments/components/booking-quote-payment-panel.tsx
apps/web/features/appointments/components/paymongo-card-brands.tsx
docs/integrations/paymongo-quote-checkout.md
```

## Re-enable checklist

1. Set `paymongoEnabled = true` in:
   - `apps/web/features/appointments/components/send-booking-quote-dialog.tsx`
   - `apps/web/features/document-review/components/send-review-quote-dialog.tsx`
2. Confirm `PAYMONGO_SECRET_KEY` + `PAYMONGO_WEBHOOK_SECRET` on the target environment
3. Confirm PayMongo webhook URL points at `/api/v1/payments/paymongo/webhook` and includes `checkout_session.payment.paid`
`)
