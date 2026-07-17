import type { Tour } from "nextstepjs"

import { IEN_LIVE_ENP_TOUR, tourAnchors } from "@/features/guided-tours/lib/tour-ids"
import { tourIcon } from "@/features/guided-tours/lib/tour-step-icons"

const pageStepOptions = {
	pointerPadding: 4,
	pointerRadius: 8,
} as const

const dialogStepOptions = {
	pointerPadding: 6,
	pointerRadius: 8,
} as const

/** ENP steps 2–3 of the IEN live demo: approve upload and send quote. */
export const ienLiveEnpTour: Tour = {
	tour: IEN_LIVE_ENP_TOUR,
	steps: [
		{
			...pageStepOptions,
			icon: tourIcon.calendar,
			title: "Appointments",
			content:
				"ENPs open Appointments from the sidebar to review principal uploads and manage sessions.",
			selector: `#${tourAnchors.enpAppointmentsNav}`,
			side: "right",
		},
		{
			...pageStepOptions,
			icon: tourIcon.clipboard,
			title: "Document reviews",
			content:
				"The Document reviews tab lists uploads waiting for approval, quotes to send, and approved sessions.",
			selector: `#${tourAnchors.enpReviewsTab}`,
			side: "bottom",
		},
		{
			...pageStepOptions,
			icon: tourIcon.document,
			title: "Principal upload",
			content:
				"This sample IEN upload uses live signing (not pre-signed). Review the document before approving.",
			selector: `#${tourAnchors.enpTourMockCard}`,
			side: "right",
		},
		{
			...pageStepOptions,
			icon: tourIcon.verified,
			title: "Approve upload",
			content:
				"Click Approve to claim the upload. When you continue, the demo switches to your queue so you can send a quote.",
			selector: `#${tourAnchors.enpTourApproveBtn}`,
			side: "left",
		},
		{
			...pageStepOptions,
			icon: tourIcon.chat,
			title: "Send quote",
			content:
				"The Approve button is now Send quote. Click it next to open the quote dialog with visit times and fees.",
			selector: `#${tourAnchors.enpTourSendQuoteBtn}`,
			side: "left",
		},
		{
			...dialogStepOptions,
			icon: tourIcon.calendar,
			title: "Set up proposed visit times",
			content:
				"Offer five in-person visit options. Your client picks one when they accept the quote.",
			selector: `#${tourAnchors.enpSendQuoteVisitTimes}`,
			side: "right",
		},
		{
			...dialogStepOptions,
			icon: tourIcon.note,
			title: "Session details",
			content: "Set optional session duration and a primary notarial act for the IEN visit.",
			selector: `#${tourAnchors.enpSendQuoteSessionDetails}`,
			side: "right",
		},
		{
			...dialogStepOptions,
			icon: tourIcon.money,
			title: "Documents and fees",
			content: "Confirm the notarial act and fee for each document before sending the quote.",
			selector: `#${tourAnchors.enpSendQuoteDocumentsFees}`,
			side: "left",
		},
		{
			...dialogStepOptions,
			icon: tourIcon.clipboard,
			title: "Notes for the client",
			content: "Add any instructions or context the principal should know before the visit.",
			selector: `#${tourAnchors.enpSendQuoteNotes}`,
			side: "left",
		},
		{
			...dialogStepOptions,
			icon: tourIcon.upload,
			title: "Send quote",
			content:
				"When the quote looks correct, send it. The principal will review and pay before the visit.",
			selector: `#${tourAnchors.enpSendQuoteSubmit}`,
			side: "top",
		},
	],
}
