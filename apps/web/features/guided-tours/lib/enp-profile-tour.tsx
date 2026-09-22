import type { Tour } from "nextstepjs"

import { ENP_PROFILE_TOUR, tourAnchors } from "@/features/guided-tours/lib/tour-ids"
import { tourIcon } from "@/features/guided-tours/lib/tour-step-icons"

const sectionStepOptions = {
	pointerPadding: 8,
	pointerRadius: 12,
	side: "bottom",
} as const

const fieldStepOptions = {
	pointerPadding: 6,
	pointerRadius: 8,
	side: "bottom",
} as const

/** Walks an ENP through every section of their profile, field by field for notarial credentials. */
export const enpProfileTour: Tour = {
	tour: ENP_PROFILE_TOUR,
	steps: [
		{
			...sectionStepOptions,
			icon: tourIcon.license,
			title: "Account type",
			content:
				"Your ENP badge confirms your account type. Hover it any time to see what this role unlocks on the platform.",
			selector: `#${tourAnchors.profileAccountType}`,
		},
		{
			...sectionStepOptions,
			icon: tourIcon.creditCard,
			title: "Available Qredits",
			content:
				"This balance is used for notarization sessions at 1 Qredit per signer (including you). Use Buy Qredits when you need to top up.",
			selector: `#${tourAnchors.profileTokens}`,
		},
		{
			...sectionStepOptions,
			icon: tourIcon.verified,
			title: "Identity verification (KYC)",
			content:
				"Your identity is verified through HyperVerge. This status and the government ID expiration date are pulled from your verified ID — re-verify if your physical ID no longer matches.",
			selector: `#${tourAnchors.profileIdentity}`,
		},
		{
			...sectionStepOptions,
			icon: tourIcon.user,
			title: "Personal Information",
			content:
				"Your name, contact details, and address. Use Edit to keep these current — they help clients and the platform reach you.",
			selector: `#${tourAnchors.profilePersonal}`,
		},
		{
			...fieldStepOptions,
			icon: tourIcon.document,
			title: "Notarial Credentials — Roll of Attorneys no.",
			content:
				"These official credentials appear on your electronic notarial seal and are sent to DocOnChain for every signing project. We'll go through each one. First: your Supreme Court Roll of Attorneys number, assigned when you were admitted to the Philippine Bar.",
			selector: `#${tourAnchors.profileNcRoll}`,
		},
		{
			...fieldStepOptions,
			icon: tourIcon.calendar,
			title: "Roll date",
			content: "The date you were admitted to the Bar and signed the Roll of Attorneys.",
			selector: `#${tourAnchors.profileNcRollDate}`,
		},
		{
			...fieldStepOptions,
			icon: tourIcon.number,
			title: "NPN",
			content:
				"Your Notary Public Number issued by the Supreme Court — it identifies your notarial commission.",
			selector: `#${tourAnchors.profileNcNpn}`,
		},
		{
			...fieldStepOptions,
			icon: tourIcon.pending,
			title: "Commission valid until",
			content:
				"The expiry date of your current notarial commission. Notarial acts are only valid while your commission is active.",
			selector: `#${tourAnchors.profileNcExpiry}`,
		},
		{
			...fieldStepOptions,
			icon: tourIcon.receipt,
			title: "PTR no.",
			content: "Your Professional Tax Receipt number for the current year.",
			selector: `#${tourAnchors.profileNcPtr}`,
		},
		{
			...fieldStepOptions,
			icon: tourIcon.location,
			title: "PTR place",
			content: "The city or municipality where your Professional Tax Receipt was issued.",
			selector: `#${tourAnchors.profileNcPtrPlace}`,
		},
		{
			...fieldStepOptions,
			icon: tourIcon.calendarDate,
			title: "PTR date",
			content: "The date your Professional Tax Receipt was issued.",
			selector: `#${tourAnchors.profileNcPtrDate}`,
		},
		{
			...fieldStepOptions,
			icon: tourIcon.institution,
			title: "IBP membership no.",
			content: "Your Integrated Bar of the Philippines membership number.",
			selector: `#${tourAnchors.profileNcIbp}`,
		},
		{
			...fieldStepOptions,
			icon: tourIcon.calendarDate,
			title: "IBP date",
			content: "The date of your IBP dues payment or membership for the applicable year.",
			selector: `#${tourAnchors.profileNcIbpDate}`,
		},
		{
			...fieldStepOptions,
			icon: tourIcon.books,
			title: "MCLE compliance note",
			content:
				"Your Mandatory Continuing Legal Education status — e.g. the compliance period covered or an exemption note.",
			selector: `#${tourAnchors.profileNcMclePeriod}`,
		},
		{
			...fieldStepOptions,
			icon: tourIcon.bookmark,
			title: "MCLE compliance no.",
			content: "Your MCLE certificate of compliance number.",
			selector: `#${tourAnchors.profileNcMcle}`,
		},
		{
			...fieldStepOptions,
			icon: tourIcon.notes,
			title: "MCLE date",
			content: "The date of your MCLE compliance.",
			selector: `#${tourAnchors.profileNcMcleDate}`,
		},
		{
			...fieldStepOptions,
			icon: tourIcon.building,
			title: "Business / notary address",
			content:
				"The official address of your notarial office — this appears on your notarial acts and seal.",
			selector: `#${tourAnchors.profileNcOffice}`,
		},
		{
			...fieldStepOptions,
			icon: tourIcon.map,
			title: "Commission area",
			content:
				"The territorial jurisdiction where you are commissioned to perform notarial acts (e.g. a specific city or province).",
			selector: `#${tourAnchors.profileNcCommission}`,
		},
		{
			...sectionStepOptions,
			side: "top",
			icon: tourIcon.calendar,
			title: "Schedule & Availability",
			content:
				"Set the days and times clients can book you. Use the month calendar to pick a date, then tap time slots in the grid to mark free or busy. Edit schedule keeps changes in this session until availability is saved to your account.",
			selector: `#${tourAnchors.profileScheduleAvailability}`,
		},
		{
			...sectionStepOptions,
			icon: tourIcon.document,
			title: "Attestation template",
			content:
				"Manage the checkbox statements shown during notarial signing. Use the session tabs and act cards to edit the exact statement for each scenario.",
			selector: `#${tourAnchors.profileAttestationText}`,
		},
		{
			...sectionStepOptions,
			side: "top",
			icon: tourIcon.chat,
			title: "Client Reviews",
			content:
				"See feedback from completed sessions. Filter by rating or session type (REN, IEN, Hybrid), then scroll the list to read more reviews. Ratings shown here are sample data until live reviews are connected.",
			selector: `#${tourAnchors.profileClientReviews}`,
		},
		{
			...sectionStepOptions,
			icon: tourIcon.creditCard,
			title: "Document types & fees",
			content:
				"Define the notarial document types you offer and their token fees. Clients pick from these when booking — types without a price can't be booked. Use “Add type” to create more.",
			selector: `#${tourAnchors.profileDocumentTypes}`,
		},
	],
}
