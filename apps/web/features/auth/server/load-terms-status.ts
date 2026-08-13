import "server-only"

import { loadDashboardProfile } from "@/features/dashboard/server/load-dashboard-profile"

/**
 * Returns `true` when the user has accepted T&C, `false` when they haven't,
 * and `null` when the profile could not be fetched (e.g. backend unreachable).
 */
export async function loadTermsStatus(): Promise<boolean | null> {
	const profile = await loadDashboardProfile()
	if (!profile) return null
	return Boolean(profile.termsAcceptedAt)
}
