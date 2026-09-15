import { Suspense } from "react"
import type { Metadata } from "next"

import { Spinner } from "@/core/components/ui/spinner"
import { DocusignEmbeddedReturnClient } from "@/features/quicksign/components/docusign-embedded-return-client"

export const metadata: Metadata = {
	title: "DocuSign - returning to IEN Session",
}

/**
 * DocuSign embedded sender/recipient views redirect here after Send / Finish.
 * Legacy route. Notifies the opener IEN session tab, if any, and closes this window.
 */
export default function DocusignEmbeddedReturnPage() {
	return (
		<Suspense
			fallback={
				<main className="bg-background text-muted-foreground flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center">
					<Spinner className="size-6" />
					<p className="text-sm">Returning to IEN Session...</p>
				</main>
			}
		>
			<DocusignEmbeddedReturnClient />
		</Suspense>
	)
}
