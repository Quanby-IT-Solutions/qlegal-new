import { redirect } from "next/navigation"

import { loadDashboardProfile } from "@/features/dashboard/server/load-dashboard-profile"

/** Tokens buy/manage UI is ENP-only on Profile; clients/witnesses go to dashboard. */
export default async function TokensPageRedirect() {
	const profile = await loadDashboardProfile()
	if (profile?.role === "enp") {
		redirect("/profile?focus=tokens")
	}
	redirect("/dashboard")
}
