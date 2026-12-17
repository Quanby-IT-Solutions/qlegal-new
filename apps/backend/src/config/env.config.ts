import { createEnv } from "@t3-oss/env-core"
import { z } from "zod"

import { isValidEnvelopeEncryptionKey } from "@/common/security/envelope-encryption"

/**
 * `proceed` degrades a long-term-validation step. `refuse` fails the seal.
 * Any other string, including `REFUSE` and `""`, fails validation. The
 * default applies only when the variable is unset.
 */
export const signingTsaOutagePolicySchema = z.enum(["proceed", "refuse"]).default("proceed")

/** Timestamp-authority request timeout. The default applies only when the variable is unset. */
export const signingTsaTimeoutMsSchema = z.coerce
	.number()
	.int()
	.positive()
	.max(60_000)
	.default(5_000)

/** Blank Compose values are unset. Never log the original string. */
const optionalEnvText = z.preprocess(
	value => (typeof value === "string" && value.trim() === "" ? undefined : value),
	z.string().optional()
)

/**
 * Type-safe environment variable validation for Backend API
 *
 * Validates at module load time (fail-fast). Access all env vars through this object.
 */
export const env = createEnv({
	server: {
		// Server
		NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
		PORT: z.coerce.number().int().positive().default(3000),
		CORS_ORIGINS: z.string(),
		/** Enables fail-closed safeguards for the disposable local load-test profile. */
		LOAD_TEST_MODE: z.enum(["true", "false"]).default("false"),
		/**
		 * Scheduled jobs: `all` | `core` (document/appointment lifecycle only) | `off`.
		 * Unset: `all` in production, `core` otherwise (see common/schedule/dev-cron-gate.ts).
		 */
		CRON_JOBS: z.enum(["all", "core", "off"]).optional(),

		/** Bearer token required on GET /metrics (EDG-2). Unset fails closed (401 on every scrape). */
		METRICS_SCRAPE_TOKEN: z.string().optional(),

		/** Sentry DSN for error reporting + tracing. Unset (or blank, via Compose) disables the SDK entirely. */
		SENTRY_DSN: z.preprocess(
			value => (typeof value === "string" && value.trim() === "" ? undefined : value),
			z.string().url().optional()
		),
		/** Sentry environment tag. Falls back to NODE_ENV when unset. */
		SENTRY_ENVIRONMENT: z.preprocess(
			value => (typeof value === "string" && value.trim() === "" ? undefined : value),
			z.enum(["development", "staging", "production"]).optional()
		),
		/** Fraction of requests traced to Sentry Performance (0 disables tracing; errors still report). */
		SENTRY_TRACES_SAMPLE_RATE: z.coerce.number().min(0).max(1).default(0.1),

		/** Public web app origin for links in emails (defaults to BETTER_AUTH_URL). */
		PUBLIC_APP_URL: z.string().url().optional(),
		/**
		 * Origin used for the reusable ENP client invite link (`/join/enp/{token}`).
		 * When unset, empty, or `null`, copied links use `PUBLIC_APP_URL` instead.
		 */
		NOTARIOPH_APP_URL: z.preprocess(value => {
			if (typeof value !== "string") return undefined
			const trimmed = value.trim()
			if (!trimmed || trimmed.toLowerCase() === "null") return undefined
			return trimmed
		}, z.string().url().optional()),
		/**
		 * Public HTTPS origin encoded in DocOnChain `quanby_url` (ENP Commission QR on the seal).
		 * Required when `PUBLIC_APP_URL` is localhost — DocOnChain cannot embed loopback URLs in QRs.
		 */
		DOCONCHAIN_COMMISSION_QR_PUBLIC_URL: z.string().url().optional(),

		/** Footer links used in transactional emails. Mirror the web app's values. */
		NEXT_PUBLIC_TERMS_URL: z.string().url().optional(),
		NEXT_PUBLIC_PRIVACY_URL: z.string().url().optional(),

		// Database
		DATABASE_URL: z.string(),
		/**
		 * Max clients per Nest process for the shared `pg` pool.
		 * Keep `replicas × DATABASE_POOL_MAX` well below Postgres `max_connections`.
		 */
		DATABASE_POOL_MAX: z.coerce.number().int().positive().default(5),
		/** Separate PostgreSQL for Electronic Notarial Book backup (ENB mirror). Optional in dev. */
		ENB_BACKUP_DATABASE_URL: z.string().optional(),

		/**
		 * Optional Redis URL for multi-instance scaling (rate limits, cron locks, Socket.IO).
		 * When unset, the backend uses process-local fallbacks (single-replica only).
		 * Empty string is treated as unset (Compose often injects `REDIS_URL=`).
		 */
		REDIS_URL: z.preprocess(
			value => (typeof value === "string" && value.trim() === "" ? undefined : value),
			z.string().url().optional()
		),

		// Authentication
		BETTER_AUTH_SECRET: z.string(),
		BETTER_AUTH_TRUSTED_ORIGINS: z.string(),
		/** Bearer token required for /api/v1/internal/health detailed operational health. */
		HEALTH_DETAIL_TOKEN: z.string().optional(),
		/**
		 * Operator bootstrap (ATH-1). Staging may set these; leave unset in true production.
		 * Empty string is treated as unset.
		 */
		DEV_ADMIN_PASSWORD: z.preprocess(
			value => (typeof value === "string" && value.trim() === "" ? undefined : value),
			z.string().min(8).optional()
		),
		DEV_SUPER_ADMIN_PASSWORD: z.preprocess(
			value => (typeof value === "string" && value.trim() === "" ? undefined : value),
			z.string().min(8).optional()
		),
		DEV_WAREHOUSE_PASSWORD: z.preprocess(
			value => (typeof value === "string" && value.trim() === "" ? undefined : value),
			z.string().min(8).optional()
		),
		DEV_ACCOUNTING_PASSWORD: z.preprocess(
			value => (typeof value === "string" && value.trim() === "" ? undefined : value),
			z.string().min(8).optional()
		),
		DEV_SALES_PASSWORD: z.preprocess(
			value => (typeof value === "string" && value.trim() === "" ? undefined : value),
			z.string().min(8).optional()
		),

		// OAuth (optional)
		GOOGLE_CLIENT_ID: z.string().optional(),
		GOOGLE_CLIENT_SECRET: z.string().optional(),
		/** Optional override; defaults to the public app origin plus the Calendar callback path. */
		GOOGLE_CALENDAR_REDIRECT_URI: z.preprocess(
			value => (typeof value === "string" && value.trim() === "" ? undefined : value),
			z.string().url().optional()
		),

		// S3-compatible object storage (AWS S3, Supabase Storage, MinIO, etc.).
		// Credentials alone enable the S3 adapter; S3_ENDPOINT is only needed for non-AWS providers.
		S3_ENDPOINT: z.string().url().optional(),
		S3_REGION: z.string().optional(),
		S3_ACCESS_KEY_ID: z.string().optional(),
		S3_SECRET_ACCESS_KEY: z.string().optional(),
		S3_FORCE_PATH_STYLE: z.enum(["true", "false"]).optional(),
		/**
		 * Optional single physical bucket for AWS. When set, logical buckets
		 * (`qlegal-documents`, `qlegal-kyc`, `qlegal-sessions`) are stored as key prefixes
		 * inside this one bucket.
		 */
		S3_BUCKET_NAME: z.string().optional(),
		/**
		 * Object key for the landing-page product demo MP4 inside `S3_BUCKET_NAME`
		 * (not under a logical bucket prefix). Served via a short-lived signed URL.
		 */
		HOME_DEMO_VIDEO_S3_KEY: z.string().min(1).default("assets/Qlegal Onboarding.mp4"),
		/**
		 * Optional override for the local disk file-storage root directory used in dev
		 * when no S3 credentials are configured. Defaults to `<backend cwd>/.local-storage`.
		 */
		LOCAL_FILE_STORAGE_DIR: z.string().optional(),
		/**
		 * Origin browsers use to fetch local-disk objects (`http://127.0.0.1:3080`).
		 * Disk `getSignedGetUrl` builds `BACKEND_PUBLIC_URL/api/v1/files/local-object?token=…`.
		 * Unset outside production falls back to `http://127.0.0.1:$PORT`.
		 */
		BACKEND_PUBLIC_URL: z.preprocess(
			value => (typeof value === "string" && value.trim() === "" ? undefined : value),
			z.string().url().optional()
		),
		/**
		 * HMAC key for local-disk signed GET tokens. Never log it.
		 * The dev-only default applies only when the raw `process.env.NODE_ENV` is
		 * exactly `development`. The parsed default of `development` does not count.
		 * Unset, blank, test, production, and staging fail closed.
		 */
		LOCAL_DISK_SIGNING_SECRET: optionalEnvText,

		/**
		 * Gotenberg's base URL, e.g. `http://127.0.0.1:3702` (VD-28). Optional: without it,
		 * uploads and DOCX exports use the existing in-process conversion.
		 */
		GOTENBERG_URL: z.preprocess(
			value => (typeof value === "string" && value.trim() === "" ? undefined : value),
			z.string().url().optional()
		),
		/** Time one Gotenberg conversion may take, in ms (VD-28). */
		GOTENBERG_TIMEOUT_MS: z.coerce.number().int().positive().default(60_000),

		/** ClamAV daemon used exclusively by the file-scan worker. */
		CLAMAV_HOST: z.string().min(1).default("clamav"),
		CLAMAV_PORT: z.coerce.number().int().positive().default(3310),
		CLAMAV_TIMEOUT_MS: z.coerce.number().int().positive().default(120_000),
		/** Receives a security alert when a file scan exhausts all retries. */
		FILE_SCAN_OPERATOR_EMAIL: z.string().email().optional(),
		/** Notarial Request (CTC) copies for Quanby, comma-separated. Default: chrisma@ + accounting@quanbyit.com. */
		NOTARIAL_REQUEST_QUANBY_EMAILS: z.string().optional(),

		// Hyperverge (identity / KYC). Optional: without app id+key the start endpoint still creates DB rows but returns a null sdkToken for local-only flows.
		HYPERVERGE_APP_ID: z.string().optional(),
		HYPERVERGE_APP_KEY: z.string().optional(),
		/** IDV host for `/v2/auth/token` (e.g. https://sgp.idv.hyperverge.co for PH). If unset or not an idv host, primary defaults to Singapore IDV. */
		HYPERVERGE_API_URL: z.string().url().optional(),
		HYPERVERGE_AUTH_BASE_URL: z.string().url().optional(),
		HYPERVERGE_WORKFLOW_ID: z.string().optional(),
		/** Liveness + Face Authentication against the dedupe-enrolled onboarding record (e.g. workflow_liveness_faceauth). */
		HYPERVERGE_FACEAUTH_WORKFLOW_ID: z.string().optional(),
		/** Workflow input key carrying the enrolled UID for face authentication. */
		HYPERVERGE_FACEAUTH_UID_INPUT_KEY: z.string().optional(),
		/** Face-auth mismatches in one Manila day before identity resets and full KYC is required. */
		HYPERVERGE_FACEAUTH_MAX_DAILY_FAILURES: z.coerce.number().int().positive().default(3),
		HYPERVERGE_WEB_SDK_VERSION: z.string().optional(),
		/** HMAC secret matching HyperVerge Cloud Results webhook (`updateSecret` / `fetchsecret`). Required for POST /api/v1/onboarding/hyperverge/webhook. */
		HYPERVERGE_WEBHOOK_SECRET: z.string().optional(),
		/** Legacy header for raw-body HMAC; official HyperVerge header `x-hv-signature` is always accepted. */
		HYPERVERGE_WEBHOOK_SIGNATURE_HEADER: z.string().optional(),
		/**
		 * Quanby Hyper Bot receives a copy of each decided HyperVerge KYC result.
		 * Blank or unset disables forwarding. A non-HTTPS URL is ignored at send time.
		 */
		HYPERBOT_FORWARD_URL: z.preprocess(
			value => (typeof value === "string" && value.trim() === "" ? undefined : value),
			z.string().url().optional()
		),
		/** Bearer secret for Hyper Bot. Never log it. Blank or unset disables forwarding. */
		HYPERBOT_WEBHOOK_SECRET: optionalEnvText,
		/**
		 * Optional: Hyper Bot relay alerts (gave up, 401/403, stale backlog, nothing forwarded) are
		 * POSTed here, signed like the analytics ingest webhook. Alerts are always logged at error
		 * level with the tag HYPERBOT_RELAY_ALERT either way.
		 */
		HYPERBOT_RELAY_ALERT_URL: z.preprocess(
			value => (typeof value === "string" && value.trim() === "" ? undefined : value),
			z.string().url().optional()
		),
		/** HMAC secret for HYPERBOT_RELAY_ALERT_URL; defaults to NOTARIO_ANALYTICS_WEBHOOK_SECRET. */
		HYPERBOT_RELAY_ALERT_SECRET: optionalEnvText,
		/** How far back the Hyper Bot reconcile sweep looks for decisions with no forward (hours). */
		HYPERBOT_FORWARD_SWEEP_LOOKBACK_HOURS: z.coerce.number().int().positive().default(6),
		/** Alert when KYC decisions happened but nothing was forwarded for this many hours. */
		HYPERBOT_FORWARD_STALE_HOURS: z.coerce.number().int().positive().default(6),
		/**
		 * Max HyperVerge Results-family HTTP calls (`/v1/output` + `link-kyc/results`) per process per minute.
		 * Default 80 leaves headroom under HV’s ~100 RPM.
		 */
		HYPERVERGE_RESULTS_MAX_RPM: z.coerce.number().int().positive().default(80),

		/**
		 * Identity (KYC) provider. "hyperverge" (default) uses the HyperVerge Web SDK. "inhouse" sends
		 * profile KYC to Quanby's own eKYC (qkyc) at QKYC_URL with the shared secret QKYC_API_KEY.
		 */
		KYC_PROVIDER: z.preprocess(
			value => (typeof value === "string" && value.trim() === "" ? undefined : value),
			z.enum(["hyperverge", "inhouse"]).default("hyperverge")
		),
		/** qkyc gateway base URL (HTTPS), e.g. https://host/qkyc-stg2. Used only when KYC_PROVIDER=inhouse. */
		QKYC_URL: z.preprocess(
			value => (typeof value === "string" && value.trim() === "" ? undefined : value),
			z.string().url().optional()
		),
		/** Shared secret sent to qkyc as X-API-Key. Never log it. */
		QKYC_API_KEY: optionalEnvText,
		QKYC_TIMEOUT_MS: z.coerce.number().int().positive().default(120000),
		/**
		 * Bearer token for the in-house eKYC review API used by Hyper Q
		 * (/api/v1/inhouse-kyc/review-api/*). Unset = the bot API is off; admins still use the admin UI.
		 */
		QKYC_REVIEW_API_TOKEN: optionalEnvText,
		/** "Continue on your phone" link lifetime (minutes). */
		QKYC_PHONE_HANDOFF_TTL_MIN: z.coerce.number().int().positive().max(60).default(15),

		/** HMAC-SHA256 hex of raw body; payment gateway webhook must match */
		PAYMENT_WEBHOOK_SECRET: z.string().optional(),

		/**
		 * Shared secret with billing.notario.ph for invoice webhooks
		 * (`POST /api/v1/webhooks/notario-billing`, header `x-notario-billing-signature`).
		 */
		NOTARIO_BILLING_WEBHOOK_SECRET: z.preprocess(
			value => (typeof value === "string" && value.trim() === "" ? undefined : value),
			z.string().optional()
		),
		/** Billing API base for payment reports, e.g. https://billing.notario.ph/api/v1 */
		NOTARIO_BILLING_API_BASE_URL: z.preprocess(
			value => (typeof value === "string" && value.trim() === "" ? undefined : value),
			z.string().url().optional()
		),
		/** API key / bearer for `POST {NOTARIO_BILLING_API_BASE_URL}/payments`. */
		NOTARIO_BILLING_API_KEY: z.preprocess(
			value => (typeof value === "string" && value.trim() === "" ? undefined : value),
			z.string().optional()
		),

		/** HitPay (QRPH meeting payments). Sandbox: https://api.sandbox.hit-pay.com */
		HITPAY_API_KEY: z.string().optional(),
		HITPAY_API_URL: z.string().url().optional(),
		/** HMAC-SHA256 of raw JSON body; Hitpay-Signature header on webhooks */
		HITPAY_WEBHOOK_SALT: z.string().optional(),

		/**
		 * PayMongo (platform merchant account for quote/consultation checkout).
		 * Dashboard: https://dashboard.paymongo.com — use sk_test_… locally.
		 * Webhook URL: https://<api-host>/api/v1/payments/paymongo/webhook
		 * Events: link.payment.paid
		 * ENP connected wallets / payouts are not wired yet — funds settle to the platform account.
		 */
		PAYMONGO_SECRET_KEY: z.string().optional(),
		PAYMONGO_WEBHOOK_SECRET: z.string().optional(),
		PAYMONGO_API_URL: z.string().url().optional(),
		/**
		 * Optional public HTTPS URL registered on each linked ENP child account for payment webhooks.
		 * Defaults to BACKEND_PUBLIC_URL + /api/v1/payments/paymongo/webhook when that is https.
		 */
		PAYMONGO_WEBHOOK_URL: z.string().url().optional(),

		/**
		 * Web Push (closed-tab QChat notifications). All three must be set, or push stays off.
		 * Generate once with `npx web-push generate-vapid-keys`; the web app needs the same public key
		 * as NEXT_PUBLIC_VAPID_PUBLIC_KEY. VAPID_SUBJECT is a contact URL, e.g. mailto:support@…
		 */
		VAPID_PUBLIC_KEY: optionalEnvText,
		VAPID_PRIVATE_KEY: optionalEnvText,
		VAPID_SUBJECT: optionalEnvText,

		/** @deprecated Unused — meeting convenience fee is no longer charged (kept for env compatibility). */
		MEETING_CONVENIENCE_FEE_BPS: z.coerce.number().int().nonnegative().default(0),
		/** VAT on notarial + platform (Qredit ₱) + processing (basis points; 1200 = 12%). */
		MEETING_VAT_BPS: z.coerce.number().int().nonnegative().default(1200),
		/** AltPayNet QR Ph MDR flat pass-through (PHP per transaction; proposal: ₱15 @ T+3). */
		MEETING_QRPH_MDR_FLAT_PHP: z.coerce.number().int().nonnegative().default(15),
		/** AltPayNet PESONET MDR flat pass-through (PHP per transaction; proposal: ₱120 @ T+3). */
		MEETING_PESONET_MDR_FLAT_PHP: z.coerce.number().int().nonnegative().default(120),

		/** Meeting session payments: hitpay (sandbox dev) or tlpe (AltPayNet production). */
		MEETING_PAYMENT_PROVIDER: z.enum(["hitpay", "tlpe"]).default("tlpe"),

		/**
		 * When `true` and NODE_ENV is `development`, skip real AltPayNet charges for:
		 * - REN in-session / booking-quote meeting payments
		 * - ENP token purchases (instant credit, no TLPE checkout)
		 * Local testing only.
		 */
		MEETING_PAYMENT_DEV_SKIP: z.enum(["true", "false"]).optional(),

		/** Certified true copy fee in PHP before convenience/VAT (online payments via AltPayNet). */
		CTC_FEE_PHP: z.coerce.number().int().positive().default(150),

		/** Visa Click to Pay (EMV SRC). Sandbox: https://sandbox.api.visa.com */
		VISA_SRC_ENABLED: z.enum(["true", "false"]).default("false"),
		VISA_SRC_API_KEY: z.string().optional(),
		VISA_SRC_SHARED_SECRET: z.string().optional(),
		VISA_SRC_BASE_URL: z.string().url().optional(),
		VISA_SRC_CLIENT_ID: z.string().optional(),
		VISA_SRC_DPA_ID: z.string().optional(),
		VISA_SRC_ACQUIRER_MERCHANT_ID: z.string().optional(),
		VISA_SRC_ACQUIRER_BIN: z.string().optional(),
		/** Directory containing Visa VDC sandbox asset key .txt files (gitignored). */
		VISA_SRC_SANDBOX_KEYS_DIR: z.string().optional(),
		VISA_SRC_SANDBOX_PAN_ENCRYPTION_KEY_PATH: z.string().optional(),
		VISA_SRC_SANDBOX_PAYLOAD_DECRYPTION_KEY_PATH: z.string().optional(),
		VISA_SRC_SANDBOX_PAYLOAD_SIGNING_KEY_PATH: z.string().optional(),
		/** When true in development, stub Visa SRC identity/checkout/acquirer without live credentials. */
		VISA_SRC_DEV_SIMULATE_AUTH: z.enum(["true", "false"]).optional(),

		/** AltPayNet TLPE (Easy Payment Link). Test: https://test-api.tlpe.io */
		TLPE_AUTHORIZATION: z.string().optional(),
		TLPE_SECRET: z.string().optional(),
		TLPE_API_URL: z.string().url().optional(),

		/**
		 * Billeroo Voucher API (test: https://test-edc-api.billeroo.com).
		 * When URL + AUTHORIZATION are set, ENP Qredit purchase calls
		 * PUT /voucher/company + POST /voucher/purchase-request and skips TLPE checkout;
		 * the ENP pays via the invoice Billeroo emails them.
		 * Qredit credit is driven by the inbound generate webhook (not confirm-payment).
		 * Voucher fee reuses TOKEN_PHP_PER_TOKEN (₱50); company codes are per ENP.
		 */
		BILLEROO_VOUCHER_API_URL: z.string().url().optional(),
		BILLEROO_VOUCHER_AUTHORIZATION: z.string().optional(),
		/**
		 * Optional shared secret for inbound Billeroo generate/redeem webhooks.
		 * When set, requests must send matching `Authorization` header.
		 */
		BILLEROO_VOUCHER_WEBHOOK_AUTHORIZATION: z.string().optional(),
		/**
		 * When true, syncWalletWithBilleroo may rewrite purchased/available balances from
		 * Billeroo voucher counts. Default false — platform no longer uses Billeroo for
		 * Qredit inventory; leaving sync on wiped local free (bonus) Qredits.
		 */
		BILLEROO_WALLET_SYNC_ENABLED: z.enum(["true", "false"]).default("false"),
		/** Manila calendar day of the month a postpaid statement is due (issue month; late issues roll forward). */
		POSTPAID_DUE_DAY_OF_MONTH: z.coerce.number().int().min(1).max(28).default(10),
		/** Days before `dueAt` the "statement due soon" reminder is sent. */
		POSTPAID_REMINDER_DAYS_BEFORE_DUE: z.coerce.number().int().nonnegative().default(3),
		/**
		 * When true, email ENPs on monthly Qredit statement issue / reminder / overdue / settled.
		 * Default false — billing still runs; only the transactional emails are skipped.
		 */
		POSTPAID_STATEMENT_EMAILS_ENABLED: z.enum(["true", "false"]).default("false"),
		/**
		 * Comma-separated firm `sub_org` UUIDs that never get monthly firm postpaid statements.
		 * Unbilled firm-workspace usage for these firms is forgiven on the statement cron instead.
		 * Example (Quanby Solutions Inc. on qsign-prod): `2d68cafe-a898-4ed3-bd1b-bdeff42320b4`
		 */
		POSTPAID_BILLING_EXEMPT_FIRM_SUB_ORG_IDS: z.string().optional().default(""),
		/**
		 * e-Snapped Public Integration API (test: https://test-api.e-snapped.com).
		 * Quanby is the single integrator merchant. When ESNAPPED_ENABLED=true and credentials
		 * are set, ENP quotes are billed through an emailed e-Snapped e-invoice instead of the
		 * client wallet. HMAC secret is issued by AltPayNet.
		 */
		ESNAPPED_ENABLED: z.enum(["true", "false"]).optional(),
		ESNAPPED_API_URL: z.string().url().optional(),
		ESNAPPED_USERNAME: z.string().optional(),
		ESNAPPED_PASSWORD: z.string().optional(),
		ESNAPPED_HMAC_SECRET: z.string().optional(),
		/** Days after issue for the invoice due date (minimum tomorrow). Default 3. */
		ESNAPPED_INVOICE_DUE_DAYS: z.coerce.number().int().min(1).max(90).optional(),
		/**
		 * Checkout JWT alg. Default HS256 (required for current AltPayNet live + test merchants).
		 * Set RS256 only if AltPayNet confirms RSA verification for this merchant.
		 */
		TLPE_JWT_ALGORITHM: z.enum(["HS256", "RS256"]).optional(),
		/** Dynamic Easy Payment Link URL from AltPayNet (required for TLPE meeting/CTC payments). */
		TLPE_PAYMENT_LINK_URL: z.string().url().optional(),
		/** Optional payment option code from GET /options (e.g. QRPH brand JWT) */
		TLPE_PAYMENT_OPTION_CODE: z.string().optional(),
		/** Optional redirect after payment on hosted link */
		TLPE_CALLBACK_URL: z.string().url().optional(),
		/** When true, mark payments refunded locally if TLPE reversal/refund APIs fail (dev only). */
		TLPE_REFUND_DEV_FALLBACK: z.enum(["true", "false"]).default("false"),
		/** Optional Resend transactional email */
		RESEND_API_KEY: z.string().optional(),
		RESEND_FROM_EMAIL: z.string().min(3).optional(),

		/** Gmail / SMTP (used when RESEND_API_KEY is unset) */
		EMAIL_HOST: z.string().optional(),
		EMAIL_PORT: z.coerce.number().int().positive().optional(),
		EMAIL_USER: z.string().optional(),
		EMAIL_PASS: z.string().optional(),
		/** Alias used in some .env files */
		EMAIL_PASSWORD: z.string().optional(),
		EMAIL_FROM: z.string().optional(),
		EMAIL_FROM_NAME: z.string().optional(),

		/** Minutes before scheduled_at when a confirmed appointment becomes joinable (E4) */
		APPOINTMENT_SESSION_LEAD_MINUTES: z.coerce
			.number()
			.int()
			.min(0)
			.max(24 * 60)
			.default(15),

		/**
		 * Minutes after a meeting starts (`session_rooms.started_at`) before the ENP
		 * may cancel as client no-show (fee from held session payment).
		 */
		CLIENT_NO_SHOW_GRACE_MINUTES: z.coerce
			.number()
			.int()
			.min(1)
			.max(24 * 60)
			.default(15),

		/**
		 * Minutes after a meeting starts (`session_rooms.started_at`) before the client
		 * may cancel as ENP no-show (full refund to client wallet).
		 */
		ENP_NO_SHOW_GRACE_MINUTES: z.coerce
			.number()
			.int()
			.min(1)
			.max(24 * 60)
			.default(15),

		/** LiveKit (E5). Optional in CI/local; join-token returns SERVICE_UNAVAILABLE when unset. */
		LIVEKIT_URL: z.string().url().optional(),
		LIVEKIT_API_KEY: z.string().optional(),
		LIVEKIT_API_SECRET: z.string().optional(),
		/** Optional LiveKit Egress S3 override. Defaults to S3_* settings and qlegal-sessions bucket. */
		LIVEKIT_EGRESS_S3_BUCKET: z.string().optional(),
		LIVEKIT_EGRESS_S3_REGION: z.string().optional(),
		LIVEKIT_EGRESS_S3_ENDPOINT: z.string().url().optional(),
		LIVEKIT_EGRESS_S3_ACCESS_KEY_ID: z.string().optional(),
		LIVEKIT_EGRESS_S3_SECRET_ACCESS_KEY: z.string().optional(),
		LIVEKIT_EGRESS_S3_FORCE_PATH_STYLE: z.enum(["true", "false"]).optional(),
		LIVEKIT_EGRESS_S3_PREFIX: z.string().optional(),

		/** LiveKit metering — PHP rates (Ship overage @ ~₱58/USD). Snapshotted per session on finalize. */
		LIVEKIT_WEBRTC_PHP_PER_MIN: z.coerce.number().nonnegative().default(0.029),
		LIVEKIT_EGRESS_TRANSCODE_PHP_PER_MIN: z.coerce.number().nonnegative().default(1.16),
		LIVEKIT_BANDWIDTH_PHP_PER_GB: z.coerce.number().nonnegative().default(6.96),
		/** Conservative default when bandwidth is not measured (recorded REN session). */
		LIVEKIT_DEFAULT_BANDWIDTH_GB_PER_SESSION: z.coerce.number().nonnegative().default(3),

		/**
		 * When `true` and NODE_ENV is `development`, skip ENP/client identity gates before joining LiveKit (local only).
		 * Also treats session liveness as verified in lobby UI / presence / join for every appointment.
		 * Does not bypass auth; never enable in staging/production traffic.
		 */
		SESSION_DEV_RELAX_IDENTITY: z.enum(["true", "false"]).optional(),

		/**
		 * When `true` and NODE_ENV is `development`, skip the *client* Hyperverge success requirement before joining.
		 * ENP identity checks remain enforced.
		 * Only intended for local testing.
		 */
		SESSION_DEV_RELAX_CLIENT_HYPERVERGE: z.enum(["true", "false"]).optional(),

		/**
		 * Comma-separated emails that skip session liveness in development (lobby UI, presence, join)
		 * without requiring per-appointment `liveness_validations` rows. Ignored unless NODE_ENV=development.
		 * Prefer SESSION_DEV_RELAX_IDENTITY=true for a global local bypass.
		 */
		SESSION_DEV_LIVENESS_BYPASS_EMAILS: z.string().optional(),

		/**
		 * Document e-sign vendor for IEN **live** (not pre-signed) QuickSign / meeting signing.
		 * Pre-signed flows always stay on DocOnChain regardless of this flag.
		 */
		DOCUMENT_SIGNING_PROVIDER: z.enum(["docusign", "doconchain", "qsign"]).default("doconchain"),

		/** Named trust-anchor bundle shipped with @repo/signing, for example quanby-signing-ca. */
		SIGNING_TRUST_ANCHORS_BUNDLE: optionalEnvText,
		/** Extra PEM trust anchors merged after the bundle. Placeholders only in .env.example. */
		SIGNING_TRUST_ANCHORS_PEM: optionalEnvText,
		/**
		 * Non-production organization seal, base64 PKCS#12.
		 * Refused when NODE_ENV=production. Use the encrypted seal material there.
		 */
		SIGNING_SEAL_P12_BASE64: optionalEnvText,
		SIGNING_SEAL_PASSPHRASE: optionalEnvText,
		/** AES-256 key-encryption key, base64, for the encrypted organization seal. */
		SIGNING_SEAL_KEK: optionalEnvText,
		SIGNING_SEAL_CERTIFICATE_PEM: optionalEnvText,
		/** Optional PEM intermediates for the encrypted organization seal. */
		SIGNING_SEAL_CHAIN_PEM: optionalEnvText,
		/** AES-256-GCM wrapped PKCS#8, base64, produced by wrapPkcs8. */
		SIGNING_SEAL_ENCRYPTED_PRIVATE_KEY: optionalEnvText,

		/**
		 * Quanby Signing CA material for managed ENP custody (qsign). All four
		 * plus SIGNING_ENP_CUSTODY_KEK must be set for the platform to issue and
		 * hold ENP signing certificates; otherwise completion falls back to the
		 * uploaded-.p12 path. PEM text, not paths — from ca:init output.
		 */
		SIGNING_CA_ISSUING_CERT_PEM: optionalEnvText,
		SIGNING_CA_ROOT_CERT_PEM: optionalEnvText,
		/** Encrypted issuing-CA private key PEM (AES-256, as written by ca:init). */
		SIGNING_CA_ISSUING_KEY_PEM: optionalEnvText,
		SIGNING_CA_KEY_PASSPHRASE: optionalEnvText,
		/** AES-256 key-encryption key, base64 32 bytes, wrapping custodied ENP keys. */
		SIGNING_ENP_CUSTODY_KEK: optionalEnvText,

		/**
		 * RFC 3161 timestamp authority for PAdES long-term signatures.
		 *
		 * Unset is the shipped default and keeps notarized packages at PAdES
		 * B-B, exactly as before: the signing time is the server clock. Set it
		 * and each signature gets a timestamp from this authority (B-T), the
		 * certificate chain and CRL are embedded (B-LT), and the package is
		 * sealed with a document timestamp (B-LTA) — so the signature stays
		 * verifiable after the ENP's certificate expires.
		 *
		 * Only the SHA-256 digest of a signature is sent, never the document.
		 */
		SIGNING_TSA_URL: z.string().url().optional(),
		/**
		 * Per-request timeout, ms. Deliberately short: these calls run inside the
		 * signing transaction, which holds the ceremony lock, and the seal has its
		 * own cap (QSIGN_SEAL_TIMEOUT_MS, 120s). The first failure stops the
		 * remaining attempts, so an outage costs one timeout, not three.
		 */
		SIGNING_TSA_TIMEOUT_MS: signingTsaTimeoutMsSchema,
		/**
		 * What an unreachable authority means.
		 *
		 * `proceed` (the default) keeps the notarial act and records the PAdES
		 * level actually reached (B-B, B-T, or B-LT). The document is already
		 * signed by the time a timestamp is attempted.
		 *
		 * `refuse`, only when set explicitly, fails the seal. A TSA, CRL, DSS,
		 * or document-timestamp failure rolls the signing transaction back.
		 *
		 * The process accepts only `proceed` and `refuse`. `REFUSE`, a blank
		 * value, and any other string fail validation at boot. The default
		 * applies when the variable is unset.
		 */
		SIGNING_TSA_OUTAGE_POLICY: signingTsaOutagePolicySchema,

		/** DocuSign eSignature JWT Grant — required when DOCUMENT_SIGNING_PROVIDER=docusign. */
		DOCUSIGN_INTEGRATION_KEY: z.string().optional(),
		DOCUSIGN_USER_ID: z.string().optional(),
		DOCUSIGN_ACCOUNT_ID: z.string().optional(),
		/** OAuth host only: account-d.docusign.com (demo) or account.docusign.com (prod). */
		DOCUSIGN_OAUTH_BASE_PATH: z.string().default("account-d.docusign.com"),
		DOCUSIGN_PRIVATE_KEY_PATH: z.string().optional(),
		/** PEM with `\n` newlines when not using DOCUSIGN_PRIVATE_KEY_PATH. */
		DOCUSIGN_PRIVATE_KEY: z.string().optional(),
		DOCUSIGN_EMBEDDED_RETURN_URL: z.string().url().optional(),

		/** DOCONCHAIN (E6). Optional: QuickSign uses mock DC UUIDs and skips HTTP when unset. */
		DOCONCHAIN_API_URL: z.string().url().optional(),
		DOCONCHAIN_APP_URL: z.string().url().optional(),
		DOCONCHAIN_CLIENT_KEY: z.string().optional(),
		DOCONCHAIN_CLIENT_SECRET: z.string().optional(),
		/** Fallback org email when ENP email is not registered in DC (matches legacy). */
		DOCONCHAIN_ORG_EMAIL: z.string().email().optional(),
		/** Legacy alias for DOCONCHAIN_ORG_EMAIL (many .env files use this name). */
		DOCONCHAIN_EMAIL: z.string().email().optional(),
		/** Organization ID used for automatic member join after registration. */
		DOCONCHAIN_ORGANIZATION_ID: z.string().optional(),
		/**
		 * Parent org invite code for `POST /api/v2/auth/verify?user_type=ENTERPRISE_API`.
		 * Used to confirm a persisted Bearer is still valid before reuse (avoid remint churn).
		 */
		DOCONCHAIN_ORG_INVITE_CODE: z.string().optional(),
		/** DocOnChain parent organization UUID (used when matching GET /organizations). */
		DOCONCHAIN_ORGANIZATION_UUID: z.preprocess(
			val => (typeof val === "string" && val.trim() === "" ? undefined : val),
			z.string().min(6).optional()
		),
		/** Role to assign when auto-joining users into the Doconchain organization. */
		DOCONCHAIN_ORGANIZATION_MEMBER_ROLE: z.string().optional(),
		/** Static bearer override (staging / local). */
		DOCONCHAIN_API_TOKEN: z.string().optional(),
		/**
		 * Shared secret for verifying inbound DocOnChain webhooks (`X-Doconchain-Signature`).
		 * Required for `POST /api/v1/doconchain/webhook`; unset rejects every delivery.
		 */
		DOCONCHAIN_WEBHOOK_SECRET: z.string().optional(),
		/** How `X-Doconchain-Signature` is computed: `body` | `timestamp_dot_body` | `auto` (try both). */
		DOCONCHAIN_WEBHOOK_SIGNING_MODE: z.preprocess(
			val => (typeof val === "string" && val.trim() === "" ? undefined : val),
			z.enum(["body", "timestamp_dot_body", "auto"]).optional()
		),
		/** Override signature header name (default `x-doconchain-signature`). */
		DOCONCHAIN_WEBHOOK_SIGNATURE_HEADER: z.string().optional(),
		/** Optional password for completed signed PDFs on `POST /api/v2/projects` (`document_password`). */
		DOCONCHAIN_DOCUMENT_PASSWORD: z.string().optional(),
		/**
		 * Debug-only: when `true`, logs DocOnChain Bearer tokens + created project UUIDs to the backend terminal so you can
		 * copy/paste into the DocOnChain portal. NEVER enable in shared environments.
		 */
		DOCONCHAIN_LOG_SENSITIVE: z.enum(["true", "false"]).optional(),
		/** When `true`, logs verbose DocOnChain vault scan / retry diagnostics (default: quiet). */
		DOCONCHAIN_VERBOSE_LOGS: z.enum(["true", "false"]).optional(),
		/**
		 * When `true`, DocOnChain adapter `getAccessToken` ignores `DOCONCHAIN_API_TOKEN` and always uses
		 * `POST …/api/v2/generate/token` with the ENP's sub-org client key/secret when they belong to a
		 * DocOnChain-linked firm, otherwise **main org** `DOCONCHAIN_CLIENT_KEY` / `DOCONCHAIN_CLIENT_SECRET` + email
		 * (ENP / org fallback). Use when a static token is present in `.env` but vault/detail returns 401 for the wrong DC user.
		 */
		DOCONCHAIN_FORCE_GENERATED_TOKEN: z.enum(["true", "false"]).optional(),
		/**
		 * When `true` and NODE_ENV is `development`, use mock DC tokens/project UUIDs if
		 * `/api/v2/generate/token` fails (e.g. DocOnChain staging Redis MISCONF). Plot/sign still need a healthy DC.
		 */
		DOCONCHAIN_DEV_MOCK_ON_FAILURE: z.enum(["true", "false"]).optional(),
		/**
		 * Optional override for DOC Verify `user_uuid`. Normally resolved automatically via
		 * `GET /api/v2/my/profile` (`data.uuid`) using the same Bearer token as verification.
		 * Not the same as DOCONCHAIN_ORGANIZATION_UUID.
		 */
		DOCONCHAIN_VERIFY_USER_UUID: z.preprocess(
			val => (typeof val === "string" && val.trim() === "" ? undefined : val),
			z.string().min(6).optional()
		),

		/** Supreme Court eNotarization ENF(P) API (E7). Optional: sync returns stub NRID when unset. */
		SUPREME_COURT_API_URL: z.string().url().optional(),
		SUPREME_COURT_AUTH_URL: z.string().url().optional(),
		SUPREME_COURT_CLIENT_ID: z.string().optional(),
		SUPREME_COURT_USERNAME: z.string().optional(),
		SUPREME_COURT_PASSWORD: z.string().optional(),
		/** Notary Facility Number (NFN-…) assigned by SC. */
		SUPREME_COURT_NFN: z.string().optional(),

		/** Python Contract AI (E9). When unset, Contract AI uses in-process fixtures (C1-style mocks). */
		AI_SERVICE_BASE_URL: z.string().url().optional(),
		/** Shared secret: Nest → Python `X-Internal-Token`, and Python → Nest resolve callback. */
		CONTRACT_AI_INTERNAL_TOKEN: z.string().optional(),
		/**
		 * Base URL the AI container uses to reach this API for `resolve-download` (e.g. http://host.docker.internal:3000).
		 * Defaults to http://127.0.0.1:{PORT} when unset.
		 */
		INTERNAL_API_BASE_URL: z.string().url().optional(),
		/** TTL for presigned GET URLs returned to the AI service (seconds). */
		CONTRACT_AI_SIGNED_URL_TTL_SECONDS: z.coerce.number().int().min(30).max(900).default(120),

		/** G1: Contract AI — max calls per user per window (in-process). */
		CONTRACT_AI_RATE_LIMIT_MAX: z.coerce.number().int().min(1).max(10_000).default(60),
		CONTRACT_AI_RATE_LIMIT_WINDOW_MS: z.coerce
			.number()
			.int()
			.min(60_000)
			.max(24 * 60 * 60_000)
			.default(60 * 60_000),

		/** AI Contract Copilot: direct server-side OpenAI access. Unset uses local fixtures. */
		CONTRACT_COPILOT_OPENAI_API_KEY: z.preprocess(
			value => (typeof value === "string" && value.trim() === "" ? undefined : value),
			z.string().optional()
		),
		CONTRACT_COPILOT_OPENAI_MODEL: z.string().min(1).default("gpt-4o-mini"),
		CONTRACT_COPILOT_OPENAI_TIMEOUT_MS: z.coerce
			.number()
			.int()
			.min(1_000)
			.max(120_000)
			.default(30_000),
		CONTRACT_COPILOT_RATE_LIMIT_MAX: z.coerce.number().int().min(1).max(10_000).default(60),
		CONTRACT_COPILOT_RATE_LIMIT_WINDOW_MS: z.coerce
			.number()
			.int()
			.min(60_000)
			.max(24 * 60 * 60_000)
			.default(60 * 60_000),

		/** Public site chatbot (landing page): direct server-side OpenAI access. Unset disables the bot. */
		CHATBOT_OPENAI_API_KEY: z.preprocess(
			value => (typeof value === "string" && value.trim() === "" ? undefined : value),
			z.string().optional()
		),
		CHATBOT_OPENAI_MODEL: z.string().min(1).default("gpt-4o-mini"),
		CHATBOT_EMBEDDING_MODEL: z.string().min(1).default("text-embedding-3-small"),
		CHATBOT_MAX_MESSAGE_LENGTH: z.coerce.number().int().min(1).max(2000).default(500),
		/** Cosine-similarity floor below which a query is treated as out of scope. */
		CHATBOT_RETRIEVAL_SCORE_THRESHOLD: z.coerce.number().min(0).max(1).default(0.2),
		/** Per-minute tier, keyed by client session id — checked only when the client sends one. */
		CHATBOT_RATE_LIMIT_SESSION_PER_MINUTE_MAX: z.coerce.number().int().min(1).max(1000).default(3),
		CHATBOT_RATE_LIMIT_SESSION_PER_MINUTE_WINDOW_MS: z.coerce
			.number()
			.int()
			.min(1_000)
			.max(60 * 60_000)
			.default(60_000),
		CHATBOT_RATE_LIMIT_DAILY_MAX: z.coerce.number().int().min(1).max(10_000).default(50),
		CHATBOT_RATE_LIMIT_DAILY_WINDOW_MS: z.coerce
			.number()
			.int()
			.min(60_000)
			.max(7 * 24 * 60 * 60_000)
			.default(24 * 60 * 60_000),

		/** G1: POST /verify/document — max requests per client IP per minute. */
		VERIFY_DOCUMENT_RATE_LIMIT_PER_IP: z.coerce.number().int().min(1).max(1000).default(20),
		/**
		 * Shared per-minute budget for the superadmin "Verify NPN with Supreme Court" lookup across
		 * all admins (T-007). Set it to the SC operator's confirmed allowance; the default is
		 * deliberately low until that is known.
		 */
		SC_NPN_LOOKUP_UPSTREAM_PER_MINUTE: z.coerce.number().int().min(1).max(600).default(30),
		/**
		 * HMAC key for the NPN/Roll `pairHash` in "Verify NPN with Supreme Court" audit rows.
		 * Required in production (32+ characters) so boot fails fast without it; optional in
		 * development and test, where unset means the audit row carries no pair hash.
		 */
		SC_NPN_LOOKUP_HASH_SECRET: z
			.preprocess(
				value => (typeof value === "string" && value.trim() === "" ? undefined : value),
				z.string().optional()
			)
			.superRefine((value, ctx) => {
				if (process.env.NODE_ENV === "production") {
					if (!value || value.length < 32) {
						ctx.addIssue({
							code: "custom",
							message:
								"SC_NPN_LOOKUP_HASH_SECRET is required in production and must be at least 32 characters",
						})
					}
					return
				}
				if (value !== undefined && value.length < 16) {
					ctx.addIssue({
						code: "custom",
						message: "SC_NPN_LOOKUP_HASH_SECRET must be at least 16 characters when set",
					})
				}
			}),

		/**
		 * `GET /public-profile/{id}` (the `/u/{userId}` page and its share card): max requests per client
		 * IP per minute. Higher than verify's 20 because the page, its metadata and the share image each
		 * read the profile once per view, and the web server forwards the visitor's address.
		 */
		PUBLIC_PROFILE_RATE_LIMIT_PER_IP: z.coerce.number().int().min(1).max(1000).default(60),

		/**
		 * `GET /public-profile/{id}/online` (the "Online now" badge poll): max requests per client IP per
		 * minute, in its own bucket so polling can not exhaust `PUBLIC_PROFILE_RATE_LIMIT_PER_IP`. Each
		 * open tab asks about once a minute, so this allows many tabs or shared addresses.
		 */
		PUBLIC_PROFILE_ONLINE_RATE_LIMIT_PER_IP: z.coerce.number().int().min(1).max(5000).default(240),

		/** G1: Registry bulk SC sync — max requests per ENP per window. */
		REGISTRY_SC_SYNC_RATE_LIMIT_MAX: z.coerce.number().int().min(1).max(10_000).default(60),
		REGISTRY_SC_SYNC_RATE_LIMIT_WINDOW_MS: z.coerce
			.number()
			.int()
			.min(60_000)
			.max(24 * 60 * 60_000)
			.default(60 * 60_000),

		/** HMAC key for compliance export manifests; required in production. */
		COMPLIANCE_EXPORT_SIGNING_KEY: z
			.string()
			.optional()
			.refine(value => process.env.NODE_ENV !== "production" || Boolean(value?.trim()), {
				message: "COMPLIANCE_EXPORT_SIGNING_KEY is required in production",
			}),

		/** App-level envelope encryption key for stored integration secrets; base64/hex/raw 32 bytes. */
		DATA_ENCRYPTION_KEY: z
			.preprocess(
				value => (typeof value === "string" && value.trim() === "" ? undefined : value),
				z.string().optional()
			)
			.refine(
				value =>
					process.env.NODE_ENV !== "production" ||
					(Boolean(value?.trim()) && isValidEnvelopeEncryptionKey(value)),
				{
					message:
						"DATA_ENCRYPTION_KEY must be configured in production as base64/hex/raw 32 bytes",
				}
			)
			.refine(value => !value || isValidEnvelopeEncryptionKey(value), {
				message: "DATA_ENCRYPTION_KEY must decode to exactly 32 bytes",
			}),

		/**
		 * RETIRED, ignored. It used to password-protect newly sealed qsign PDFs with their open
		 * password. New seals never carry a PDF open password (the notarized file is a normal PDF,
		 * PDF/A-2b with QSIGN_PDFA_ENABLED). The verification-page password is unchanged.
		 * Packages already sealed with a password keep it and still open with it. Kept in the
		 * schema only so existing env files stay valid.
		 */
		QSIGN_ENCRYPT_NOTARIZED_PDF: z.enum(["true", "false"]).default("false"),

		/**
		 * Seal QuickSign packages as PDF/A-2b. The composed package is converted with Ghostscript
		 * (GHOSTSCRIPT_PATH overrides the lookup), repaired, finalized as PDF/A-2b (XMP, sRGB
		 * OutputIntent, trailer /ID) and then signed. A failed or slow conversion
		 * (QSIGN_PDFA_TIMEOUT_MS, default 45 s) falls back to the plain signed PDF and is recorded
		 * on the sealed audit event. Off by default: the package is signed as composed. Never
		 * encrypted either way.
		 */
		QSIGN_PDFA_ENABLED: z.enum(["true", "false"]).default("false"),

		/**
		 * T-015: Super Admin "Notarized Documents" (corrected copies of sealed QSign packages).
		 * Off: every route of the module answers 404 and the web hides the menu
		 * (NEXT_PUBLIC_QSIGN_DOCUMENT_REVISIONS_ENABLED). Safe for blue/green: old code ignores
		 * the new tables and columns.
		 */
		QSIGN_DOCUMENT_REVISIONS_ENABLED: z.enum(["true", "false"]).default("false"),

		/**
		 * T-015: when `"true"`, revision tooling treats text/date stamping as the baseline.
		 * Live seals always print filled text/date fields; this flag mainly affects older
		 * snapshots and corrected-copy diffs. Default `"true"`.
		 */
		QSIGN_STAMP_TEXT_FIELDS: z.enum(["true", "false"]).default("true"),

		/** G1: Multipart file uploads — max per authenticated user per window. */
		FILE_UPLOAD_RATE_LIMIT_MAX: z.coerce.number().int().min(1).max(10_000).default(60),
		FILE_UPLOAD_RATE_LIMIT_WINDOW_MS: z.coerce
			.number()
			.int()
			.min(60_000)
			.max(24 * 60 * 60_000)
			.default(60 * 60_000),

		/** Sales-prepared enterprise application links — public token validity window. */
		ENTERPRISE_PREPARED_FORM_LINK_TTL_HOURS: z.coerce
			.number()
			.int()
			.min(1)
			.max(90 * 24)
			.default(7 * 24),
		/** Sales-prepared enterprise public token resolve/upload/submit rate-limit. */
		ENTERPRISE_PREPARED_FORM_RATE_LIMIT_MAX: z.coerce.number().int().min(1).max(10_000).default(60),
		ENTERPRISE_PREPARED_FORM_RATE_LIMIT_WINDOW_MS: z.coerce
			.number()
			.int()
			.min(60_000)
			.max(24 * 60 * 60_000)
			.default(60_000),

		/**
		 * Ver 1 "AI Compression Agent" — easy PDF bloat cleanup + image→PDF on upload.
		 * When applied, the original is stored as `<s3Key>.original` and the optimized
		 * file becomes the live `file_objects` row (saves storage/compute at scale).
		 */
		AI_COMPRESSION_AGENT_ENABLED: z.enum(["true", "false"]).default("true"),

		/** G1: Cancel payment_intents stuck in pending longer than this (cron, minutes). */
		PAYMENT_INTENT_PENDING_MAX_AGE_MINUTES: z.coerce
			.number()
			.int()
			.min(5)
			.max(30 * 24 * 60)
			.default(24 * 60),

		/** AltPayNet-style settlement window (calendar days) after online capture. */
		PAYMENT_SETTLEMENT_DAYS: z.coerce.number().int().min(0).max(30).default(3),
		/** When true, count only business days for settlement due date (off by default). */
		PAYMENT_SETTLEMENT_USE_BUSINESS_DAYS: z.enum(["true", "false"]).default("false"),

		/** When `true`, enables POST /cert-exam/dev-perfect for automated perfect exam submission. Ignored in production — never re-enables there (CFG-3). */
		CERT_EXAM_DEV_ASSIST: z.enum(["true", "false"]).optional(),

		/**
		 * Location verification (lobby gate). Reverse-geocodes coordinates via OpenStreetMap Nominatim
		 * (optional Google Geocoding fallback when `GOOGLE_MAPS_API_KEY` is set) and cross-checks the
		 * originating IP via ip-api.com + proxycheck.io. Required in production for the session lobby
		 * `Enter encrypted meeting` button to unlock.
		 */
		GOOGLE_MAPS_API_KEY: z.string().optional(),
		/**
		 * Strongly recommended. Without it only ip-api's `proxy` flag can block, which
		 * misses most commercial VPN exits; `hosting` deliberately does not block (it
		 * labels carrier NAT pools too). Warned in prod.
		 */
		PROXYCHECK_API_KEY: z.string().optional(),
		/** Set `"false"` to temporarily bypass VPN/proxy/IP reputation checks in the lobby. */
		SESSION_VPN_DETECTION_ENABLED: z.enum(["true", "false"]).default("true"),
		/**
		 * How the lobby treats IP reputation.
		 * `gps_first` (default) never hard-blocks on the pre-GPS check. A usable GPS
		 * fix inside the required country is allowed even when the IP is a confirmed
		 * VPN/TOR, an ip-api proxy, or a foreign exit (WARP, iCloud Private Relay);
		 * those are audit warnings. Hard-block only when proxycheck confirms a
		 * VPN/TOR exit AND GPS is outside the required country or GPS is unavailable.
		 * An IP country that differs from the GPS country is not a mismatch.
		 * `strict` is the previous behaviour, kept so operators can roll back.
		 */
		SESSION_VPN_GATE_MODE: z.preprocess(
			value => (typeof value === "string" && value.trim() === "" ? undefined : value),
			z.enum(["gps_first", "strict"]).default("gps_first")
		),
		/**
		 * How many rightmost X-Forwarded-For entries our own proxies appended.
		 * Checked-in nginx uses `$proxy_add_x_forwarded_for`, which appends `$remote_addr`,
		 * so `1` means the rightmost hop is the client the edge actually saw.
		 */
		SESSION_TRUSTED_PROXY_HOPS: z.preprocess(
			value => (value === "" || value === undefined || value === null ? undefined : value),
			z.coerce.number().int().min(1).max(8).default(1)
		),
		/**
		 * Comma-separated CIDRs whose immediate TCP peer may supply forwarded client IPs.
		 * Unset uses loopback and RFC1918, which covers local Next.js and the Docker edge.
		 * A public peer never gets to override the socket address via headers.
		 */
		SESSION_TRUSTED_PROXY_CIDRS: z.preprocess(
			value => (typeof value === "string" && value.trim() === "" ? undefined : value),
			z.string().optional()
		),
		/** When `true`, location dialogs surface technical detail bodies (`requestId`, status codes, etc). */
		LOCATION_VERIFICATION_DEBUG: z.enum(["true", "false"]).optional(),
		/**
		 * When `true` and NODE_ENV is `development`, skip the lobby location gate at the join-token mint
		 * step (UI gate still runs). Only intended for local testing on machines without GPS.
		 */
		SESSION_DEV_RELAX_LOCATION: z.enum(["true", "false"]).optional(),
		/** Max age (minutes) of a successful `session_location_verify` audit row to satisfy the token gate. */
		SESSION_LOCATION_TOKEN_TTL_MIN: z.coerce.number().int().min(1).max(120).default(5),
		/**
		 * Server enforcement of the client upload location gate. Only the exact string `"true"` turns it
		 * on; unset (the default) is off and `documentReviewRequest.create` behaves as before. When on, a
		 * notarization `create` needs a recent allowed `upload_location_verify` audit row for the caller.
		 * DMS partner-delegated calls are exempt. Keep off in production until the rollout in
		 * docs/ops/session-location-vpn-gate.md is complete.
		 */
		SESSION_UPLOAD_LOCATION_ENFORCEMENT_ENABLED: z.enum(["true", "false"]).optional(),
		/**
		 * Max age (minutes) of an allowed upload location record for it to satisfy `create`. Must stay
		 * above the web client's 10-minute success cache plus realistic form-fill time.
		 */
		SESSION_UPLOAD_LOCATION_TOKEN_TTL_MIN: z.coerce.number().int().min(1).max(240).default(30),
		/**
		 * Per-user rate limit on `/upload-location/verify` (each call can hit the geocoder and the
		 * VPN reputation providers). Sliding window; defaults to 10 attempts per minute, which is
		 * well above a real user's retries.
		 */
		SESSION_UPLOAD_LOCATION_VERIFY_RATE_LIMIT_MAX: z.coerce
			.number()
			.int()
			.min(1)
			.max(10_000)
			.default(10),
		SESSION_UPLOAD_LOCATION_VERIFY_RATE_LIMIT_WINDOW_MS: z.coerce
			.number()
			.int()
			.min(1_000)
			.max(24 * 60 * 60_000)
			.default(60_000),
		/** ISO-2 country code the lobby requires (defaults to PH). */
		SESSION_REQUIRE_COUNTRY: z.string().length(2).default("PH"),
		/** Legacy embassy radius (km); unused while lobby verification is PH-only. */
		SESSION_EMBASSY_RADIUS_KM: z.coerce.number().positive().default(1),
		/** GPS accuracy (metres) threshold used for advisory logging; country verification does not reject low-accuracy fixes. */
		SESSION_GPS_MAX_ACCURACY_M: z.coerce.number().positive().default(200),
		/** Max distance (metres) between a signer and the ENP anchor for in-person IEN signing. */
		SESSION_PROXIMITY_MAX_M: z.coerce.number().positive().default(50),
		/**
		 * Max age (minutes) of a presence GPS capture before it is treated as stale. Governs the
		 * mutual co-presence window — both parties' captures must fall inside it. Generous enough to
		 * cover each side doing a liveness redirect + GPS fix during the same in-person session.
		 */
		SESSION_PRESENCE_TTL_MIN: z.coerce.number().int().min(1).max(120).default(15),
		/**
		 * When `true` and NODE_ENV is `development`, skip the proximity check in the presence gate
		 * (liveness + location still run). Only intended for local single-machine testing.
		 */
		SESSION_DEV_RELAX_PROXIMITY: z.enum(["true", "false"]).optional(),

		/**
		 * QLearn LMS ENP integration. QLegal calls QLearn's `/integration/*` APIs.
		 */
		/** e.g. `https://core.qlearns.com/api/v1` */
		LMS_INTEGRATION_BASE_URL: z.string().url().optional(),
		LMS_INTEGRATION_API_KEY: z.string().optional(),
		/** Where the learner lands on QLearn after SSO (student course view). */
		LMS_INTEGRATION_COURSE_URL: z.string().url().optional(),
		/**
		 * `redirectUri` for `POST /integration/sso/create-code`.
		 * Defaults to `LMS_INTEGRATION_COURSE_URL` when unset.
		 */
		LMS_INTEGRATION_SSO_REDIRECT_URI: z.string().url().optional(),
		/** QLegal `returnTo` after QLearn SSO; default `{PUBLIC_APP_URL}/sso/callback`. */
		LMS_INTEGRATION_QLEGAL_RETURN_URI: z.string().url().optional(),
		LMS_INTEGRATION_SSO_HANDOFF_MODE: z.enum(["create_code", "hmac"]).default("create_code"),
		LMS_INTEGRATION_SSO_REDEEM_URL: z.string().url().optional(),
		LMS_INTEGRATION_SSO_HMAC_FALLBACK: z.enum(["true", "false"]).optional(),
		LMS_INTEGRATION_SHARED_SECRET: z.string().optional(),
		LMS_INTEGRATION_DEFAULT_CLASS_CODE: z.string().optional(),
		LMS_INTEGRATION_DEFAULT_COURSE_ID: z.string().optional(),
		/** `skip` (default): upsert + create-code only; `required`: also call course-enrollments. */
		LMS_INTEGRATION_ENROLLMENT_MODE: z.enum(["required", "skip"]).default("skip"),
		LMS_INTEGRATION_DEMO_EMAIL: z.string().email().optional(),
		LMS_INTEGRATION_DEMO_PASSWORD: z.string().optional(),
		/** S3 prefix for QLearn-issued certs when certificates/query omits pdfUrl (default: qlearn-lms bucket). */
		LMS_INTEGRATION_CERTIFICATE_S3_BASE_URL: z.string().url().optional(),

		/**
		 * DMS account provisioning at QLegal email sign-up (`POST {base}/integrations/users`).
		 * Both unset disables provisioning. Key is the raw `rmis_live_…` secret (scope `users:manage`).
		 */
		DMS_NOTARIO_WEB_URL: z.preprocess(
			value => (value === "" ? undefined : value),
			z.string().url().optional()
		),
		DMS_NOTARIO_RETURN_URL: z.preprocess(
			value => (value === "" ? undefined : value),
			z.string().url().optional()
		),
		DMS_API_BASE_URL: z.preprocess(
			value => (typeof value === "string" && value.trim() === "" ? undefined : value),
			z.string().url().optional()
		),
		DMS_API_KEY: z.preprocess(
			value => (typeof value === "string" && value.trim() === "" ? undefined : value),
			z.string().optional()
		),

		/**
		 * Quanby bank account details shown to firm/sub-org admins for offline token restock transfers.
		 * Optional in dev; leave unset to show a contact-ops fallback in the UI.
		 */
		QUANBY_TOKEN_BANK_NAME: z.string().optional(),
		QUANBY_TOKEN_BANK_ACCOUNT_NAME: z.string().optional(),
		QUANBY_TOKEN_BANK_ACCOUNT_NUMBER: z.string().optional(),
		QUANBY_TOKEN_BANK_NOTES: z.string().optional(),
	},
	runtimeEnv: process.env,
	skipValidation: !!process.env.CI || process.env.npm_lifecycle_event === "lint",
})

