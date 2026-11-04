import * as Sentry from "@sentry/nextjs"

/**
 * Sentry init for the edge runtime. Next 16 runs `proxy.ts` on the Node runtime,
 * so this is only a safety net in case a route opts into `runtime = "edge"`.
 * Same privacy posture as `sentry.server.config.ts`.
 */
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
