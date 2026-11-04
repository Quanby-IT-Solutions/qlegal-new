import * as Sentry from "@sentry/nextjs"

/**
 * Next.js server instrumentation hook — runs once per server instance, before
 * any request is handled. Loads the runtime-appropriate Sentry init.
 */
export async function register() {
	// NEXT_RUNTIME is a Next.js build-time constant, not part of the env schema.
	// eslint-disable-next-line no-restricted-properties
	if (process.env.NEXT_RUNTIME === "nodejs") {
		await import("./sentry.server.config")
	}
	// eslint-disable-next-line no-restricted-properties
	if (process.env.NEXT_RUNTIME === "edge") {
		await import("./sentry.edge.config")
	}
}

/** Captures Server Component, route handler, and proxy (Node runtime) errors. */
export const onRequestError = Sentry.captureRequestError