/** Bank transfer instructions for firm token restock (offline payment to Quanby). */
export function quanbyTokenBankTransferInstructions(): {
	bankName: string | null
	accountName: string | null
	accountNumber: string | null
	notes: string | null
} {
	return {
		bankName: env.QUANBY_TOKEN_BANK_NAME?.trim() || null,
		accountName: env.QUANBY_TOKEN_BANK_ACCOUNT_NAME?.trim() || null,
		accountNumber: env.QUANBY_TOKEN_BANK_ACCOUNT_NUMBER?.trim() || null,
		notes: env.QUANBY_TOKEN_BANK_NOTES?.trim() || null,
	}
}

/** Prefer DOCONCHAIN_ORG_EMAIL; fall back to legacy DOCONCHAIN_EMAIL for token generation and auto-join. */
export function publicAppUrl(): string {
	const explicit = env.PUBLIC_APP_URL?.trim()
	if (explicit) return explicit.replace(/\/$/, "")
	const auth = process.env.BETTER_AUTH_URL?.trim()
	if (auth) return auth.replace(/\/$/, "")
	return "http://localhost:3001"
}

/** Host for copied ENP client invite links. Falls back to `publicAppUrl()` when unset. */
export function notarioPhAppUrl(): string {
	const explicit = env.NOTARIOPH_APP_URL?.trim()
	if (explicit) return explicit.replace(/\/$/, "")
	return publicAppUrl()
}

