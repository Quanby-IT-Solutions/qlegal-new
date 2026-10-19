import type { Metadata } from "next"

import { BillingAccountDetailContent } from "@/features/client-billing/components/billing-account-detail-content"

export const metadata: Metadata = { title: "Billing account" }

export default async function BillingAccountPage({
	params,
}: {
	params: Promise<{ accountId: string }>
}) {
	const { accountId } = await params
	return (
		<div className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-6">
			<BillingAccountDetailContent accountId={accountId} />
		</div>
	)
}
