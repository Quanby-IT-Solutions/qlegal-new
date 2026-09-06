import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminTokenTransactionsContent } from "@/features/admin/components/admin-token-transactions-content"

export const metadata: Metadata = {
	title: "Token transactions",
}

export default function AccountingTokenTransactionsPage() {
	return (
		<div className="space-y-6">
			<PageHeader
				title="Token transactions"
				description="Purchases, KYC, liveness, LiveKit, documents, and debt repayments across all wallets."
			/>
			<AdminTokenTransactionsContent />
		</div>
	)
}
