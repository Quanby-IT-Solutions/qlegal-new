import "server-only"

import { loadDashboardProfile } from "@/features/dashboard/server/load-dashboard-profile"

/**
 * Returns `true` when the user already has a contact number (or is an admin role
 * that is not required to provide one), `false` when a phone is still required,
 * and `null` when the profile could not be fetched.
 */
export async function loadPhoneStatus(): Promise<boolean | null> {
	const profile = await loadDashboardProfile()
	if (!profile) return null
	const role = profile.role ?? ""
	if (role === "admin" || role === "super_admin" || role === "sub_org_admin") {
		return true
	}
	return Boolean(profile.phone?.trim())
}
