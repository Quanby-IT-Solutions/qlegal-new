import { Suspense } from "react"
import type { Metadata } from "next"

import { Spinner } from "@/core/components/ui/spinner"
import { AdobeSignEmbeddedReturnClient } from "@/features/quicksign/components/adobe-sign-embedded-return-client"

export const metadata: Metadata = {
	title: "Adobe Sign — returning to QuickSign",
}

/**
 * Adobe Sign's postSignOption redirect (sign step only) lands here after a
 * signer completes their part. Notifies the opener QuickSign tab (if any)
 * and closes this window. The plot/Authoring step has no equivalent
 * redirect — see AdobeSignService.createEmbeddedAuthoringView.
 */
export default function AdobeSignEmbeddedReturnPage() {
	return (
		<Suspense
			fallback={
				<main className="bg-background text-muted-foreground flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center">
					<Spinner className="size-6" />
					<p className="text-sm">Returning to QuickSign…</p>
				</main>
			}
		>
			<AdobeSignEmbeddedReturnClient />
		</Suspense>
	)
}