export function enterprisePreparedFormLinkTtlMs(): number {
	return env.ENTERPRISE_PREPARED_FORM_LINK_TTL_HOURS * 60 * 60 * 1000
}

function isLocalOrPrivateAppHost(hostname: string): boolean {
	const host = hostname.trim().toLowerCase()
	if (!host) return true
	if (host === "localhost" || host === "127.0.0.1" || host === "0.0.0.0" || host === "::1") {
		return true
	}
	if (host.endsWith(".local") || host.endsWith(".localhost")) return true
	return false
}

/**
 * Origin for DocOnChain `quanby_url` on the notarial seal (ENP Commission details QR).
 * Must be a publicly reachable HTTPS URL — never localhost.
 */
export function publicAppUrlForDoconchainCommissionQr(): string {
	const override = env.DOCONCHAIN_COMMISSION_QR_PUBLIC_URL?.trim()
	if (override) return override.replace(/\/$/, "")

	const candidates = [env.PUBLIC_APP_URL?.trim(), process.env.BETTER_AUTH_URL?.trim()].filter(
		(v): v is string => Boolean(v)
	)
	for (const candidate of candidates) {
		try {
			const url = new URL(candidate)
			if (!isLocalOrPrivateAppHost(url.hostname)) {
				return candidate.replace(/\/$/, "")
			}
		} catch {
			continue
		}
	}

	return "https://qlegal.quanbyit.com"
}

