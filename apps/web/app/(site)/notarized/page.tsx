import { Suspense } from "react"
import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { SignedContent } from "@/features/signed/components/signed-content"

export const metadata: Metadata = {
	title: "Notarized",
}

export default function SignedPage() {
	return (
		<div className="space-y-6">
			<PageHeader
				title="Notarized"
				description="View and download your notarized documents, or request a certified true copy from your notary."
			/>
			<Suspense
				fallback={<p className="text-muted-foreground text-sm">Loading notarized documents…</p>}
			>
				<SignedContent />
			</Suspense>
		</div>
	)
}
