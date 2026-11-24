import { Suspense } from "react"
import type { Metadata } from "next"

import { brand } from "@/core/brand/brand"
import { VerifyDocumentContent } from "@/features/document-verification/components/verify-document-content"

export const metadata: Metadata = {
	title: "Verify Notarized Document",
	description: `Verify the authenticity of a notarized document issued through ${brand.shortName} using blockchain verification.`,
	alternates: { canonical: "/verify/document" },
}

export default function VerifyDocumentPage() {
	return (
		<div className="py-4 sm:py-6 lg:py-8">
			<Suspense fallback={<p className="text-muted-foreground text-sm">Loading…</p>}>
				<VerifyDocumentContent />
			</Suspense>
		</div>
	)
}
