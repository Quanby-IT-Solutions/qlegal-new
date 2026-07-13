import type { Tour } from "nextstepjs"

import { CLIENT_DASHBOARD_TOUR, tourAnchors } from "@/features/guided-tours/lib/tour-ids"
import { tourIcon } from "@/features/guided-tours/lib/tour-step-icons"

const navStepOptions = {
	pointerPadding: 6,
	pointerRadius: 10,
	side: "right",
} as const

export const clientDashboardTour: Tour = {
	tour: CLIENT_DASHBOARD_TOUR,
	steps: [
		{
			...navStepOptions,
			icon: tourIcon.home,
			title: "Dashboard",
			content:
				"Your home base. See action items, document progress, payments and receipts, your next session, and identity verification status at a glance.",
			selector: `#${tourAnchors.sidebarDashboard}`,
		},
		{
			...navStepOptions,
			icon: tourIcon.note,
			title: "Legal Templates",
			content:
				"Browse ready-made legal document templates. Pick one, fill in your details, and download it so it's ready to send for notarization.",
			selector: `#${tourAnchors.sidebarLegalTemplates}`,
		},
		{
			...navStepOptions,
			icon: tourIcon.pen,
			title: "Book Notarization",
			content:
				"Start a new notarization here. Upload your document and choose a remote (REN) video session or in-person (IEN) signing with a certified notary.",
			selector: `#${tourAnchors.bookNotarizationNav}`,
		},
		{
			...navStepOptions,
			icon: tourIcon.calendar,
			title: "Appointments",
			content:
				"View, schedule, and join your notarization sessions. Track upcoming, active, and completed appointments, and enter meetings when they start.",
			selector: `#${tourAnchors.sidebarAppointments}`,
		},
		{
			...navStepOptions,
			icon: tourIcon.video,
			title: "Recordings",
			content:
				"Watch the recorded video of your completed remote online notarization sessions, kept securely as part of your legal record.",
			selector: `#${tourAnchors.sidebarRecordings}`,
		},
		{
			...navStepOptions,
			icon: tourIcon.signature,
			title: "Signed",
			content:
				"Find and download your finished, notarized documents along with their certificates once signing is complete.",
			selector: `#${tourAnchors.sidebarSigned}`,
		},
		{
			...navStepOptions,
			icon: tourIcon.shield,
			title: "ENB Access",
			content:
				"Request and manage access to your Electronic Notarial Book entries — the official record of each notarization performed for you.",
			selector: `#${tourAnchors.sidebarEnbAccess}`,
		},
		{
			...navStepOptions,
			icon: tourIcon.chat,
			title: "Messages",
			content:
				"Chat directly with your notary to ask questions and follow up on documents. Unread messages show a badge on this item.",
			selector: `#${tourAnchors.sidebarMessages}`,
		},
		{
			...navStepOptions,
			icon: tourIcon.sparkles,
			title: "Contract Copilot",
			content:
				"Get AI-powered help understanding and drafting contracts before you send them for notarization. Ask questions and refine your document in plain language.",
			selector: `#${tourAnchors.sidebarContractCopilot}`,
		},
	],
}
