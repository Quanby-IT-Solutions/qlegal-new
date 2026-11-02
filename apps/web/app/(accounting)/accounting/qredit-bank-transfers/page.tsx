import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminQreditBankTransfersContent } from "@/features/admin/components/admin-qredit-bank-transfers-content"

export const metadata: Metadata = {
	title: "Qredit bank transfers",
}

export default function AccountingQreditBankTransfersPage() {
	return (
		<div className="space-y-6">
			<PageHeader
				title="Qredit bank transfers"
				description="ENP Qredit purchases and postpaid statements paid by bank transfer to Quanby. Check the receipt against Quanby's account, then confirm or reject with a reason."
			/>
			<AdminQreditBankTransfersContent />
		</div>
	)
}
