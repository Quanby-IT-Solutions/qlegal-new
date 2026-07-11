"use client"

import { UploadDocumentDialogTrigger } from "@/features/document-review/components/upload-document-dialog"
import { RenPrincipalSessionDemo } from "@/features/guided-tours/components/ren-principal-session-demo"
import { StartBookNotarizationTourButton } from "@/features/guided-tours/components/start-book-notarization-tour-button"
import { StartIenLivePrincipalQuoteTourButton } from "@/features/guided-tours/components/start-ien-live-principal-quote-tour-button"
import { StartRenPrincipalSessionTourButton } from "@/features/guided-tours/components/start-ren-principal-session-tour-button"
import { tourAnchors } from "@/features/guided-tours/lib/tour-ids"

export function BookNotarizationPageActions() {
	return (
		<div className="flex flex-wrap items-center gap-2">
			<StartBookNotarizationTourButton />
			<StartIenLivePrincipalQuoteTourButton />
			<StartRenPrincipalSessionTourButton />
			<span id={tourAnchors.uploadDocument} className="inline-flex">
				<UploadDocumentDialogTrigger />
			</span>
			<RenPrincipalSessionDemo />
		</div>
	)
}
