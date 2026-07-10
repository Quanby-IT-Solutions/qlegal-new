import type { Tour } from "nextstepjs"

import { BOOK_NOTARIZATION_TOUR, tourAnchors } from "@/features/guided-tours/lib/tour-ids"

const pageStepOptions = {
	pointerPadding: 4,
	pointerRadius: 8,
} as const

const dialogStepOptions = {
	pointerPadding: 4,
	pointerRadius: 8,
} as const

export const bookNotarizationTour: Tour = {
	tour: BOOK_NOTARIZATION_TOUR,
	steps: [
		{
			...pageStepOptions,
			icon: "🧭",
			title: "Book Notarization",
			content:
				"Open Book Notarization from the sidebar whenever you need to upload documents or track notarization requests.",
			selector: `#${tourAnchors.bookNotarizationNav}`,
			side: "right",
		},
		{
			...pageStepOptions,
			icon: "📄",
			title: "Upload a document",
			content:
				"Click here to start a new upload. A certified notary can review your file and contact you through QLegal.",
			selector: `#${tourAnchors.uploadDocument}`,
			side: "bottom",
		},
		{
			...dialogStepOptions,
			icon: "🎥",
			title: "Choose notarization mode",
			content:
				"Pick remote electronic notarization (REN) for a video session, or in-person electronic notarization (IEN) if you will meet your notary face to face.",
			selector: `#${tourAnchors.notarizationMode}`,
			side: "right",
		},
		{
			...dialogStepOptions,
			icon: "📋",
			title: "Select document type",
			content: "Choose the type of document you are submitting so the notary knows what they are reviewing.",
			selector: `#${tourAnchors.documentType}`,
			side: "right",
		},
		{
			...dialogStepOptions,
			icon: "📝",
			title: "Notes (optional)",
			content:
				"Add context for the notary — deadlines, parties involved, or anything they should know before contacting you.",
			selector: `#${tourAnchors.notesOptional}`,
			side: "right",
		},
		{
			...dialogStepOptions,
			icon: "✍️",
			title: "Pre-signed document",
			content:
				"Check this if you already signed the document and are uploading a scanned copy. Read the confirmation text, then check the box if it applies.",
			selector: `#${tourAnchors.preSignedCheckbox}`,
			side: "left",
		},
		{
			...dialogStepOptions,
			icon: "📎",
			title: "Upload your documents",
			content: "Drag and drop PDF files here or use Select files. You can upload up to 10 PDFs, 20 MB each.",
			selector: `#${tourAnchors.documentUpload}`,
			side: "top",
		},
		{
			...dialogStepOptions,
			icon: "✅",
			title: "Submit upload",
			content:
				"When everything looks correct, submit your upload. A certified notary will review it and reach out in Messages.",
			selector: `#${tourAnchors.submitUpload}`,
			side: "left",
		},
	],
}
