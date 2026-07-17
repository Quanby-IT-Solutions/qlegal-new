"use client"

import { UploadDocumentDialogTrigger } from "@/features/document-review/components/upload-document-dialog"
import { tourAnchors } from "@/features/guided-tours/lib/tour-ids"

export function BookNotarizationPageActions() {
	return (
		<span id={tourAnchors.uploadDocument} className="inline-flex">
			<UploadDocumentDialogTrigger />
		</span>
	)
}
