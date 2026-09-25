import { Suspense } from "react"
import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { EnbAccessRequestContent } from "@/features/enb-access/components/enb-access-request-content"

export const metadata: Metadata = {
	title: "ENB Access",
}

export default function AdminEnbAccessPage() {
	return (
		<div className="space-y-6">
			<PageHeader
				title="Electronic Notarial Book access"
				description="Submit and track virtual ENB inspect or copy requests through the ENF as Electronic Notary Administrator."
			/>
			<Suspense fallback={<p className="text-muted-foreground text-sm">Loading…</p>}>
				<EnbAccessRequestContent />
			</Suspense>
		</div>
	)
}
