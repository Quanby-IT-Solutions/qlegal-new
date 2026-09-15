import { redirect } from "next/navigation"

import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

/** Tokens buy/manage UI is ENP-only on Profile; clients/witnesses go to dashboard. */
export default async function TokensPageRedirect() {
	const profile = await loadSessionBootstrap()
	if (profile?.role === "enp") {
		redirect("/profile?focus=tokens")
	}
	redirect("/dashboard")
}
