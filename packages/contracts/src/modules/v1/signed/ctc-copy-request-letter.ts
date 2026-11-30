/**
 * RON-140 — the Copy Request letter, as one model. The principal's live preview (web) and the
 * signed PDF the originating ENP opens (backend) are both drawn from this, so they always carry
 * the same wording, field order and signature block.
 */

export type CopyRequestLetterFields = {
	dateOfRequest: string
	requestingPartyName: string
	enpName: string
	dateOfNotarization: string
	commissionNo: string
	documentType: string
	principals: string
	enfName: string
	enbDocEntryNo: string
	purpose: string
	attachments: string
	address: string
	email: string
	contactNumber: string
}

export type CopyRequestLetterModel = {
	dateOfRequest: { label: string; value: string }
	/** Addressee blocks; the first line of each is the office name (bold). */
	addressees: string[][]
	subject: string
	salutation: string
	intro: string
	details: Array<{ label: string; value: string }>
	confirmationsIntro: string
	confirmations: string[]
	paragraphs: string[]
	valediction: string
	signatory: { name: string; lines: string[] }
}

export const COPY_REQUEST_LETTER_TITLE = "Copy Request Letter"

export const COPY_REQUEST_LETTER_SUBJECT =
	"Subject: Copy Request for Verification of Electronic Notarial Commission and/or Electronic Notarization"

const fill = (value: string | null | undefined, fallback: string) =>
	value && value.trim() ? value.trim() : fallback

export function buildCopyRequestLetterModel(
	fields: Partial<CopyRequestLetterFields>
): CopyRequestLetterModel {
	const party = fill(fields.requestingPartyName, "[Name of Requesting Party]")
	const enp = fill(fields.enpName, "[Name of ENP]")
	return {
		dateOfRequest: {
			label: "Date of Request",
			value: fill(fields.dateOfRequest, "_________________________"),
		},
		addressees: [
			[
				"OFFICE OF THE ELECTRONIC NOTARY ADMINISTRATOR",
				"Supreme Court of the Philippines",
				"ens.enfaccreditation@judiciary.gov.ph",
			],
			["QUANBY LEGAL - QUANBY SOLUTIONS INC.", "www.quanbylegal.com"],
		],
		subject: COPY_REQUEST_LETTER_SUBJECT,
		salutation: "Ladies and Gentlemen:",
		intro: `I/We, ${party}, respectfully request verification and confirmation of the electronic notarization described below pursuant to A.M. No. 24-10-14-SC, or the Rules on Electronic Notarization:`,
		details: [
			{
				label: "Electronic Notary Public (ENP)",
				value: fill(fields.enpName, "____________________________"),
			},
			{ label: "Date of Notarization", value: fill(fields.dateOfNotarization, "_______________") },
			{
				label: "Electronic Notarial Commission No.",
				value: fill(fields.commissionNo, "________________________"),
			},
			{ label: "Document Type", value: fill(fields.documentType, "___________________") },
			{ label: "Principal/s", value: fill(fields.principals, "______________________________") },
			{
				label: "Electronic Notarization Facility (ENF)",
				value: fill(fields.enfName, "_______________________"),
			},
			{ label: "ENB Doc Entry No.", value: fill(fields.enbDocEntryNo, "_______________") },
		],
		confirmationsIntro: "In particular, I/we respectfully request confirmation of the following:",
		confirmations: [
			`Whether ${enp} held a valid and subsisting electronic notarial commission on the date of the above notarization, including the validity period of such commission; and/or`,
			"Whether the above-described document and electronic notarization are reflected in the official electronic notarial records maintained by or submitted to the proper authority.",
		],
		paragraphs: [
			"I/We likewise respectfully request a copy of the relevant electronic notarial record, electronically notarized document, and/or appropriate certification or record confirming the ENP's commission, as may be available and subject to applicable rules and procedures.",
			`This request is being made for ${fill(
				fields.purpose,
				"[briefly state purpose, e.g., verification, due diligence, legal proceeding, transaction, records purposes]"
			)}. The requested information is necessary for, and will be used solely in connection with, such purpose, pursuant to an applicable lawful basis under the Data Privacy Act, except as otherwise required by law.`,
			`Attached are copies of ${fill(
				fields.attachments,
				"[the document sought to be verified / valid identification / proof of authority / other supporting documents]"
			)} for reference.`,
			"Should additional information or documentation be required to process this request, please advise me/us accordingly. Thank you.",
		],
		valediction: "Very truly yours,",
		signatory: {
			name: fill(fields.requestingPartyName, "[NAME OF REQUESTING PARTY]").toUpperCase(),
			lines: [
				fill(fields.address, "[Address]"),
				fill(fields.email, "[Email Address]"),
				fill(fields.contactNumber, "[Contact Number]"),
			],
		},
	}
}
