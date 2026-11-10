import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminPostpaidStatementsContent } from "@/features/admin/components/admin-postpaid-statements-content"

export const metadata: Metadata = {
	title: "ENP monthly bills",
}

export default function AccountingPostpaidStatementsPage() {
	return (
		<div className="space-y-6">
			<PageHeader
				title="ENP monthly bills"
				description="Unpaid, partially paid, and paid monthly ENP Qredit invoices. Filter by status, mark offline payments, and view bank-transfer proofs."
			/>
			<AdminPostpaidStatementsContent
				actions={{ markPaid: true, void: false, setLimit: false, liftSuspension: false }}
			/>
		</div>
	)
}
