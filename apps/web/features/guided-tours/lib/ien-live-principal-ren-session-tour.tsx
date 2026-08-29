import type { Tour } from "nextstepjs"

import { PRESIGNED_ENB_SIGN_BUTTON_LABEL } from "@/features/appointments/lib/labels"
import { REN_LIVE_PRINCIPAL_SESSION_TOUR, tourAnchors } from "@/features/guided-tours/lib/tour-ids"
import { tourIcon } from "@/features/guided-tours/lib/tour-step-icons"

const pageStepOptions = {
	pointerPadding: 6,
	pointerRadius: 10,
} as const

const dialogStepOptions = {
	pointerPadding: 6,
	pointerRadius: 8,
} as const

/** Principal remote (REN) session — join the meeting, verify identity, then sign live. */
export const ienLivePrincipalRenSessionTour: Tour = {
	tour: REN_LIVE_PRINCIPAL_SESSION_TOUR,
	steps: [
		{
			...pageStepOptions,
			icon: tourIcon.calendar,
			title: "Go to Appointments",
			content:
				"Your confirmed remote booking shows here in Book Appointment. Open the Appointments tab to reach the scheduled session.",
			selector: `#${tourAnchors.renPrincipalGoToAppts}`,
			side: "bottom",
		},
		{
			...pageStepOptions,
			icon: tourIcon.video,
			title: "Join meeting",
			content:
				"Once the session is live, join the encrypted meeting. This opens the lobby for your identity and location checks.",
			selector: `#${tourAnchors.renPrincipalJoinBtn}`,
			side: "top",
		},
		{
			...pageStepOptions,
			icon: tourIcon.shield,
			title: "Liveness & geolocation",
			content:
				"Run the selfie liveness check, then confirm your location. We check for VPN/proxy before verifying you are in the Philippines.",
			selector: `#${tourAnchors.renPrincipalLobbyChecks}`,
			side: "top",
		},
		{
			...pageStepOptions,
			icon: tourIcon.lock,
			title: "Enter meeting",
			content:
				"After liveness and location are verified, enter the encrypted room to meet the notary face-to-face.",
			selector: `#${tourAnchors.renPrincipalEnterBtn}`,
			side: "top",
		},
		{
			...dialogStepOptions,
			icon: tourIcon.signature,
			title: "Sign Document",
			content:
				"When it is your turn, open the document in DocOnChain and place your signature on the plotted fields.",
			selector: `#${tourAnchors.renPrincipalSignBtn}`,
			side: "top",
		},
		{
			...dialogStepOptions,
			icon: tourIcon.note,
			title: "Yes, I signed",
			content:
				"After you finish signing in DocOnChain, confirm here so the notary can continue and complete the notarization.",
			selector: `#${tourAnchors.renPrincipalSignConfirmYes}`,
			side: "top",
		},
		{
			...pageStepOptions,
			icon: tourIcon.book,
			title: PRESIGNED_ENB_SIGN_BUTTON_LABEL,
			content:
				"Rule §4 requires each principal to sign the Electronic Notarial Book (ENB) entry. Open it from the session header.",
			selector: `#${tourAnchors.renPrincipalSignBookBtn}`,
			side: "bottom",
		},
		{
			...dialogStepOptions,
			icon: tourIcon.pen,
			title: "Sign the notarial book",
			content:
				"Read the notarial acknowledgment and tick the confirmation, then draw your signature in the box on the right.",
			selector: `#${tourAnchors.renPrincipalSignBookEntry}`,
			side: "bottom",
		},
		{
			...dialogStepOptions,
			icon: tourIcon.verified,
			title: "Sign entry",
			content:
				"Once you have acknowledged and drawn your signature, submit the entry to complete your electronic notarial book record.",
			selector: `#${tourAnchors.renPrincipalSignEntryBtn}`,
			side: "top-right",
		},
	],
}
