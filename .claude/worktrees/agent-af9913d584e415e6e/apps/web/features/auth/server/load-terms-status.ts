import "server-only"

import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

/**
 * Returns `true` when the user has accepted T&C, `false` when they haven't,
 * and `null` when the profile could not be fetched (e.g. backend unreachable).
 */
export async function loadTermsStatus(): Promise<boolean | null> {
	const bootstrap = await loadSessionBootstrap()
	if (!bootstrap) return null
	return Boolean(bootstrap.termsAcceptedAt)
}
