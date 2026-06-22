import type { Metadata } from "next"
import { Suspense } from "react"

import { PageHeader } from "@/core/components/page-header"
import { UploadDocumentDialogTrigger } from "@/features/document-review/components/upload-document-dialog"
import { BookNotarizationContent } from "@/features/notary-directory/components/book-notarization-content"

export const metadata: Metadata = {
	title: "Book Notarization",
}

export default function FindNotaryPage() {
	return (
		<div className="space-y-6">
			<PageHeader
				title="Book Notarization"
				description="Upload documents for notarization or search for an electronic notary public. Choose remote (REN) or in-person (IEN) review — your notary validates the document and either sends a quote for a video session or approves it for QuickSign."
				actions={<UploadDocumentDialogTrigger />}
			/>
			<Suspense fallback={<p className="text-muted-foreground text-sm">Loading…</p>}>
				<BookNotarizationContent />
			</Suspense>
		</div>
	)
}
