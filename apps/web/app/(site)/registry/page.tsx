import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"

export const metadata: Metadata = {
	title: "Registry",
}

export default function RegistryPage() {
	return (
		<div className="space-y-6">
			<PageHeader title="Registry" description="Browse and manage your notarized document registry." />
			<div className="text-muted-foreground rounded-lg border border-dashed p-12 text-center text-sm">
				Registry coming soon.
			</div>
		</div>
	)
}
