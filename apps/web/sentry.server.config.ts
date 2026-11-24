import * as Sentry from "@sentry/nextjs"

/**
 * Sentry init for the Next.js Node runtime (RSC, route handlers, proxy.ts).
 * Deliberately imports only `@sentry/nextjs` — not `./env` — so it can never
 * trip env validation at boot. No DSN → SDK disabled, zero overhead.
 */
Sentry.init({
	dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
	enabled: Boolean(process.env.NEXT_PUBLIC_SENTRY_DSN),
	environment: process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT ?? process.env.NODE_ENV,
	tracesSampleRate: 0.1,
	/**
	 * Legal/notarization product: notarized documents, signer identities, and session
	 * credentials transit these requests. Collect nothing automatically — the user id
	 * is attached explicitly (and alone) by AuthProvider on the client.
	 */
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
