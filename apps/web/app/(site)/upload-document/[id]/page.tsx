import { Suspense } from "react"
import type { Metadata } from "next"

import { LoadingState } from "@/core/components/shared-states"
import { DocumentReviewDetailPageContent } from "@/features/document-review/components/document-review-detail-page-content"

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
			<Suspense fallback={<LoadingState message="Loading upload..." />}>
				<DocumentReviewDetailPageContent reviewRequestId={id} />
			</Suspense>
		</div>
	)
}
