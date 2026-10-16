import type { Metadata } from "next"
import { redirect } from "next/navigation"

import { PageHeader } from "@/core/components/page-header"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"
import { BillingStatementsContent } from "@/features/client-billing/components/billing-statements-content"

export const metadata: Metadata = {
	title: "Billing statements",
}

/** Client: billing accounts with notaries and monthly statements of account. */
export default async function BillingStatementsPage() {
	const profile = await loadSessionBootstrap()
	if (profile?.role !== "client") {
		redirect("/dashboard")
	}

	return (
		<div className="space-y-6">
			<PageHeader
				title="Billing statements"
				description="Quotes you accepted on a billing arrangement, invoiced monthly by your notary."
			/>
			<BillingStatementsContent />
		</div>
	)
}
