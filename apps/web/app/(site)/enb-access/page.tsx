import { Suspense } from "react"
import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { EnbAccessPageContent } from "@/features/enb-access/components/enb-access-page-content"

export const metadata: Metadata = {
	title: "ENB Access",
}

export default function EnbAccessPage() {
	return (
		<div className="space-y-6">
			<PageHeader
				title="Electronic Notarial Book access"
				description="Review inspect, copy, and certified true copy requests, or submit a virtual ENB access request through the ENF."
			/>
			<Suspense fallback={<p className="text-muted-foreground text-sm">Loading…</p>}>
				<EnbAccessPageContent />
			</Suspense>
		</div>
	)
}
