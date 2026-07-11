import type { Tour } from "nextstepjs"

import { REN_LIVE_PRINCIPAL_SESSION_TOUR, tourAnchors } from "@/features/guided-tours/lib/tour-ids"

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
			icon: "📅",
			title: "Go to Appointments",
			content:
				"Your confirmed remote booking shows here in Book Notarization. Open Appointments to reach the scheduled session.",
			selector: `#${tourAnchors.renPrincipalGoToAppts}`,
			side: "left",
		},
		{
			...pageStepOptions,
			icon: "🎥",
			title: "Join meeting",
			content:
				"Once the session is live, join the encrypted meeting. This opens the lobby for your identity and location checks.",
			selector: `#${tourAnchors.renPrincipalJoinBtn}`,
			side: "left",
		},
		{
			...pageStepOptions,
			icon: "🛡️",
			title: "Liveness & geolocation",
			content:
				"Run the selfie liveness check, then confirm your location. We check for VPN/proxy before verifying you are in the Philippines.",
			selector: `#${tourAnchors.renPrincipalLobbyChecks}`,
			side: "top",
		},
		{
			...pageStepOptions,
			icon: "🔒",
			title: "Enter meeting",
			content:
				"After liveness and location are verified, enter the encrypted room to meet the notary face-to-face.",
			selector: `#${tourAnchors.renPrincipalEnterBtn}`,
			side: "top",
		},
		{
			...dialogStepOptions,
			icon: "✍️",
			title: "Sign Document",
			content:
				"When it is your turn, open the document in DocOnChain and place your signature on the plotted fields.",
			selector: `#${tourAnchors.renPrincipalSignBtn}`,
			side: "left",
		},
		{
			...dialogStepOptions,
			icon: "📝",
			title: "Yes, I signed",
			content:
				"After you finish signing in DocOnChain, confirm here so the notary can continue and complete the notarization.",
			selector: `#${tourAnchors.renPrincipalSignConfirmYes}`,
			side: "top",
		},
		{
			...pageStepOptions,
			icon: "📖",
			title: "Sign notarial book",
			content:
				"Rule §4 requires each principal to sign the Electronic Notarial Book (ENB) entry. Open it from the session header.",
			selector: `#${tourAnchors.renPrincipalSignBookBtn}`,
			side: "bottom",
		},
		{
			...dialogStepOptions,
			icon: "🖋️",
			title: "Sign the notarial book",
			content:
				"Read the notarial acknowledgment and tick the confirmation, then draw your signature in the box on the right.",
			selector: `#${tourAnchors.renPrincipalSignBookEntry}`,
			side: "bottom",
		},
		{
			...dialogStepOptions,
			icon: "✅",
			title: "Sign entry",
			content:
				"Once you have acknowledged and drawn your signature, submit the entry to complete your electronic notarial book record.",
			selector: `#${tourAnchors.renPrincipalSignEntryBtn}`,
			side: "bottom",
		},
	],
}
