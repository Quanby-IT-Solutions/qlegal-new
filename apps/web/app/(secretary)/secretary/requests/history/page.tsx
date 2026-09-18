import { Suspense } from "react"
import type { Metadata } from "next"

import { SecretaryHistoryContent } from "@/features/secretary/components/secretary-history-content"

export const metadata: Metadata = {
	title: "Request history",
}

export default function SecretaryRequestHistoryPage() {
	return (
		<Suspense fallback={<p className="text-muted-foreground text-sm">Loading request history…</p>}>
			<SecretaryHistoryContent />
		</Suspense>
	)
}
