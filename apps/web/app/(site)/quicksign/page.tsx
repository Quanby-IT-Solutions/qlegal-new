import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"

export const metadata: Metadata = {
	title: "QuickSign",
}

export default function QuickSignPage() {
	return (
		<div className="space-y-6">
			<PageHeader title="QuickSign" description="Quickly sign and send documents for e-signature." />
			<div className="text-muted-foreground rounded-lg border border-dashed p-12 text-center text-sm">
				QuickSign coming soon.
			</div>
		</div>
	)
}
