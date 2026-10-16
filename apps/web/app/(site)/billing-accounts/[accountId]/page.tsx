import type { Metadata } from "next"
import { redirect } from "next/navigation"

import { PageHeader } from "@/core/components/page-header"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"
import { BillingAccountDetailContent } from "@/features/client-billing/components/billing-account-detail-content"

export const metadata: Metadata = {
	title: "Billing account",
}

export default async function BillingAccountDetailPage({
	params,
}: {
	params: Promise<{ accountId: string }>
}) {
	const [profile, { accountId }] = await Promise.all([loadSessionBootstrap(), params])
	if (profile?.role !== "enp") {
		redirect("/dashboard")
	}

	return (
		<div className="space-y-6">
			<PageHeader title="Billing account" />
			<BillingAccountDetailContent accountId={accountId} />
		</div>
	)
}
