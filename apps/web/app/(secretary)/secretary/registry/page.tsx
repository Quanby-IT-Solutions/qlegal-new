import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { SecretaryRegistryContent } from "@/features/secretary/components/secretary-registry-content"

export const metadata: Metadata = {
	title: "Secretary Registry",
}

export default function SecretaryRegistryPage() {
	return (
		<div className="space-y-6">
			<PageHeader
				title="Registry"
				description="Read-only notarial registry acts for assigned ENPs."
			/>
			<SecretaryRegistryContent />
		</div>
	)
}
