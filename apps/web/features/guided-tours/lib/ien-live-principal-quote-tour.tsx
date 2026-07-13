import type { Tour } from "nextstepjs"

import { IEN_LIVE_PRINCIPAL_QUOTE_TOUR, tourAnchors } from "@/features/guided-tours/lib/tour-ids"
import { tourIcon } from "@/features/guided-tours/lib/tour-step-icons"

const pageStepOptions = {
	pointerPadding: 4,
	pointerRadius: 8,
} as const

const dialogStepOptions = {
	pointerPadding: 4,
	pointerRadius: 8,
} as const

/** Principal steps 4–5 of the IEN live demo: review quote and pay. */
export const ienLivePrincipalQuoteTour: Tour = {
	tour: IEN_LIVE_PRINCIPAL_QUOTE_TOUR,
	steps: [
		{
			...pageStepOptions,
			icon: tourIcon.compass,
			title: "Book Notarization",
			content:
				"After your ENP sends a quote, return to Book Notarization to review and pay for your IEN session.",
			selector: `#${tourAnchors.bookNotarizationNav}`,
			side: "right",
		},
		{
			...pageStepOptions,
			icon: tourIcon.chat,
			title: "Quoted uploads",
			content: "Open the Quoted tab to find uploads with a notary quote waiting for your response.",
			selector: `#${tourAnchors.principalQuotedTab}`,
			side: "bottom",
		},
		{
			...pageStepOptions,
			icon: tourIcon.document,
			title: "Your quoted upload",
			content:
				"This sample upload shows an IEN quote from your notary. Live signing — you will sign during the visit.",
			selector: `#${tourAnchors.principalDemoCard}`,
			side: "right",
		},
		{
			...pageStepOptions,
			icon: tourIcon.search,
			title: "Review quote",
			content: "Open the quote to see proposed visit times, fees, and any notes from your notary.",
			selector: `#${tourAnchors.principalReviewQuoteBtn}`,
			side: "left",
		},
		{
			...dialogStepOptions,
			icon: tourIcon.calendar,
			title: "Choose visit time",
			content: "Select one of the proposed in-person visit times that works for you.",
			selector: `#${tourAnchors.principalQuoteSlots}`,
			side: "right",
		},
		{
			...dialogStepOptions,
			icon: tourIcon.creditCard,
			title: "Pay now",
			content: "Pay the quoted notarial fees to confirm your IEN appointment.",
			selector: `#${tourAnchors.principalPayNowBtn}`,
			side: "top",
		},
		{
			...dialogStepOptions,
			icon: tourIcon.bank,
			title: "Payment method",
			content:
				"For IEN sessions you can pay online now or choose to pay cash in person at the visit.",
			selector: `#${tourAnchors.principalPaymentMethod}`,
			side: "right",
		},
		{
			...dialogStepOptions,
			icon: tourIcon.verified,
			title: "Confirm payment",
			content:
				"Complete checkout online, or confirm cash payment if you will pay your notary at the session.",
			selector: `#${tourAnchors.principalConfirmPaymentBtn}`,
			side: "top",
		},
	],
}
