import { PageHeader } from "@/core/components/page-header"
import { BookNotarizationSkeleton } from "@/features/notary-directory/components/book-notarization-skeleton"

export default function BookAppointmentsLoading() {
	return (
		<div className="space-y-6">
			<PageHeader
				title="Notarize"
				description="Upload documents for notarization, track sessions, and manage your appointments. Choose remote (REN), in-person (IEN), or hybrid review — your notary validates the document and either sends a quote for a video session or approves it for an IEN session."
			/>
			<BookNotarizationSkeleton />
		</div>
	)
}
