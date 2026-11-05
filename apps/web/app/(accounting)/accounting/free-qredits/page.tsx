import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminFreeQreditsContent } from "@/features/admin/components/admin-free-qredits-content"

export const metadata: Metadata = {
	title: "Free Qredits",
}

export default function AccountingFreeQreditsPage() {
	return (
		<div className="space-y-6">
			<PageHeader
				title="Free Qredits"
				description="See which ENPs hold complimentary free Qredits and how free vs purchased Qredits were spent."
			/>
			<AdminFreeQreditsContent />
		</div>
	)
}
