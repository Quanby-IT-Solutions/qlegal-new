import type { Metadata } from "next"

import { BillingStatementDetailContent } from "@/features/client-billing/components/billing-statement-detail-content"

export const metadata: Metadata = { title: "Billing statement" }

export default async function BillingStatementPage({
	params,
}: {
	params: Promise<{ statementId: string }>
}) {
	const { statementId } = await params
	return (
		<div className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-6">
			<BillingStatementDetailContent statementId={statementId} />
		</div>
	)
}
