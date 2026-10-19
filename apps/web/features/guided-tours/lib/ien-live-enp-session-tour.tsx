import type { Tour } from "nextstepjs"

import { IEN_LIVE_ENP_SESSION_TOUR, tourAnchors } from "@/features/guided-tours/lib/tour-ids"
import { tourIcon } from "@/features/guided-tours/lib/tour-step-icons"

const pageStepOptions = {
	pointerPadding: 4,
	pointerRadius: 8,
} as const

const dialogStepOptions = {
	pointerPadding: 6,
	pointerRadius: 8,
} as const

/** ENP IEN live-signing session — QuickSign flow after quote acceptance (non pre-signed). */
export const ienLiveEnpSessionTour: Tour = {
	tour: IEN_LIVE_ENP_SESSION_TOUR,
	steps: [
		{
			...pageStepOptions,
			icon: tourIcon.rocket,
			title: "Open IEN session",
			content:
				"After the principal pays, open the approved upload from Document reviews to start the in-person signing session.",
			selector: `#${tourAnchors.ienOpenSessionBtn}`,
			side: "top",
		},
		{
			...dialogStepOptions,
			icon: tourIcon.flash,
			title: "Initiate signing process",
			content:
				"Create the Blockchain signing project for this document before you can plot signature fields.",
			selector: `#${tourAnchors.ienInitiateSigning}`,
			side: "bottom",
		},
		{
			...dialogStepOptions,
			icon: tourIcon.signature,
			title: "Plot signatures",
			content:
				"The IEN session flow guides you through plotting fields and sending signing links for live IEN documents.",
			selector: `#${tourAnchors.ienPlotPanel}`,
			side: "bottom",
		},
		{
			...dialogStepOptions,
			icon: tourIcon.users,
			title: "Review signers",
			content:
				"ENP and the review client are locked from your quote. Fill in any additional client, ENP, or witness slots before plotting signature fields.",
			selector: `#${tourAnchors.ienAddWitnesses}`,
			side: "bottom",
		},
		{
			...dialogStepOptions,
			icon: tourIcon.location,
			title: "Plot signature",
			content:
				"Open the signature plotter and place signature and date fields for the principal and any witnesses.",
			selector: `#${tourAnchors.ienPlotSignature}`,
			side: "top",
		},
		{
			...dialogStepOptions,
			icon: tourIcon.verified,
			title: "Confirm plotting",
			content:
				"Confirm only after every signer has signature and date fields placed on the document.",
			selector: `#${tourAnchors.ienPlotConfirmYes}`,
			side: "top",
		},
		{
			...dialogStepOptions,
			icon: tourIcon.upload,
			title: "Send sign links",
			content:
				"Send signing links to the principal and witnesses. Each signer receives a link by email as well.",
			selector: `#${tourAnchors.ienSendSignLinks}`,
			side: "top",
		},
		{
			...dialogStepOptions,
			icon: tourIcon.smartphone,
			title: "Principal signing link",
			content:
				"Share the QR code or direct link with the principal so they can sign on their phone during the visit.",
			selector: `#${tourAnchors.ienPrincipalSigningQr}`,
			side: "top",
		},
		{
			...dialogStepOptions,
			icon: tourIcon.pen,
			title: "ENP signature",
			content:
				"After the principal and witnesses finish, sign as notary (ENP) to apply the seal and certificate.",
			selector: `#${tourAnchors.ienEnpSign}`,
			side: "top",
		},
		{
			...dialogStepOptions,
			icon: tourIcon.shield,
			title: "Liveness & location",
			content:
				"Each signer completes identity liveness and geolocation verification before signing on their device.",
			selector: `#${tourAnchors.ienPresenceGate}`,
			side: "bottom",
		},
		{
			...dialogStepOptions,
			icon: tourIcon.document,
			title: "Notarized document",
			content:
				"When notarization completes, view or download the sealed PDF and open the registry entry.",
			selector: `#${tourAnchors.ienNotarizedActions}`,
			side: "top",
		},
		{
			...dialogStepOptions,
			icon: tourIcon.book,
			title: "Notarial book (ENB)",
			content:
				"Send ENB signing links so the principal can sign the electronic notarial book to complete the session.",
			selector: `#${tourAnchors.ienEnbSection}`,
			side: "top",
		},
	],
}
