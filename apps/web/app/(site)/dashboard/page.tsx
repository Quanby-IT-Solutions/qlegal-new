import type { Metadata } from "next"
import { redirect } from "next/navigation"

import { homeHrefForRole, isAdminRole } from "@/features/auth/lib/admin-role"
import { DashboardContent } from "@/features/dashboard/components/dashboard-content"
import { DashboardHeader } from "@/features/dashboard/components/dashboard-header"
import { loadDashboardProfile } from "@/features/dashboard/server/load-dashboard-profile"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"
import { EnpApplyDemo } from "@/features/guided-tours/components/enp-apply-demo"

export const metadata: Metadata = {
	title: "Dashboard",
}

export default async function DashboardPage() {
	const [bootstrap, initialProfile] = await Promise.all([
		loadSessionBootstrap(),
		loadDashboardProfile(),
	])
	const role = bootstrap?.role ?? initialProfile?.role
	if (isAdminRole(role)) {
		redirect(homeHrefForRole(role))
	}
	if (role === "secretary") {
		redirect("/secretary")
	}

	// A client with an unfinished ENP application still has role "client".
	// Do not send them to /onboarding from here. They continue setup from the
	// dashboard. /onboarding itself stays available for applicants.
	const isEnp = role === "enp"
	const isEnpDashboard = isEnp

	return (
		<div className="space-y-8">
			<DashboardHeader initialProfile={initialProfile} />
			<DashboardContent initialProfile={initialProfile} />
			{isEnpDashboard ? null : <EnpApplyDemo />}
		</div>
	)
}
