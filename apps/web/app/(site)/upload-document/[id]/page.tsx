import { Suspense } from "react"
import type { Metadata } from "next"

import { DocumentReviewDetailPageContent } from "@/features/document-review/components/document-review-detail-page-content"
import { DocumentReviewDetailSkeleton } from "@/features/document-review/components/document-review-detail-skeleton"

export const metadata: Metadata = {
	title: "Upload details",
}

export default async function UploadDocumentDetailsPage({
	params,
}: {
	params: Promise<{ id: string }>
}) {
	const { id } = await params

	return (
		<div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
			<Suspense fallback={<DocumentReviewDetailSkeleton />}>
				<DocumentReviewDetailPageContent reviewRequestId={id} />
			</Suspense>
		</div>
	)
}