/**
 * Browser return URL for AltPayNet after hosted checkout.
 * In development, always use localhost unless PUBLIC_APP_URL is set — avoids stale ngrok tunnels.
 */
export function tlpePaymentReturnBaseUrl(): string {
	const explicit = env.PUBLIC_APP_URL?.trim()
	if (explicit) return explicit.replace(/\/$/, "")
	if (env.NODE_ENV === "development") {
		return "http://localhost:3001"
	}
	const auth = process.env.BETTER_AUTH_URL?.trim()
	if (auth) return auth.replace(/\/$/, "")
	const frontend = process.env.FRONTEND_URL?.trim()
	if (frontend) return frontend.replace(/\/$/, "")
	return "http://localhost:3001"
}

/**
 * Terms of Use URL for email footers; falls back to the app's own page.
 * Path must match the real route at `apps/web/app/(public)/terms-of-use`.
 */
export function termsUrl(): string {
	return env.NEXT_PUBLIC_TERMS_URL?.trim() || `${publicAppUrl()}/terms-of-use`
}

/**
 * Privacy Policy URL for email footers; falls back to the app's own page.
 * Path must match the real route at `apps/web/app/(public)/privacy-policy`.
 */
export function privacyPolicyUrl(): string {
	return env.NEXT_PUBLIC_PRIVACY_URL?.trim() || `${publicAppUrl()}/privacy-policy`
}

