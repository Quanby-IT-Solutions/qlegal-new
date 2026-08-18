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
				description="Review client documents, message the client, and send firm quotes with five availability times."
			/>
			<SecretaryRequestsContent />
		</div>
	)
}
