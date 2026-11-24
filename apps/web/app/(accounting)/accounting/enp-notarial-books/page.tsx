import type { Metadata } from "next"

import { AdminEnpNotarialBooksContent } from "@/features/admin/components/admin-enp-notarial-books-content"

export const metadata: Metadata = {
	title: "ENP Notarial Books",
}

export default function AccountingEnpNotarialBooksPage() {
	return (
		<div className="space-y-6">
			<AdminEnpNotarialBooksContent />
		</div>
	)
}