export function doconchainOrgEmailFallback(): string | undefined {
	const org = env.DOCONCHAIN_ORG_EMAIL?.trim()
	if (org) return org
	const legacy = env.DOCONCHAIN_EMAIL?.trim()
	return legacy || undefined
}

/** Local-only escape hatch when DocOnChain token mint is down but you still want QuickSign UI flows. */
export function doconchainDevMockOnFailure(): boolean {
	return env.NODE_ENV === "development" && env.DOCONCHAIN_DEV_MOCK_ON_FAILURE === "true"
}

export function docusignConfigured(): boolean {
	const integrationKey = env.DOCUSIGN_INTEGRATION_KEY?.trim()
	const userId = env.DOCUSIGN_USER_ID?.trim()
	const hasKeyPath = Boolean(env.DOCUSIGN_PRIVATE_KEY_PATH?.trim())
	const hasKeyPem = Boolean(env.DOCUSIGN_PRIVATE_KEY?.trim())
	return Boolean(integrationKey && userId && (hasKeyPath || hasKeyPem))
}

/** Browser return URL after DocuSign embedded sender/recipient views. */
export function docusignEmbeddedReturnUrl(opts?: {
	kind?: "plot" | "sign"
	projectId?: string
	meetingId?: string
	documentId?: string
}): string {
	const explicit = env.DOCUSIGN_EMBEDDED_RETURN_URL?.trim()
	if (explicit) return explicit

	const base = publicAppUrl()
	const params = new URLSearchParams()
	params.set("kind", opts?.kind ?? "plot")
	if (opts?.projectId?.trim()) params.set("projectId", opts.projectId.trim())
	if (opts?.meetingId?.trim()) params.set("meetingId", opts.meetingId.trim())
	if (opts?.documentId?.trim()) params.set("documentId", opts.documentId.trim())
	return `${base}/quicksign/docusign-return?${params.toString()}`
}

/**
 * Live IEN + REN (not pre-signed) use DocuSign when configured.
 * Pre-signed never uses DocuSign: it follows DOCUMENT_SIGNING_PROVIDER otherwise
 * (in-app QSign seal for "qsign", DocOnChain or the original upload for legacy rows).
 */
export function usesDocusignForLiveSigning(signingMode: string | null | undefined): boolean {
	if (signingMode === "pre_signed") return false
	return env.DOCUMENT_SIGNING_PROVIDER === "docusign" && docusignConfigured()
}

export type Env = typeof env
