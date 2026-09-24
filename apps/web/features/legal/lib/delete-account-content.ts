/**
 * The Play Console "Delete account URL" page (Data safety).
 *
 * **Not a `LegalPolicyDocument`.** The policy pages render every section inside a
 * collapsed accordion, and Google requires this page to "prominently feature the steps
 * that users should take to request that their account is deleted" — steps behind a
 * closed disclosure are not prominent, and the review checks the rendered page.
 *
 * Kept as data beside the other two legal documents so the three stay findable together.
 */

/**
 * How long completed notarial records are kept after an account is erased.
 *
 * **Confirm with counsel before this page ships.** The figure is stated on a public legal
 * page and quoted back to Google as the app's retention commitment, so it must be the
 * period the Rules on Notarial Practice and the Rules on Electronic Notarization actually
 * impose on the records QLegal holds — not an estimate written here. Everything else on
 * this page is a statement of what the product does and was verified against the code.
 */
export const NOTARIAL_RETENTION_PERIOD = "ten (10) years"

export interface DeleteAccountStep {
	title: string
	detail: string
}

export interface DeleteAccountRoute {
	title: string
	summary: string
	steps: DeleteAccountStep[]
}

export interface DeleteAccountDataGroup {
	title: string
	summary: string
	items: string[]
}

export const DELETE_ACCOUNT = {
	title: "Delete your QLegal account",
	effectiveDate: "September 24, 2026",
	intro: [
		"QLegal is an electronic notarization app published by Quanby Solutions, Inc., doing business as Quanby Legal. This page explains how to ask us to delete your QLegal account, what we delete when you do, and what the law requires us to keep.",
		"You can make the request from inside the app or by email. Both routes reach the same team and both give you a reference number you can quote.",
	],
	routes: [
		{
			title: "From inside the app",
			summary: "The fastest route if you can still sign in.",
			steps: [
				{
					title: "Open Settings",
					detail: "Sign in to QLegal, then open Settings from the app menu.",
				},
				{
					title: "Tap Privacy",
					detail: "The Privacy screen lists the consents you have given and the data rights you can exercise.",
				},
				{
					title: "Choose “Delete my account”",
					detail:
						"The app shows you what deletion means before anything happens, and asks you to confirm. Nothing is submitted until you confirm.",
				},
				{
					title: "Keep your reference number",
					detail:
						"We return a reference for the request. Quote it in any follow-up so we can find your request without asking for more personal information.",
				},
			],
		},
		{
			title: "By email",
			summary: "Use this if you cannot sign in, or if your account was never fully set up.",
			steps: [
				{
					title: "Email dpo@quanbyit.com",
					detail: "Send your request to our Data Protection Officer at dpo@quanbyit.com.",
				},
				{
					title: "Use the subject “QLegal account deletion”",
					detail: "This routes your message to the team that handles erasure requests.",
				},
				{
					title: "Include the email address on the account",
					detail:
						"Give the email address you registered with. Do not send copies of your ID or any other document — we will tell you if we need anything further to verify the request.",
				},
				{
					title: "Wait for our acknowledgement",
					detail:
						"We reply with a reference number. If we cannot verify that the request comes from the account holder, we will say so rather than act on it.",
				},
			],
		},
	] satisfies DeleteAccountRoute[],
	timeline: [
		"We acknowledge every request and give you a reference number.",
		"We verify that the request comes from the account holder before anything is deleted.",
		"If you have a notarization in progress, we tell you. An act that is under way cannot be interrupted by an erasure request, so we complete or cancel it first and then proceed.",
		"Deletion is carried out within thirty (30) days of a verified request. We write to you when it is done.",
	],
	deleted: {
		title: "What we delete",
		summary: "Removed from our live systems, and from our backups as those backups age out.",
		items: [
			"Your account, sign-in credentials, and any linked Google sign-in.",
			"Your name, email address, and profile details.",
			"The identity document images and the liveness selfie captured during verification.",
			"Documents you uploaded for a notarization that was never completed, including drafts.",
			"Appointment requests, quotes, and offers that did not result in a notarial act.",
			"Messages you exchanged with support, and messages in sessions that were never completed.",
			"Your notification settings, appearance and language preferences, and device tokens.",
		],
	} satisfies DeleteAccountDataGroup,
	retained: {
		title: "What we keep, and why",
		summary:
			"A completed notarial act is a legal record. Philippine law obliges the notary and the platform to preserve it, so these items survive the deletion of your account.",
		items: [
			`Completed notarized documents and their audit trail, kept for ${NOTARIAL_RETENTION_PERIOD} from the date of the act.`,
			`Entries in the electronic notarial register recording the act, kept for ${NOTARIAL_RETENTION_PERIOD} and turned over to the Clerk of Court as the Rules on Electronic Notarization require.`,
			`The recording and attendance record of a notarial session, where the Rules require it to be preserved, kept for ${NOTARIAL_RETENTION_PERIOD}.`,
			"Payment and billing records, for the period required by Philippine tax law.",
			"A minimal record that an account existed and was deleted, so we can show we honoured your request.",
		],
	} satisfies DeleteAccountDataGroup,
	closing: [
		"We cannot delete a completed notarial act on request. Doing so would destroy a public record that third parties are entitled to rely on, and the Rules on Electronic Notarization do not permit it. Everything above that is not part of that record is deleted.",
		"If you would rather not delete your whole account, you can withdraw individual consents on the Privacy screen in the app. Withdrawing a consent stops the processing that rests on it; it does not delete the records we are obliged to keep.",
	],
} as const
