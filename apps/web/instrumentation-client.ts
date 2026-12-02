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
	// Browser extensions (Urban VPN's executors/200.js reads M_ID) throw on focus
	// and poll. Those frames are not this app. Drop the event when every frame
	// is an extension script.
	beforeSend(event) {
		const frames = event.exception?.values?.flatMap(value => value.stacktrace?.frames ?? []) ?? []
		const filenames = frames.map(frame => frame.filename ?? "")
		const extensionFrame = (name: string) =>
			name.startsWith("chrome-extension://") ||
			name.startsWith("moz-extension://") ||
			name.startsWith("safari-extension://") ||
			name.startsWith("edge-extension://") ||
			/^(?:chrome-extension|moz-extension):\/\/[^/]+\/executors\/200\.js(?:$|\?)/.test(name)
		if (filenames.length > 0 && filenames.every(extensionFrame)) return null
		return event
	},
})
/* eslint-enable no-restricted-properties */

/** Lets Sentry tie spans to App Router navigations. */
export const onRouterTransitionStart = Sentry.captureRouterTransitionStart
