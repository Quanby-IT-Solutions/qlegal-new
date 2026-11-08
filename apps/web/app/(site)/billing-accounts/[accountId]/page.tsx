import type { Metadata } from "next"

import { BillingAccountDetailContent } from "@/features/client-billing/components/billing-account-detail-content"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

export const metadata: Metadata = { title: "Billing account" }

export default async function BillingAccountPage({
	params,
}: {
	params: Promise<{ accountId: string }>
}) {
	const [{ accountId }, bootstrap] = await Promise.all([params, loadSessionBootstrap()])
	const readOnly = Boolean(bootstrap?.firmBranding)
	return (
		<div className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-6">
			<BillingAccountDetailContent accountId={accountId} readOnly={readOnly} />
		</div>
	)
}
