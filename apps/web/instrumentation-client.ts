import * as Sentry from "@sentry/nextjs"

/**
 * Sentry init for the browser. Runs before app code on every page load.
 * No Session Replay — legal/notarization product; recordings would capture
 * documents and signer PII. Same privacy posture as the server config.
 */
// Raw process.env (not `./env`): this file runs before app code on every page load and
// must never be able to throw env validation. NEXT_PUBLIC_ values are build-time inlined.
/* eslint-disable no-restricted-properties */
Sentry.init({
	dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
	enabled: Boolean(process.env.NEXT_PUBLIC_SENTRY_DSN),
	environment: process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT ?? process.env.NODE_ENV,
	tracesSampleRate: 0.1,
	dataCollection: {
		userInfo: false,
		cookies: false,
		httpHeaders: false,
		httpBodies: [],
		urlQueryParams: false,
		databaseQueryData: false,
		queues: false,
	},
})
/* eslint-enable no-restricted-properties */

/** Lets Sentry tie spans to App Router navigations. */
export const onRouterTransitionStart = Sentry.captureRouterTransitionStart
