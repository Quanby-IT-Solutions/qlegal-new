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
				title="ENB Access"
				description="Request inspection of an Electronic Notarial Book. The ENP grants or refuses each request."
			/>
			<EnbAccessRequestContent />
		</div>
	)
}
