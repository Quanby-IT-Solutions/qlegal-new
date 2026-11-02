import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminEnpNotarialBooksContent } from "@/features/admin/components/admin-enp-notarial-books-content"

export const metadata: Metadata = {
	title: "ENP notarial books",
}

export default function AccountingEnpNotarialBooksPage() {
	return (
		<div className="space-y-6">
			<PageHeader
				title="ENP notarial books"
				description="Open each Electronic Notary Public's book of account and export the same ledger they print. Use this with ENP Qredit usage to reconcile session charges against completed, incomplete, and void entries."
			/>
			<AdminEnpNotarialBooksContent />
		</div>
	)
}
