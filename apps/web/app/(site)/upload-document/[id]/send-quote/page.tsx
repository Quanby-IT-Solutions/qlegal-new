import { Suspense } from "react"
import type { Metadata } from "next"

import { DocumentReviewDetailSkeleton } from "@/features/document-review/components/document-review-detail-skeleton"
import { SendQuotePageContent } from "@/features/document-review/components/send-quote-page-content"

export const metadata: Metadata = {
	title: "Send quote",
}

export default async function SendQuotePage({ params }: { params: Promise<{ id: string }> }) {
	const { id } = await params

	return (
		<Suspense fallback={<DocumentReviewDetailSkeleton />}>
			<SendQuotePageContent reviewRequestId={id} />
		</Suspense>
	)
}
