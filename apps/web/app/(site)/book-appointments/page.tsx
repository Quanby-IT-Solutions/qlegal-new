import { Suspense } from "react"
import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { BookNotarizationContent } from "@/features/notary-directory/components/book-notarization-content"
import { BookNotarizationSkeleton } from "@/features/notary-directory/components/book-notarization-skeleton"

export const metadata: Metadata = {
	title: "Book Appointment",
}

export default function BookAppointmentsPage() {
	return (
		<div className="space-y-6">
			<PageHeader
				title="Book Appointment"
				description="Upload documents for notarization, track sessions, and manage your appointments. Choose remote (REN) or in-person (IEN) review — your notary validates the document and either sends a quote for a video session or approves it for QuickSign."
			/>
			<Suspense fallback={<BookNotarizationSkeleton />}>
				<BookNotarizationContent />
			</Suspense>
		</div>
	)
}
