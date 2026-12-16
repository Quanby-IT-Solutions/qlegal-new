import { createEnv } from "@t3-oss/env-nextjs"
import { z } from "zod/v4"

const optionalUrl = z.preprocess(value => (value === "" ? undefined : value), z.url().optional())

/**
 * Type-safe environment variable validation for Web App
 *
 * All environment variables are validated at build time to ensure the app
 * isn't built with invalid environment variables.
 */
export const env = createEnv({
	/**
	 * Shared variables - available on both client and server
	 */
	shared: {
		// Server Configuration
		NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
	},

	/**
	 * Server-side environment variables
	 * These are only available on the server and will NOT be exposed to the client
	 */
	server: {
		INTERNAL_API_BASE_URL: optionalUrl,
		/** Nest origin for Next dev rewrites + RSC server-to-server fetches (must match apps/backend PORT). */
		BACKEND_PROXY_ORIGIN: optionalUrl,
		/** When set, customer sign-in/sign-up pages redirect to this origin (e.g. `https://notario.ph`). Build-time: read by `next.config.ts` redirects. */
		AUTH_REDIRECT_ORIGIN: optionalUrl,
		/** Staff password for onboarding manual-completion unlock (server-only). */
		ONBOARDING_MANUAL_UNLOCK_PASSWORD: z.string().min(1).optional(),
		/** Emergency maintenance-mode kill switch. Case-insensitive `"true"` locks non-admins to `/maintenance` regardless of the DB flag. */
		MAINTENANCE_MODE: z.string().optional(),
	},

	/**
	 * Client-side environment variables
	 * These are exposed to the browser. Prefix them with `NEXT_PUBLIC_`.
	 */
	client: {
		/**
		 * Which front door this build serves: `qlegal` or `notarioph` (`SET-3`).
		 *
		 * One codebase, two brands. Each is its own deployment with its own env, so the brand
		 * is a build-time value and `brand` can be a module constant — which is what lets a
		 * copy string stay a plain template literal instead of needing a context, a provider
		 * and a hook to say its own name. Defaults to `qlegal`, so an unset env is the brand
		 * the product shipped as rather than a crash.
		 */
		NEXT_PUBLIC_BRAND: z.enum(["qlegal", "notarioph"]).default("qlegal"),
		/** Google Maps (Static Map / JS) — browser key, HTTP referrer–restricted in Google Cloud. */
		NEXT_PUBLIC_GOOGLE_MAPS_API_KEY: z.string().min(1).optional(),
		// Public URLs
		NEXT_PUBLIC_APP_URL: z.url().default("http://localhost:3001"),
		/**
		 * Origin for Quanby Legal landing CTAs (Start ENotarization, Start Online
		 * ENotarization, Explore Business Solutions, Find an ENP Near You, Sign In,
		 * Create Free Account, Explore for ENPs).
		 * Set only via env. Paths and query strings are appended.
		 */
		NEXT_PUBLIC_NOTARIOPH_APP_URL: optionalUrl,
		NEXT_PUBLIC_TERMS_URL: optionalUrl,
		NEXT_PUBLIC_PRIVACY_URL: optionalUrl,
		/** Browser hits this origin + `/api` (Next dev proxies to Nest — see `next.config.ts` rewrites). */
		NEXT_PUBLIC_API_BASE_URL: z.url().default("http://localhost:3001/api"),
		/** Override Socket.IO base URL (no path). Dev default: same tab origin so `/socket.io` can proxy through Next. */
		NEXT_PUBLIC_WS_ORIGIN: optionalUrl,
		NEXT_PUBLIC_API_VERSION: z.string().default("v1"),
		/**
		 * Milliseconds the signing UI waits for the notarial backdrop before it aborts and shows
		 * `BACKDROP_TIMEOUT`. Default 25000, under the ~30 s Next proxy limit. Kept a plain string:
		 * an empty, non-numeric or non-positive value is ignored (see `resolveQsignBackdropTimeoutMs`),
		 * never a boot failure. Build-time, like every `NEXT_PUBLIC_` value.
		 */
		NEXT_PUBLIC_QSIGN_BACKDROP_TIMEOUT_MS: z.string().optional(),
		/** Web Push VAPID public key (same as the backend's VAPID_PUBLIC_KEY). Unset: no closed-tab push. */
		NEXT_PUBLIC_VAPID_PUBLIC_KEY: z.string().optional(),
		/** Shows “Dev: auto-pass exam” when backend `CERT_EXAM_DEV_ASSIST=true`. */
		NEXT_PUBLIC_CERT_EXAM_DEV_ASSIST: z.enum(["true", "false"]).optional(),
		/** When `"true"`, the lobby location dialog renders technical details (request ID, etc.). */
		NEXT_PUBLIC_LOCATION_VERIFICATION_DEBUG: z.enum(["true", "false"]).optional(),
		/** Set `"false"` with backend `SESSION_VPN_DETECTION_ENABLED=false` to bypass VPN/proxy checks. */
		NEXT_PUBLIC_SESSION_VPN_DETECTION_ENABLED: z.enum(["true", "false"]).default("true"),
		/** When `"true"`, ENP onboarding uses QLearn course handoff instead of inline read-through only. */
		NEXT_PUBLIC_ENABLE_LMS_INTEGRATION: z.enum(["true", "false"]).optional(),
		/** Max browser-reported GPS accuracy (metres) accepted by the session lobby UI gate. */
		NEXT_PUBLIC_SESSION_GPS_MAX_ACCURACY_M: z.coerce.number().positive().default(200),
		/**
		 * When `"true"` and NODE_ENV is development, REN/hybrid meetings do not force the camera on.
		 * Local testing only — ignored in production builds.
		 */
		NEXT_PUBLIC_SESSION_DEV_RELAX_CAMERA: z.enum(["true", "false"]).optional(),
		/**
		 * When `"true"`, notarization/booking UI hides signer schedule dates and times (pickers and labels),
		 * and new quotes schedule every signer at send time so sessions can start right away.
		 * Used for pre-recorded demos.
		 */
		NEXT_PUBLIC_HIDE_SCHEDULE_TIMES: z.enum(["true", "false"]).optional(),
		/**
		 * When `"true"`, the client upload (Upload a document, both steps) gets a guide layer that walks the
		 * required fields one at a time. Unset or `"false"` keeps today's form exactly.
		 */
		NEXT_PUBLIC_GUIDED_UPLOAD: z.enum(["true", "false"]).optional(),
		/**
		 * T-015: `"true"` shows Admin → Notarized Documents (Super Admin corrected copies). Must
		 * match the backend `QSIGN_DOCUMENT_REVISIONS_ENABLED`; off, the pages 404.
		 */
		NEXT_PUBLIC_QSIGN_DOCUMENT_REVISIONS_ENABLED: z.enum(["true", "false"]).optional(),
		/** Visa Click to Pay JS SDK + Visa-hosted UI (DCF). Set `"false"` to use legacy REST card form. */
		NEXT_PUBLIC_VISA_CTP_USE_SDK: z.enum(["true", "false"]).default("true"),
		/** Public URL for the landing-page product demo MP4 (S3 object or CDN). */
		NEXT_PUBLIC_HOME_DEMO_VIDEO_URL: optionalUrl,
		/** Mux Playback ID for the landing-page demo (adaptive HLS). Preferred over MP4 URL/stream. */
		NEXT_PUBLIC_HOME_DEMO_MUX_PLAYBACK_ID: z.preprocess(
			value => (value === "" ? undefined : value),
			z.string().min(1).optional()
		),
		NEXT_PUBLIC_NOTARIO_DEMO_MUX_PLAYBACK_ID: z.preprocess(
			value => (value === "" ? undefined : value),
			z.string().min(1).optional()
		),
		/** GA4 measurement ID (e.g. G-R41ZVFL9HC). Unset skips the Google tag. */
		NEXT_PUBLIC_GA_MEASUREMENT_ID: z.preprocess(
			value => (value === "" ? undefined : value),
			z
				.string()
				.regex(/^G-[A-Z0-9]+$/)
				.optional()
		),
		/** Google Ads conversion ID (e.g. AW-123456789). Unset skips Ads conversion config. */
		NEXT_PUBLIC_GOOGLE_ADS_CONVERSION_ID: z.preprocess(
			value => (value === "" ? undefined : value),
			z
				.string()
				.regex(/^AW-\d+$/)
				.optional()
		),
		NEXT_PUBLIC_GOOGLE_ADS_NOTARIZE_START_LABEL: z.string().min(1).optional(),
		NEXT_PUBLIC_GOOGLE_ADS_TALK_TO_SALES_LABEL: z.string().min(1).optional(),
		NEXT_PUBLIC_GOOGLE_ADS_BUSINESS_SALES_LABEL: z.string().min(1).optional(),
		NEXT_PUBLIC_GOOGLE_ADS_ENP_APPLICATION_LABEL: z.string().min(1).optional(),
		/** Sentry DSN for browser + Next server/edge error reporting. Unset disables the SDK. */
		NEXT_PUBLIC_SENTRY_DSN: optionalUrl,
		/** Sentry environment tag. Falls back to NODE_ENV when unset. */
		NEXT_PUBLIC_SENTRY_ENVIRONMENT: z.preprocess(
			value => (value === "" ? undefined : value),
			z.enum(["development", "staging", "production"]).optional()
		),
	},

	/**
	 * Destructure all client variables from `process.env` to make sure they aren't
	 * tree-shaken away during the build process.
	 */
	runtimeEnv: {
		// Server Configuration
		NODE_ENV: process.env.NODE_ENV,
		INTERNAL_API_BASE_URL: process.env.INTERNAL_API_BASE_URL,
		BACKEND_PROXY_ORIGIN: process.env.BACKEND_PROXY_ORIGIN,
		AUTH_REDIRECT_ORIGIN: process.env.AUTH_REDIRECT_ORIGIN,
		ONBOARDING_MANUAL_UNLOCK_PASSWORD: process.env.ONBOARDING_MANUAL_UNLOCK_PASSWORD,
		MAINTENANCE_MODE: process.env.MAINTENANCE_MODE,

		// Client-side variables
		NEXT_PUBLIC_BRAND: process.env.NEXT_PUBLIC_BRAND,
		NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
		NEXT_PUBLIC_NOTARIOPH_APP_URL: process.env.NEXT_PUBLIC_NOTARIOPH_APP_URL,
		NEXT_PUBLIC_TERMS_URL: process.env.NEXT_PUBLIC_TERMS_URL,
		NEXT_PUBLIC_PRIVACY_URL: process.env.NEXT_PUBLIC_PRIVACY_URL,
		NEXT_PUBLIC_API_BASE_URL: process.env.NEXT_PUBLIC_API_BASE_URL,
		NEXT_PUBLIC_WS_ORIGIN: process.env.NEXT_PUBLIC_WS_ORIGIN,
		NEXT_PUBLIC_API_VERSION: process.env.NEXT_PUBLIC_API_VERSION,
		NEXT_PUBLIC_QSIGN_BACKDROP_TIMEOUT_MS: process.env.NEXT_PUBLIC_QSIGN_BACKDROP_TIMEOUT_MS,
		NEXT_PUBLIC_VAPID_PUBLIC_KEY: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY,
		NEXT_PUBLIC_CERT_EXAM_DEV_ASSIST: process.env.NEXT_PUBLIC_CERT_EXAM_DEV_ASSIST,
		NEXT_PUBLIC_GOOGLE_MAPS_API_KEY: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY,
		NEXT_PUBLIC_LOCATION_VERIFICATION_DEBUG: process.env.NEXT_PUBLIC_LOCATION_VERIFICATION_DEBUG,
		NEXT_PUBLIC_SESSION_VPN_DETECTION_ENABLED:
			process.env.NEXT_PUBLIC_SESSION_VPN_DETECTION_ENABLED,
		NEXT_PUBLIC_ENABLE_LMS_INTEGRATION: process.env.NEXT_PUBLIC_ENABLE_LMS_INTEGRATION,
		NEXT_PUBLIC_SESSION_GPS_MAX_ACCURACY_M: process.env.NEXT_PUBLIC_SESSION_GPS_MAX_ACCURACY_M,
		NEXT_PUBLIC_SESSION_DEV_RELAX_CAMERA: process.env.NEXT_PUBLIC_SESSION_DEV_RELAX_CAMERA,
		NEXT_PUBLIC_HIDE_SCHEDULE_TIMES: process.env.NEXT_PUBLIC_HIDE_SCHEDULE_TIMES,
		NEXT_PUBLIC_GUIDED_UPLOAD: process.env.NEXT_PUBLIC_GUIDED_UPLOAD,
		NEXT_PUBLIC_QSIGN_DOCUMENT_REVISIONS_ENABLED:
			process.env.NEXT_PUBLIC_QSIGN_DOCUMENT_REVISIONS_ENABLED,
		NEXT_PUBLIC_VISA_CTP_USE_SDK: process.env.NEXT_PUBLIC_VISA_CTP_USE_SDK,
		NEXT_PUBLIC_HOME_DEMO_VIDEO_URL: process.env.NEXT_PUBLIC_HOME_DEMO_VIDEO_URL,
		NEXT_PUBLIC_HOME_DEMO_MUX_PLAYBACK_ID: process.env.NEXT_PUBLIC_HOME_DEMO_MUX_PLAYBACK_ID,
		NEXT_PUBLIC_NOTARIO_DEMO_MUX_PLAYBACK_ID: process.env.NEXT_PUBLIC_NOTARIO_DEMO_MUX_PLAYBACK_ID,
		NEXT_PUBLIC_GA_MEASUREMENT_ID: process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID,
		NEXT_PUBLIC_GOOGLE_ADS_CONVERSION_ID: process.env.NEXT_PUBLIC_GOOGLE_ADS_CONVERSION_ID,
		NEXT_PUBLIC_GOOGLE_ADS_NOTARIZE_START_LABEL:
			process.env.NEXT_PUBLIC_GOOGLE_ADS_NOTARIZE_START_LABEL,
		NEXT_PUBLIC_GOOGLE_ADS_TALK_TO_SALES_LABEL:
			process.env.NEXT_PUBLIC_GOOGLE_ADS_TALK_TO_SALES_LABEL,
		NEXT_PUBLIC_GOOGLE_ADS_BUSINESS_SALES_LABEL:
			process.env.NEXT_PUBLIC_GOOGLE_ADS_BUSINESS_SALES_LABEL,
		NEXT_PUBLIC_GOOGLE_ADS_ENP_APPLICATION_LABEL:
			process.env.NEXT_PUBLIC_GOOGLE_ADS_ENP_APPLICATION_LABEL,
		NEXT_PUBLIC_SENTRY_DSN: process.env.NEXT_PUBLIC_SENTRY_DSN,
		NEXT_PUBLIC_SENTRY_ENVIRONMENT: process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT,
	},

	/**
	 * Validation must run whenever the app actually boots. Only lint/build lifecycles skip it —
	 * `CI` alone must never bypass validation (CFG-1).
	 */
	skipValidation:
		process.env.npm_lifecycle_event === "build" || process.env.npm_lifecycle_event === "lint",
})
