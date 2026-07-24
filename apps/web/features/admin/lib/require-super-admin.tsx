import type { ReactElement } from "react"

import { AdminForbidden } from "@/features/admin/components/admin-forbidden"
import { loadDashboardProfile } from "@/features/dashboard/server/load-dashboard-profile"

/** Quanby-only admin pages — Gorriceta `admin` / firm `sub_org_admin` get 403. */
export async function requireSuperAdmin(): Promise<{
	profile: Awaited<ReturnType<typeof loadDashboardProfile>>
	forbidden: ReactElement | null
}> {
	const profile = await loadDashboardProfile()
	if (profile?.role !== "super_admin") {
		return { profile, forbidden: <AdminForbidden /> }
	}
	return { profile, forbidden: null }
}

/** Gorriceta + Quanby secretary / firm-ENP pages — firm org admins get 403. */
export async function requireAdminOrSuperAdmin(): Promise<{
	profile: Awaited<ReturnType<typeof loadDashboardProfile>>
	forbidden: ReactElement | null
}> {
	const profile = await loadDashboardProfile()
	if (profile?.role !== "admin" && profile?.role !== "super_admin") {
		return { profile, forbidden: <AdminForbidden /> }
	}
	return { profile, forbidden: null }
}
