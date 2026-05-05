import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { RegistryContent } from "@/features/registry/components/registry-content"

export const metadata: Metadata = {
	title: "Registry",
}

export default function RegistryPage() {
	return (
		<div className="space-y-6">
			<PageHeader
				title="Registry"
				description="Browse and manage your notarized document registry."
			/>
			<RegistryContent />
		</div>
	)
}
