import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { SecretaryEnbAccessContent } from "@/features/secretary/components/secretary-enb-access-content"

export const metadata: Metadata = {
	title: "Secretary ENB Access",
}

export default function SecretaryEnbAccessPage() {
	return (
		<div className="space-y-6">
			<PageHeader
				title="ENB Access"
				description="Read-only ENB access requests for assigned ENPs."
			/>
			<SecretaryEnbAccessContent />
		</div>
	)
}
