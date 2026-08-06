import type { Tour } from "nextstepjs"

import { REN_LIVE_ENP_SESSION_TOUR, tourAnchors } from "@/features/guided-tours/lib/tour-ids"
import { tourIcon } from "@/features/guided-tours/lib/tour-step-icons"

const pageStepOptions = {
	pointerPadding: 6,
	pointerRadius: 10,
} as const

const dialogStepOptions = {
	pointerPadding: 6,
	pointerRadius: 8,
} as const

/** ENP remote (REN) session — start meeting, verify, then run the signing project live. */
export const ienLiveEnpRenSessionTour: Tour = {
	tour: REN_LIVE_ENP_SESSION_TOUR,
	steps: [
		{
			...pageStepOptions,
			icon: tourIcon.calendar,
			title: "Go to Appointments",
			content:
				"Confirmed remote sessions appear here. This sample REN booking is ready for its scheduled meeting.",
			selector: `#${tourAnchors.renApptCard}`,
			side: "bottom",
		},
		{
			...pageStepOptions,
			icon: tourIcon.video,
			title: "Start meeting",
			content:
				"When it is time, start the encrypted meeting. This opens the session lobby for identity and location checks.",
			selector: `#${tourAnchors.renStartMeetingBtn}`,
			side: "top",
		},
		{
			...pageStepOptions,
			icon: tourIcon.shield,
			title: "Liveness & geolocation",
			content:
				"Run the selfie liveness check, then confirm your location. We check for VPN/proxy before verifying you are in the Philippines.",
			selector: `#${tourAnchors.renLobbyChecks}`,
			side: "top",
		},
		{
			...pageStepOptions,
			icon: tourIcon.lock,
			title: "Start encrypted meeting",
			content:
				"Once liveness and location are verified, open the encrypted room. Recording starts as the session begins.",
			selector: `#${tourAnchors.renStartEncryptedBtn}`,
			side: "top",
		},
		{
			...dialogStepOptions,
			icon: tourIcon.flash,
			title: "Initiate Signing Process",
			content:
				"In the Docs panel, set the notarization fee then create the DocOnChain signing project for the document.",
			selector: `#${tourAnchors.renInitiateSigning}`,
			side: "bottom",
		},
		{
			...dialogStepOptions,
			icon: tourIcon.users,
			title: "Add Signer",
			content:
				"With the project created, add the signers who must sign this instrument during the live session.",
			selector: `#${tourAnchors.renAddSigners}`,
			side: "bottom",
		},
		{
			...dialogStepOptions,
			icon: tourIcon.verified,
			title: "Select Signers",
			content:
				"Step 1 of 3 — choose who must sign this instrument. The ENP is added as the notary automatically.",
			selector: `#${tourAnchors.renSelectSigners}`,
			side: "top",
		},
		{
			...dialogStepOptions,
			icon: tourIcon.justice,
			title: "Assign Roles",
			content:
				"Step 2 of 3 — assign Principal or Witness to each signer. The ENP is excluded here since they sign as notary.",
			selector: `#${tourAnchors.renAssignRoles}`,
			side: "top",
		},
		{
			...dialogStepOptions,
			icon: tourIcon.sort,
			title: "Set Signing Order",
			content: "Step 3 of 3 — order the signing sequence, then save. The notary always signs last.",
			selector: `#${tourAnchors.renSigningOrder}`,
			side: "top",
		},
		{
			...dialogStepOptions,
			icon: tourIcon.signature,
			title: "Plot signatures",
			content:
				"Open the plotter to place signature and date fields for each signer on the document in DocOnChain.",
			selector: `#${tourAnchors.renPlotFields}`,
			side: "bottom",
		},
		{
			...dialogStepOptions,
			icon: tourIcon.note,
			title: "Yes, I plotted",
			content:
				"After every signer has signature and date fields placed, confirm plotting to open signing for the session.",
			selector: `#${tourAnchors.renPlotConfirmYes}`,
			side: "top",
		},
		{
			...dialogStepOptions,
			icon: tourIcon.pen,
			title: "ENP signs the document",
			content:
				"The notary signs last. Once every principal and witness has signed, it becomes your turn — sign the document to complete the notarization.",
			selector: `#${tourAnchors.renEnpSignBtn}`,
			side: "top",
		},
		{
			...dialogStepOptions,
			icon: tourIcon.download,
			title: "View & download",
			content:
				"With all signatures applied, the notarized document is finalized. You can view it or download the signed copy anytime.",
			selector: `#${tourAnchors.renDownloadDoc}`,
			side: "top",
		},
		{
			...pageStepOptions,
			icon: tourIcon.flag,
			title: "End session",
			content:
				"After the notarization is complete and the document is downloaded, end the session to close the encrypted meeting and finalize the record.",
			selector: `#${tourAnchors.renEndSession}`,
			side: "bottom",
		},
	],
}
