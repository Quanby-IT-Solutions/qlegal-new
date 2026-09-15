import { Suspense } from "react"
import type { Metadata } from "next"

import { SecretaryRequestsContent } from "@/features/secretary/components/secretary-requests-content"

export const metadata: Metadata = {
	title: "Secretary Requests",
}

export default function SecretaryRequestsPage() {
	return (
		<Suspense fallback={<p className="text-muted-foreground text-sm">Loading requests…</p>}>
			<SecretaryRequestsContent />
		</Suspense>
	)
}
