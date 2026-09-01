import type { Tour } from "nextstepjs"

import { ENP_DASHBOARD_TOUR, tourAnchors } from "@/features/guided-tours/lib/tour-ids"
import { tourIcon } from "@/features/guided-tours/lib/tour-step-icons"

const navStepOptions = {
	pointerPadding: 6,
	pointerRadius: 10,
	/** bottom works for desktop rail and mobile/tablet nav sheets */
	side: "bottom",
} as const

/** Walks a certified ENP through each item in the ENP Portal sidebar. */
export const enpDashboardTour: Tour = {
	tour: ENP_DASHBOARD_TOUR,
	steps: [
		{
			...navStepOptions,
			icon: tourIcon.home,
			title: "Dashboard",
			content:
				"Your ENP home base. Track certification, KYC, and Supreme Court commission status, plus shortcuts to appointments and IEN sessions at a glance.",
			selector: `#${tourAnchors.enpSidebarDashboard}`,
		},
		{
			...navStepOptions,
			icon: tourIcon.calendar,
			title: "Appointments",
			content:
				"Manage and conduct your notarization sessions. Review client requests, send quotes, then start or join the in-person (IEN) or remote (REN) meeting.",
			selector: `#${tourAnchors.enpAppointmentsNav}`,
		},
		{
			...navStepOptions,
			icon: tourIcon.video,
			title: "Recordings",
			content:
				"Access the recorded video of the remote online notarization sessions you performed, retained securely as part of the legal record.",
			selector: `#${tourAnchors.enpSidebarRecordings}`,
		},
		{
			...navStepOptions,
			icon: tourIcon.book,
			title: "Notarial Book (ENB)",
			content:
				"Your Electronic Notarial Book (ENB) — the official register of every notarial act you perform, with entries and signatures kept for the record.",
			selector: `#${tourAnchors.enpSidebarNotarialBook}`,
		},
		{
			...navStepOptions,
			icon: tourIcon.key,
			title: "ENB Access",
			content:
				"Review and respond to client requests to access their notarial book entries. Grant or deny access and keep an audit trail of every request.",
			selector: `#${tourAnchors.enpSidebarEnbAccess}`,
		},
		{
			...navStepOptions,
			icon: tourIcon.note,
			title: "Templates",
			content:
				"Browse ready-made legal document templates you can share with clients or use to speed up preparing documents for notarization.",
			selector: `#${tourAnchors.enpSidebarLegalTemplates}`,
		},
		{
			...navStepOptions,
			icon: tourIcon.chat,
			title: "Messages",
			content:
				"Chat directly with clients to clarify documents and coordinate sessions. Unread messages show a badge on this item.",
			selector: `#${tourAnchors.enpSidebarMessages}`,
		},
		// Contract Agent is temporarily disabled on the public branch.
		// {
		// 	...navStepOptions,
		// 	icon: tourIcon.sparkles,
		// 	title: "Contract Agent",
		// 	content:
		// 		"Use the AI assistant to review, summarize, and draft contracts quickly before you notarize them — all in plain language.",
		// 	selector: `#${tourAnchors.enpSidebarContractCopilot}`,
		// },
	],
}
