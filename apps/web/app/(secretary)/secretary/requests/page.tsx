import { Suspense } from "react"
import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { SecretaryRequestsContent } from "@/features/secretary/components/secretary-requests-content"

export const metadata: Metadata = {
	title: "Secretary Requests",
}

export default function SecretaryRequestsPage() {
	return (
		<div className="space-y-6">
			<PageHeader
				title="Requests"
				description="Needs quote, quote sent, booked appointments, and QuickSign."
			/>
			<Suspense fallback={<p className="text-muted-foreground text-sm">Loading requests…</p>}>
				<SecretaryRequestsContent />
			</Suspense>
		</div>
	)
}
