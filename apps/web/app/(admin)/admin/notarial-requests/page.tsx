import { Suspense } from "react"
import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminNotarialRequestsContent } from "@/features/notarial-requests/components/admin-notarial-requests-content"

export const metadata: Metadata = {
	title: "Notarial Requests",
}

export default function AdminNotarialRequestsPage() {
	return (
		<div className="space-y-6">
			<PageHeader
				title="Notarial requests"
				description="Certified true copy requests filed from Notarial Request: ENP decision, payment, final approval or decline."
			/>
			<Suspense fallback={<p className="text-muted-foreground text-sm">Loading…</p>}>
				<AdminNotarialRequestsContent />
			</Suspense>
		</div>
	)
}
