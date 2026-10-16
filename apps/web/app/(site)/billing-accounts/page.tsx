import type { Metadata } from "next"
import { redirect } from "next/navigation"

import { PageHeader } from "@/core/components/page-header"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"
import { BillingAccountsContent } from "@/features/client-billing/components/billing-accounts-content"

export const metadata: Metadata = {
	title: "Billing accounts",
}

/** ENP: clients allowed to accept quotes on a billing arrangement and pay monthly. */
export default async function BillingAccountsPage() {
	const profile = await loadSessionBootstrap()
	if (profile?.role !== "enp") {
		redirect("/dashboard")
	}

	return (
		<div className="space-y-6">
			<PageHeader
				title="Billing accounts"
				description="Clients you bill monthly. Accepted quotes are charged to their account and invoiced on a statement of account."
			/>
			<BillingAccountsContent />
		</div>
	)
}
