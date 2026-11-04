import * as Sentry from "@sentry/nestjs"

import { env } from "@/config/env.config"

/**
 * Must be imported before any other application module (right after
 * `./load-backend-env`) so Sentry can patch `http`/`express` at require time.
 *
 * With no DSN the SDK is fully disabled — zero overhead, nothing sent. Note the
 * SDK registers `unhandledRejection`/`uncaughtException` handlers when enabled
 * (this repo has none of its own); its default mode logs and exits like Node
 * does, so process-manager restart behavior is unchanged.
 */
Sentry.init({
	dsn: env.SENTRY_DSN,
	enabled: Boolean(env.SENTRY_DSN),
	environment: env.SENTRY_ENVIRONMENT ?? env.NODE_ENV,
	release: process.env.SENTRY_RELEASE,
	tracesSampleRate: env.SENTRY_TRACES_SAMPLE_RATE,
	/**
	 * Legal/notarization product: notarized documents, signer identities, and session
	 * credentials transit these requests. Collect nothing automatically — the user id is
	 * attached explicitly (and alone) by SessionContextService.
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
