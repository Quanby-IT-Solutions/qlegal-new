import type { Tour } from "nextstepjs"

import { brand } from "@/core/brand/brand"
import { BOOK_NOTARIZATION_TOUR, tourAnchors } from "@/features/guided-tours/lib/tour-ids"
import { tourIcon } from "@/features/guided-tours/lib/tour-step-icons"

const pageStepOptions = {
	pointerPadding: 4,
	pointerRadius: 8,
} as const

/** Prefer top/bottom inside dialogs — left/right has no room on mobile/tablet. */
const dialogStepOptions = {
	pointerPadding: 4,
	pointerRadius: 8,
} as const

export const bookNotarizationTour: Tour = {
	tour: BOOK_NOTARIZATION_TOUR,
	steps: [
		{
			...pageStepOptions,
			icon: tourIcon.compass,
			title: "Transactions",
			content:
				"Open Transactions from the sidebar whenever you need to upload documents for notarization, book a consultation, or track a request.",
			selector: `#${tourAnchors.bookNotarizationNav}`,
			side: "bottom",
		},
		{
			...pageStepOptions,
			icon: tourIcon.document,
			title: "Upload a document",
			content: `Click here to start a new upload. A certified notary can review your file and contact you through ${brand.shortName}.`,
			selector: `#${tourAnchors.uploadDocument}`,
			side: "bottom",
		},
		{
			...dialogStepOptions,
			icon: tourIcon.upload,
			title: "Upload your documents",
			content:
				"Step 1 is just your files: drag and drop PDFs here or use Choose files, then continue. Your notary will classify each document when they review your upload.",
			selector: `#${tourAnchors.documentUpload}`,
			side: "top",
		},
		{
			...dialogStepOptions,
			icon: tourIcon.users,
			title: "Single or multiple parties",
			content:
				"On the next step, choose whether only you sign the document or several parties sign it. For this demo, we'll continue with a single party.",
			selector: `#${tourAnchors.uploadPartyStructure}`,
			side: "bottom",
		},
		{
			...dialogStepOptions,
			icon: tourIcon.video,
			title: "Choose notarization mode",
			content:
				"Step 2 holds your document details. For this IEN demo, choose In-person (IEN). You will meet your notary face to face for live signing during the session.",
			selector: `#${tourAnchors.notarizationMode}`,
			side: "bottom",
		},
		{
			...dialogStepOptions,
			icon: tourIcon.verified,
			title: "Submit upload",
			content:
				"When everything looks correct, submit your upload. A certified notary will review it and reach out in Messages.",
			selector: `#${tourAnchors.submitUpload}`,
			// top-right keeps the card above the footer actions without sliding off the right edge
			side: "top-right",
		},
	],
}
