import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminPostpaidStatementsContent } from "@/features/admin/components/admin-postpaid-statements-content"

export const metadata: Metadata = {
	title: "ENP billing statements",
}

export default function AccountingPostpaidStatementsPage() {
	return (
		<div className="space-y-6">
			<PageHeader
				title="ENP billing statements"
				description="Monthly postpaid Qredit invoices issued to each Electronic Notary Public. Filter by ENP or status, and record offline payments."
			/>
			<AdminPostpaidStatementsContent
				actions={{
					markPaid: true,
					void: false,
					setLimit: false,
					liftSuspension: false,
				}}
			/>
		</div>
	)
}
