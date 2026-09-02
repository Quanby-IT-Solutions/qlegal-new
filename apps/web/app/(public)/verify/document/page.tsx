import { Suspense } from "react"
import type { Metadata } from "next"

import { VerifyDocumentContent } from "@/features/document-verification/components/verify-document-content"

export const metadata: Metadata = {
	title: "Verify a Notarized Document",
	description:
		"Verify the authenticity of a notarized document issued through Quanby Legal using DocOnChain DOC Verify and electronic notarial record details.",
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
