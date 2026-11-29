import {
	COMMUNICATION_METHOD_LABELS,
	COMMUNICATION_METHODS,
	CONFIRMED_ARRANGEMENT_LABELS,
	DEFAULT_NOTARIAL_REQUEST_THROUGH_EMAIL,
	IDENTITY_VERIFICATION_LABELS,
	IDENTITY_VERIFICATION_OPTIONS,
	INSPECTION_ARRANGEMENT_LABELS,
	INSPECTION_ARRANGEMENTS,
	INSPECTION_DENIAL_REASON_LABELS,
	INSPECTION_DENIAL_REASONS,
	INSPECTION_METHOD_LABELS,
	INSPECTION_NATURE_LABELS,
	INSPECTION_NATURE_OPTIONS,
	INSPECTION_OUTCOME_LABELS,
	INSPECTION_OUTCOMES,
	INSPECTION_PURPOSE_LABELS,
	INSPECTION_PURPOSES,
	INSPECTION_SUPPORTING_DOC_LABELS,
	INSPECTION_SUPPORTING_DOCS,
	NOTARIAL_RECORD_ENF_NAME,
	NOTARIAL_RECORD_ENF_PLATFORM_LINE,
	NOTARIZATION_MODE_LABELS,
	NOTARIZATION_MODE_SHORT_LABELS,
	NOTARIZATION_MODES,
	REPRODUCTION_APPROVED_ITEM_LABELS,
	REPRODUCTION_APPROVED_ITEMS,
	REPRODUCTION_PURPOSE_LABELS,
	REPRODUCTION_PURPOSES,
	REPRODUCTION_RELEASE_MODE_LABELS,
	REPRODUCTION_RELEASE_MODES,
	REPRODUCTION_REQUEST_TYPE_LABELS,
	REPRODUCTION_REQUEST_TYPES,
	REPRODUCTION_SUPPORTING_DOC_LABELS,
	REPRODUCTION_SUPPORTING_DOCS,
	REQUEST_ASSESSMENT_LABELS,
	REQUEST_ASSESSMENT_OPTIONS,
	UNABLE_TO_VERIFY_REASON_LABELS,
	UNABLE_TO_VERIFY_REASONS,
	type CommunicationMethod,
	type IdentityVerification,
	type InspectionArrangement,
	type InspectionDenialReason,
	type InspectionNature,
	type InspectionOutcome,
	type InspectionPurpose,
	type InspectionSupportingDoc,
	type NotarizationMode,
	type ReproductionApprovedItem,
	type ReproductionPurpose,
	type ReproductionReleaseMode,
	type ReproductionRequestType,
	type ReproductionSupportingDoc,
	type RequestAssessment,
} from "./notarial-record-request.options.js"

/**
 * RON-148 — every Inspection and Reproduction document as one block model.
 *
 * The principal's live preview (web), the stored PDF (backend, drawn on the RON-140 branded
 * letterhead) and the email body are all rendered from the same blocks, so they always carry the
 * same wording, section numbers and checkboxes. Nothing here draws; it only describes.
 */

// ---------------------------------------------------------------------------------------------
// Block model (structurally the same as the backend CTC `LetterBlock`, plus three additions)
// ---------------------------------------------------------------------------------------------

export type NotarialLetterBlock =
	| { type: "title"; text: string }
	/** RON-148: centered line under the title (e.g. the notice's subject). */
	| { type: "subtitle"; text: string }
	| { type: "rows"; rows: Array<{ label: string; value: string }> }
	| { type: "heading"; text: string }
	| { type: "subheading"; text: string }
	/** RON-148: `bold` renders template text that was marked semibold. */
	| { type: "para"; text: string; bold?: boolean }
	| { type: "check"; checked: boolean; text: string }
	| { type: "numbered"; items: string[] }
	| { type: "lines"; lines: string[] }
	/** RON-148: signature line; the backend draws the e-signature image above it when present. */
	| { type: "signature"; name: string; lines: string[] }

export type NotarialLetterDocument = {
	title: string
	subject: string
	blocks: NotarialLetterBlock[]
}

/**
 * RON-148: the Google Doc templates carry a stray `<text weight="semibold">…</text>` markup. It is
 * never shown literally: the marked text becomes its own bold paragraph and any leftover tag is
 * dropped. Applied by every renderer (web preview, PDF, email).
 */
const SEMIBOLD_OPEN = /<text\s+weight\s*=\s*["']?semibold["']?\s*>/gi
const ANY_TEXT_TAG = /<\/?text\b[^>]*>/gi

export function hasTemplateMarkup(text: string): boolean {
	return /<\/?text\b[^>]*>/i.test(text)
}

export function stripTemplateMarkup(text: string): string {
	return text
		.replace(ANY_TEXT_TAG, "")
		.replace(/[ \t]{2,}/g, " ")
		.trim()
}

export function normalizeTemplateMarkup(
	blocks: readonly NotarialLetterBlock[]
): NotarialLetterBlock[] {
	const out: NotarialLetterBlock[] = []
	for (const block of blocks) {
		if (block.type === "para" && hasTemplateMarkup(block.text)) {
			const parts = block.text.split(SEMIBOLD_OPEN)
			parts.forEach((part, i) => {
				// Every part after the first starts inside a semibold run, up to its closing tag.
				const close = i === 0 ? -1 : part.search(/<\/text\s*>/i)
				const boldText =
					i === 0 ? "" : stripTemplateMarkup(close >= 0 ? part.slice(0, close) : part)
				const rest = stripTemplateMarkup(i === 0 ? part : close >= 0 ? part.slice(close) : "")
				if (boldText) out.push({ type: "para", text: boldText, bold: true })
				if (rest) out.push({ type: "para", text: rest, ...(block.bold ? { bold: true } : {}) })
			})
			continue
		}
		switch (block.type) {
			case "title":
			case "subtitle":
			case "heading":
			case "subheading":
			case "para":
				out.push({ ...block, text: stripTemplateMarkup(block.text) })
				break
			case "check":
				out.push({ ...block, text: stripTemplateMarkup(block.text) })
				break
			case "rows":
				out.push({
					...block,
					rows: block.rows.map(r => ({
						label: stripTemplateMarkup(r.label),
						value: stripTemplateMarkup(r.value),
					})),
				})
				break
			case "numbered":
				out.push({ ...block, items: block.items.map(stripTemplateMarkup) })
				break
			case "lines":
				out.push({ ...block, lines: block.lines.map(stripTemplateMarkup) })
				break
			case "signature":
				out.push({
					...block,
					name: stripTemplateMarkup(block.name),
					lines: block.lines.map(stripTemplateMarkup),
				})
				break
		}
	}
	return out
}

// ---------------------------------------------------------------------------------------------
// Titles and file names
// ---------------------------------------------------------------------------------------------

export const INSPECTION_REQUEST_TITLE =
	"THIRD-PARTY REQUEST FOR SCHEDULED INSPECTION AND/OR REPRODUCTION OF ENTRIES IN THE ELECTRONIC NOTARIAL BOOK (ENB)"
export const INSPECTION_NOTICE_SUBTITLE =
	"Third-Party Request for Scheduled Inspection and/or Reproduction of Entries in the ENB"
export const REPRODUCTION_REQUEST_TITLE =
	"REQUEST FOR REPRODUCTION, COPY, AND VERIFICATION OF ELECTRONIC NOTARIAL RECORDS"
export const REPRODUCTION_NOTICE_SUBTITLE =
	"Request for Reproduction, Copy, and Verification of Electronic Notarial Records"
export const REPRODUCTION_ACKNOWLEDGMENT_TITLE =
	"ACKNOWLEDGMENT AND ACCEPTANCE OF REQUEST FOR REPRODUCTION, COPY, AND VERIFICATION OF ELECTRONIC NOTARIAL RECORDS"
export const NOTICE_OF_APPROVAL_TITLE = "NOTICE OF APPROVAL"
export const NOTICE_OF_DENIAL_TITLE = "NOTICE OF DENIAL"
export const NOTICE_OF_UNABLE_TO_VERIFY_TITLE = "NOTICE OF UNABLE TO VERIFY"
export const ENP_USE_ONLY_HEADING = "FOR QUANBY LEGAL / ENP USE ONLY"

export const NOTARIAL_RECORD_DOCUMENT_KINDS = [
	"inspection_request",
	"reproduction_request",
	"inspection_approval",
	"inspection_denial",
	"reproduction_acknowledgment",
	"reproduction_approval",
	"reproduction_unable_to_verify",
] as const
export type NotarialRecordDocumentKind = (typeof NOTARIAL_RECORD_DOCUMENT_KINDS)[number]

const FILE_PREFIX: Record<NotarialRecordDocumentKind, string> = {
	inspection_request: "Inspection-Request",
	reproduction_request: "Reproduction-Request",
	inspection_approval: "Notice-of-Approval",
	inspection_denial: "Notice-of-Denial",
	reproduction_acknowledgment: "Acknowledgment",
	reproduction_approval: "Notice-of-Approval",
	reproduction_unable_to_verify: "Notice-of-Unable-to-Verify",
}

/** One file-name pattern for every document, e.g. `Notice-of-Approval-INS-20261129-ABC123.pdf`. */
export function notarialRecordDocumentFilename(
	kind: NotarialRecordDocumentKind,
	referenceNo: string
): string {
	const ref = referenceNo.trim().replace(/[^A-Za-z0-9-]+/g, "-") || "request"
	return `${FILE_PREFIX[kind]}-${ref}.pdf`
}

// ---------------------------------------------------------------------------------------------
// Shared pieces
// ---------------------------------------------------------------------------------------------

const BLANK = "____________________"

export const fillBlank = (value: string | null | undefined, fallback = BLANK) =>
	value && value.trim() ? value.trim() : fallback

function checks<K extends string>(
	options: readonly K[],
	labels: Record<K, string>,
	chosen: readonly string[] | null | undefined,
	other?: { key: K; text: string | null | undefined }
): NotarialLetterBlock[] {
	const picked = chosen ?? []
	return options.map(key => ({
		type: "check" as const,
		checked: picked.includes(key),
		text:
			other && key === other.key
				? `${labels[key]}: ${picked.includes(key) ? fillBlank(other.text) : BLANK}`
				: labels[key],
	}))
}

/** "☐ IEN ☐ REN ☐ Unknown" as a single line of checks, used on every notice. */
function modeChecks(
	mode: NotarizationMode | null | undefined,
	withUnknown = true
): NotarialLetterBlock[] {
	return NOTARIZATION_MODES.filter(m => withUnknown || m !== "unknown").map(m => ({
		type: "check" as const,
		checked: mode === m,
		text: NOTARIZATION_MODE_SHORT_LABELS[m],
	}))
}

export type NotarialLetterSignature = {
	/** e.g. "Electronic Notary Public". */
	name: string
	lines: string[]
}

export type NotarialEnpSignatory = {
	enpName: string
	commissionNo: string
	contact: string
}

function enpSignatureBlocks(
	signatory: NotarialEnpSignatory,
	opts: { withPlatform?: boolean } = {}
): NotarialLetterBlock[] {
	return [
		{ type: "para", text: "Very truly yours," },
		{
			type: "signature",
			name: fillBlank(signatory.enpName, "[ENP FULL NAME]").toUpperCase(),
			lines: [
				"Electronic Notary Public",
				`Commission No.: ${fillBlank(signatory.commissionNo)}`,
				`Contact Information: ${fillBlank(signatory.contact)}`,
				...(opts.withPlatform === false
					? []
					: [`ENF / Platform: ${NOTARIAL_RECORD_ENF_PLATFORM_LINE}`]),
			],
		},
	]
}

/** "Notarial Seal" and "Notarial Certificate" are labels only (RON-148 default); no seal art. */
const SEAL_ROWS: NotarialLetterBlock = {
	type: "rows",
	rows: [
		{ label: "Notarial Seal", value: BLANK },
		{ label: "Notarial Certificate", value: BLANK },
	],
}

// ---------------------------------------------------------------------------------------------
// FOR QUANBY LEGAL / ENP USE ONLY (Template A; also printed on reproduction requests)
// ---------------------------------------------------------------------------------------------

export type EnpUseOnlyBlock = {
	referenceNo?: string | null
	dateReceived?: string | null
	identityVerification?: IdentityVerification | null
	requestAssessment?: RequestAssessment | null
	confirmedArrangement?: InspectionArrangement | null
	confirmedAppointment?: string | null
	inspectionOutcome?: InspectionOutcome | null
	remarks?: string | null
	enpSignatureName?: string | null
	date?: string | null
}

/** Empty on the principal's copy, filled from the stored values on the ENP's copy. */
export function enpUseOnlyBlocks(
	values: EnpUseOnlyBlock | null | undefined
): NotarialLetterBlock[] {
	const v = values ?? {}
	return [
		{ type: "heading", text: ENP_USE_ONLY_HEADING },
		{
			type: "rows",
			rows: [
				{ label: "Request Reference Number", value: fillBlank(v.referenceNo) },
				{ label: "Date Received", value: fillBlank(v.dateReceived) },
			],
		},
		{ type: "subheading", text: "Identity Verification" },
		...IDENTITY_VERIFICATION_OPTIONS.map(o => ({
			type: "check" as const,
			checked: v.identityVerification === o,
			text: IDENTITY_VERIFICATION_LABELS[o],
		})),
		{ type: "subheading", text: "Request Assessment" },
		...REQUEST_ASSESSMENT_OPTIONS.map(o => ({
			type: "check" as const,
			checked: v.requestAssessment === o,
			text: REQUEST_ASSESSMENT_LABELS[o],
		})),
		{ type: "subheading", text: "Confirmed Inspection Arrangement" },
		...INSPECTION_ARRANGEMENTS.map(o => ({
			type: "check" as const,
			checked: v.confirmedArrangement === o,
			text: CONFIRMED_ARRANGEMENT_LABELS[o],
		})),
		{
			type: "rows",
			rows: [
				{ label: "Confirmed Appointment Date and Time", value: fillBlank(v.confirmedAppointment) },
			],
		},
		{ type: "subheading", text: "Inspection Outcome" },
		...INSPECTION_OUTCOMES.map(o => ({
			type: "check" as const,
			checked: v.inspectionOutcome === o,
			text: INSPECTION_OUTCOME_LABELS[o],
		})),
		{
			type: "rows",
			rows: [
				{ label: "Remarks", value: fillBlank(v.remarks) },
				{ label: "ENP Signature", value: fillBlank(v.enpSignatureName) },
				{ label: "Date", value: fillBlank(v.date) },
			],
		},
	]
}

// ---------------------------------------------------------------------------------------------
// 1. Inspection request letter (Template A)
// ---------------------------------------------------------------------------------------------

export type InspectionRequestLetterFields = {
	dateOfRequest: string
	/** Addressee: the originating ENP. */
	enpName: string
	enpAddress: string
	requester: {
		fullName: string
		position: string
		company: string
		address: string
		email: string
		contactNo: string
		governmentIdType: string
		governmentIdNo: string
		relationshipToPrincipal: string
	}
	record: {
		enpName: string
		commissionNo: string
		enfName: string
		dateOfNotarization: string
		documentType: string
		documentTitle: string
		principals: string
		witnesses: string
		enbEntryNo: string
		mode: NotarizationMode | null
	}
	nature: InspectionNature[]
	appointment: {
		arrangement: InspectionArrangement | null
		preferredDateTime: string
		alternativeDateTime: string
		preferredLocation: string
		communication: CommunicationMethod[]
		communicationOther: string
	}
	purposes: InspectionPurpose[]
	purposeOther: string
	purposeExplanation: string
	supportingDocs: InspectionSupportingDoc[]
	supportingDocsOther: string
	signedAt?: string | null
}

export type DeepPartial<T> = { [K in keyof T]?: T[K] extends object ? DeepPartial<T[K]> : T[K] }

export function buildInspectionRequestLetter(
	input: DeepPartial<InspectionRequestLetterFields>,
	opts: { enpUseOnly?: EnpUseOnlyBlock | null } = {}
): NotarialLetterDocument {
	const r = input.requester ?? {}
	const rec = input.record ?? {}
	const appt = input.appointment ?? {}
	const party = fillBlank(r.fullName, "[Name of Requesting Party]")
	const blocks: NotarialLetterBlock[] = [
		{ type: "title", text: INSPECTION_REQUEST_TITLE },
		{ type: "rows", rows: [{ label: "DATE OF REQUEST", value: fillBlank(input.dateOfRequest) }] },
		{
			type: "lines",
			lines: [
				"TO:",
				fillBlank(input.enpName, "[ENP NAME]"),
				fillBlank(input.enpAddress, "[Address]"),
			],
		},
		{ type: "para", text: "Dear Electronic Notary Public:" },
		{
			type: "para",
			text: `I/We, ${party}, respectfully request an appointment with the concerned ENP for the purpose of physically or virtually inspecting and/or obtaining copies of the specified entries in the ENB, pursuant to Rule VIII, Section 5 of A.M. No. 24-10-14-SC, otherwise known as the Rules on Electronic Notarization.`,
		},
		{
			type: "para",
			text: "I/We understand that any person may request to inspect or reproduce a specified ENB entry, subject to compliance with the identity verification, identification, lawful purpose, and other requirements prescribed under the Rules.",
		},
		{ type: "heading", text: "I. REQUESTING PARTY INFORMATION" },
		{
			type: "rows",
			rows: [
				{ label: "Full Name", value: fillBlank(r.fullName) },
				{ label: "Position/Designation", value: fillBlank(r.position) },
				{ label: "Company/Organization (if applicable)", value: fillBlank(r.company) },
				{ label: "Complete Address", value: fillBlank(r.address) },
				{ label: "Email Address", value: fillBlank(r.email) },
				{ label: "Contact No.", value: fillBlank(r.contactNo) },
				{ label: "Government-Issued ID", value: fillBlank(r.governmentIdType) },
				{ label: "ID No.", value: fillBlank(r.governmentIdNo) },
				{
					label: "Relationship to the Principal(s), if applicable",
					value: fillBlank(r.relationshipToPrincipal),
				},
			],
		},
		{ type: "heading", text: "II. DETAILS OF THE ELECTRONIC NOTARIAL RECORD SOUGHT" },
		{
			type: "rows",
			rows: [
				{ label: "Electronic Notary Public (ENP)", value: fillBlank(rec.enpName) },
				{ label: "Electronic Notarial Commission No.", value: fillBlank(rec.commissionNo) },
				{ label: "Electronic Notarization Facility (ENF)", value: fillBlank(rec.enfName) },
				{ label: "Date of Notarization", value: fillBlank(rec.dateOfNotarization) },
				{ label: "Type of Electronic Document", value: fillBlank(rec.documentType) },
				{ label: "Title/Description of Document", value: fillBlank(rec.documentTitle) },
				{ label: "Name(s) of Principal(s)", value: fillBlank(rec.principals) },
				{ label: "Name(s) of Witness(es), if applicable", value: fillBlank(rec.witnesses) },
				{ label: "ENB Document Entry Number (if known)", value: fillBlank(rec.enbEntryNo) },
			],
		},
		{ type: "subheading", text: "Mode of Original Electronic Notarization" },
		...NOTARIZATION_MODES.map(m => ({
			type: "check" as const,
			checked: rec.mode === m,
			text: NOTARIZATION_MODE_LABELS[m],
		})),
		{ type: "heading", text: "III. NATURE OF REQUEST" },
		...checks(INSPECTION_NATURE_OPTIONS, INSPECTION_NATURE_LABELS, input.nature as string[]),
		{ type: "heading", text: "IV. APPOINTMENT PREFERENCE" },
		{ type: "subheading", text: "Preferred Inspection Arrangement" },
		...INSPECTION_ARRANGEMENTS.map(a => ({
			type: "check" as const,
			checked: appt.arrangement === a,
			text: INSPECTION_ARRANGEMENT_LABELS[a],
		})),
		{
			type: "rows",
			rows: [
				{ label: "Preferred Date and Time", value: fillBlank(appt.preferredDateTime) },
				{ label: "Alternative Date and Time", value: fillBlank(appt.alternativeDateTime) },
				{
					label: "Preferred Location for Physical Appearance",
					value: fillBlank(appt.preferredLocation),
				},
			],
		},
		{ type: "subheading", text: "Preferred Communication Method" },
		...checks(COMMUNICATION_METHODS, COMMUNICATION_METHOD_LABELS, appt.communication as string[], {
			key: "other",
			text: appt.communicationOther,
		}),
		{
			type: "para",
			text: "Note: All appointments are subject to the availability of the concerned ENP and confirmation by Quanby Legal.",
		},
		{ type: "heading", text: "V. PURPOSE AND LAWFUL BASIS" },
		...checks(INSPECTION_PURPOSES, INSPECTION_PURPOSE_LABELS, input.purposes as string[], {
			key: "other",
			text: input.purposeOther,
		}),
		{
			type: "rows",
			rows: [
				{ label: "Detailed Explanation of Purpose", value: fillBlank(input.purposeExplanation) },
			],
		},
		{
			type: "para",
			text: "I/We declare that the requested inspection and/or reproduction is necessary for the lawful purpose stated above, and that any information obtained will be used solely for that purpose in accordance with applicable confidentiality, privacy, and data protection laws.",
		},
		{ type: "heading", text: "VI. REQUEST AND UNDERTAKING" },
		{ type: "para", text: "I/We respectfully request that:" },
		{
			type: "numbered",
			items: [
				"The concerned ENP be notified and an appointment be arranged for the physical or virtual inspection of the specifically identified ENB entry;",
				"I/We be allowed to establish my/our identity through competent evidence of identity and comply with the applicable verification requirements;",
				"I/We be permitted to inspect only the particular ENB entry identified above, in accordance with Rule VIII, Section 5 of A.M. No. 24-10-14-SC;",
				"I/We be allowed to affix my/our electronic signature in the ENB in a separate and dated entry reflecting the circumstances of this inspection request; and",
				"Where permitted, I/We be allowed to obtain a reproduction or certified true copy of the relevant record, subject to the applicable requirements and fees.",
			],
		},
		{
			type: "para",
			text: "I/We understand that the ENP may deny access where there are reasonable grounds to believe that the request is motivated by criminal intent or wrongful purpose.",
		},
		{
			type: "para",
			text: "I/We undertake to keep confidential any information accessed or obtained through this request and to use it only for the purpose stated above.",
		},
		{ type: "heading", text: "VII. SUPPORTING DOCUMENTS" },
		...checks(
			INSPECTION_SUPPORTING_DOCS,
			INSPECTION_SUPPORTING_DOC_LABELS,
			input.supportingDocs as string[],
			{ key: "other", text: input.supportingDocsOther }
		),
		{ type: "heading", text: "CERTIFICATION" },
		{
			type: "para",
			text: "I/We certify that the information stated in this request is true and correct, and that this request is governed by Rule VIII, Section 5 of A.M. No. 24-10-14-SC and applicable data privacy laws.",
		},
		{ type: "para", text: "Very truly yours," },
		{
			type: "signature",
			name: fillBlank(r.fullName, "[NAME OF REQUESTING PARTY]").toUpperCase(),
			lines: [
				"Signature over Printed Name",
				`Date: ${fillBlank(input.signedAt ? input.signedAt : input.dateOfRequest)}`,
				`Email: ${fillBlank(r.email)}`,
				`Contact Number: ${fillBlank(r.contactNo)}`,
			],
		},
		...enpUseOnlyBlocks(opts.enpUseOnly ?? null),
	]
	return {
		title: INSPECTION_REQUEST_TITLE,
		subject: `Inspection request${input.dateOfRequest ? ` dated ${input.dateOfRequest}` : ""}`,
		blocks,
	}
}

// ---------------------------------------------------------------------------------------------
// 4. Reproduction request letter (Template B)
// ---------------------------------------------------------------------------------------------

export type ReproductionRequestLetterFields = {
	dateOfRequest: string
	/** Printed on the THROUGH line only; never a routing target. */
	throughEmail: string
	requestingPartyName: string
	record: {
		enpName: string
		commissionNo: string
		dateOfNotarization: string
		documentTitle: string
		enbEntryNo: string
		principals: string
	}
	requestTypes: ReproductionRequestType[]
	requestTypeOther: string
	purposes: ReproductionPurpose[]
	purposeOther: string
	purposeExplanation: string
	supportingDocs: ReproductionSupportingDoc[]
	supportingDocsOther: string
	signatory: {
		address: string
		email: string
		contactNumber: string
		relationshipToPrincipal: string
	}
	signedAt?: string | null
}

export function buildReproductionRequestLetter(
	input: DeepPartial<ReproductionRequestLetterFields>,
	opts: { enpUseOnly?: EnpUseOnlyBlock | null } = {}
): NotarialLetterDocument {
	const rec = input.record ?? {}
	const sig = input.signatory ?? {}
	const party = fillBlank(input.requestingPartyName, "[Name of Requesting Party]")
	const blocks: NotarialLetterBlock[] = [
		{ type: "title", text: REPRODUCTION_REQUEST_TITLE },
		{ type: "rows", rows: [{ label: "DATE OF REQUEST", value: fillBlank(input.dateOfRequest) }] },
		{ type: "lines", lines: ["TO:", "ELECTRONIC NOTARIES PUBLIC"] },
		{
			type: "lines",
			lines: [
				"THROUGH:",
				"QUANBY LEGAL – QUANBY SOLUTIONS, INC.",
				`Email: ${fillBlank(input.throughEmail, DEFAULT_NOTARIAL_REQUEST_THROUGH_EMAIL)}`,
			],
		},
		{ type: "para", text: "Ladies and Gentlemen:" },
		{
			type: "para",
			text: `I/We, ${party}, respectfully request the reproduction and issuance of a copy of the electronic notarial record and/or electronically notarized document pursuant to A.M. No. 24-10-14-SC, or the Rules on Electronic Notarization, and the verification of the electronic notarization described below.`,
		},
		{ type: "heading", text: "I. DETAILS OF ELECTRONIC NOTARIZATION" },
		{
			type: "rows",
			rows: [
				{ label: "Electronic Notary Public (ENP)", value: fillBlank(rec.enpName) },
				{ label: "ENP Commission Number", value: fillBlank(rec.commissionNo) },
				{ label: "Date of Notarization", value: fillBlank(rec.dateOfNotarization) },
				{ label: "Type/Title of Document", value: fillBlank(rec.documentTitle) },
				{ label: "ENB Doc Entry No.", value: fillBlank(rec.enbEntryNo) },
				{ label: "Name(s) of Principal(s)", value: fillBlank(rec.principals) },
			],
		},
		{ type: "heading", text: "II. TYPE OF REQUEST" },
		...checks(
			REPRODUCTION_REQUEST_TYPES,
			REPRODUCTION_REQUEST_TYPE_LABELS,
			input.requestTypes as string[],
			{
				key: "other",
				text: input.requestTypeOther,
			}
		),
		{ type: "heading", text: "III. PURPOSE OF REQUEST" },
		...checks(REPRODUCTION_PURPOSES, REPRODUCTION_PURPOSE_LABELS, input.purposes as string[], {
			key: "other",
			text: input.purposeOther,
		}),
		{
			type: "rows",
			rows: [{ label: "Additional explanation", value: fillBlank(input.purposeExplanation) }],
		},
		{ type: "heading", text: "IV. AUTHORITY AND BASIS OF REQUEST" },
		{ type: "para", text: "I/We respectfully request confirmation of the following:" },
		{
			type: "numbered",
			items: [
				"Whether the ENP held a valid and subsisting electronic notarial commission on the date of notarization;",
				"Whether the electronic notarization and the document are reflected in the official electronic notarial records maintained by or submitted to the proper authority; and",
				"Whether a reproduction, copy, certified copy, or certification of the record may be issued.",
			],
		},
		{
			type: "para",
			text: "I/We understand that the release of any record is subject to the rules of the Supreme Court, verification, authorization, and applicable data privacy requirements.",
		},
		{ type: "heading", text: "V. SUPPORTING DOCUMENTS" },
		...checks(
			REPRODUCTION_SUPPORTING_DOCS,
			REPRODUCTION_SUPPORTING_DOC_LABELS,
			input.supportingDocs as string[],
			{ key: "other", text: input.supportingDocsOther }
		),
		{ type: "heading", text: "DECLARATION" },
		{
			type: "para",
			text: "I/We declare that the information provided in this request is true and correct, and that the records requested will be used solely for the lawful purpose stated above, in accordance with Republic Act No. 10173, or the Data Privacy Act of 2012.",
		},
		{ type: "para", text: "Respectfully yours," },
		{
			type: "signature",
			name: fillBlank(input.requestingPartyName, "[NAME OF REQUESTING PARTY]").toUpperCase(),
			lines: [
				"Signature over Printed Name",
				`Address: ${fillBlank(sig.address)}`,
				`Email: ${fillBlank(sig.email)}`,
				`Contact Number: ${fillBlank(sig.contactNumber)}`,
				`Relationship to the Principal (if applicable): ${fillBlank(sig.relationshipToPrincipal)}`,
				...(input.signedAt ? [`Date: ${input.signedAt}`] : []),
			],
		},
		...(opts.enpUseOnly !== undefined ? enpUseOnlyBlocks(opts.enpUseOnly) : []),
	]
	return {
		title: REPRODUCTION_REQUEST_TITLE,
		subject: `Reproduction request${input.dateOfRequest ? ` dated ${input.dateOfRequest}` : ""}`,
		blocks,
	}
}

// ---------------------------------------------------------------------------------------------
// Notices: shared header shapes
// ---------------------------------------------------------------------------------------------

export type NoticeAddressee = {
	name: string
	company?: string | null
	email: string
	contact?: string | null
}

export type NoticeRecordDetails = {
	requestingParty: string
	enpName: string
	commissionNo: string
	dateOfNotarization: string
	enbEntryNo: string
	documentTitle: string
	mode: NotarizationMode | null
}

function addresseeRows(to: NoticeAddressee): Array<{ label: string; value: string }> {
	return [
		{ label: "To", value: fillBlank(to.name) },
		...(to.company !== undefined ? [{ label: "Company", value: fillBlank(to.company) }] : []),
		{ label: "Email", value: fillBlank(to.email) },
	]
}

function inspectionDetailBlocks(
	details: NoticeRecordDetails,
	heading: string
): NotarialLetterBlock[] {
	return [
		{ type: "heading", text: heading },
		{
			type: "rows",
			rows: [
				{ label: "Requesting Party", value: fillBlank(details.requestingParty) },
				{ label: "Electronic Notary Public (ENP)", value: fillBlank(details.enpName) },
				{ label: "Commission No.", value: fillBlank(details.commissionNo) },
				{ label: "Date of Notarization", value: fillBlank(details.dateOfNotarization) },
				{ label: "ENB Entry No.", value: fillBlank(details.enbEntryNo) },
				{ label: "Document Title/Type", value: fillBlank(details.documentTitle) },
			],
		},
		{ type: "subheading", text: "Original Notarization Mode" },
		...modeChecks(details.mode),
	]
}

// ---------------------------------------------------------------------------------------------
// 2. Inspection — Notice of Approval
// ---------------------------------------------------------------------------------------------

export type InspectionApprovalNotice = {
	dateLabel: string
	referenceNo: string
	to: NoticeAddressee
	details: NoticeRecordDetails
	approvedNature: InspectionNature[]
	/** "Reproduction or issuance of an authorized copy" was allowed. */
	authorizedCopy: boolean
	schedule: {
		method: InspectionArrangement | null
		date: string
		time: string
		venueOrMeeting: string
		authorizedRepresentative: string
	}
	additionalDocuments: string
	signatory: NotarialEnpSignatory
	approvedBy: string
	dateOfApproval: string
	/** RON-147: a reschedule re-issues the notice with this flag. */
	rescheduled?: boolean
}

export function buildInspectionApprovalNotice(n: InspectionApprovalNotice): NotarialLetterDocument {
	const natureOptions = INSPECTION_NATURE_OPTIONS.filter(o => o !== "certified_true_copy")
	return {
		title: NOTICE_OF_APPROVAL_TITLE,
		subject: `${n.rescheduled ? "Updated " : ""}Notice of Approval — Inspection request ${n.referenceNo}`,
		blocks: [
			{ type: "title", text: NOTICE_OF_APPROVAL_TITLE },
			{ type: "subtitle", text: INSPECTION_NOTICE_SUBTITLE },
			{
				type: "rows",
				rows: [
					{ label: "Date", value: fillBlank(n.dateLabel) },
					{ label: "Request Reference No.", value: fillBlank(n.referenceNo) },
					...addresseeRows({ ...n.to, company: n.to.company ?? "" }),
				],
			},
			...(n.rescheduled
				? [
						{
							type: "para" as const,
							text: "This notice replaces the earlier Notice of Approval for this request. The updated inspection schedule is stated below.",
						},
					]
				: []),
			{
				type: "para",
				text: "This is to inform you that your request for scheduled inspection and/or reproduction of entries in the Electronic Notarial Book (ENB) has been APPROVED, subject to the conditions and arrangements stated below.",
			},
			...inspectionDetailBlocks(n.details, "1. Request Details"),
			{ type: "heading", text: "2. Approved Request" },
			...natureOptions.map(o => ({
				type: "check" as const,
				checked: n.approvedNature.includes(o),
				text: INSPECTION_NATURE_LABELS[o],
			})),
			{
				type: "check",
				checked: n.authorizedCopy,
				text: "Reproduction or issuance of an authorized copy",
			},
			{ type: "heading", text: "3. Inspection Schedule" },
			{ type: "subheading", text: "Method" },
			...INSPECTION_ARRANGEMENTS.map(a => ({
				type: "check" as const,
				checked: n.schedule.method === a,
				text: INSPECTION_METHOD_LABELS[a],
			})),
			{
				type: "rows",
				rows: [
					{ label: "Date", value: fillBlank(n.schedule.date) },
					{ label: "Time", value: fillBlank(n.schedule.time) },
					{
						label: "Venue or Virtual Meeting Details",
						value: fillBlank(n.schedule.venueOrMeeting),
					},
					{
						label: "Authorized Representative",
						value: fillBlank(n.schedule.authorizedRepresentative),
					},
				],
			},
			{ type: "para", text: "Please bring or present the following:" },
			{
				type: "numbered",
				items: [
					"Valid government-issued ID",
					"Copy of the approved request",
					"Proof of authority, if acting on behalf of another person or entity",
					`Additional documents: ${fillBlank(n.additionalDocuments, "None")}`,
				],
			},
			{
				type: "para",
				text: "The approval is limited to the specific entries identified above.",
			},
			{ type: "heading", text: "4. Conditions of Inspection" },
			{ type: "para", text: "During the inspection:" },
			{
				type: "numbered",
				items: [
					"Access shall be limited to the approved entries;",
					"The identity and authority of the requesting party shall be verified;",
					"The inspection shall be conducted under the supervision of the ENP or the ENF;",
					"Photographs, screenshots, recording, or copying are allowed only to the extent authorized; and",
					"Any copy provided shall be limited to the approved scope.",
				],
			},
			{
				type: "para",
				text: "Approval does not automatically constitute certification of the authenticity, validity, or legal effect of the underlying document, nor a separate certification issued by the Supreme Court or OENA.",
			},
			{ type: "heading", text: "5. Confirmation" },
			{
				type: "para",
				text: "Please confirm your attendance by replying to this notice or through your NotarioPH account. Failure to attend the scheduled inspection may require the submission of a new request.",
			},
			...enpSignatureBlocks(n.signatory),
			{
				type: "rows",
				rows: [
					{ label: "Approved by", value: fillBlank(n.approvedBy) },
					{ label: "Date of Approval", value: fillBlank(n.dateOfApproval) },
				],
			},
			SEAL_ROWS,
		],
	}
}

// ---------------------------------------------------------------------------------------------
// 3. Inspection — Notice of Denial
// ---------------------------------------------------------------------------------------------

export type InspectionDenialNotice = {
	dateLabel: string
	referenceNo: string
	to: NoticeAddressee
	details: NoticeRecordDetails
	reasons: InspectionDenialReason[]
	reasonOther: string
	explanation: string
	reconsideration: string
	signatory: NotarialEnpSignatory
	dateOfDecision: string
}

export function buildInspectionDenialNotice(n: InspectionDenialNotice): NotarialLetterDocument {
	return {
		title: NOTICE_OF_DENIAL_TITLE,
		subject: `Notice of Denial — Inspection request ${n.referenceNo}`,
		blocks: [
			{ type: "title", text: NOTICE_OF_DENIAL_TITLE },
			{ type: "subtitle", text: INSPECTION_NOTICE_SUBTITLE },
			{
				type: "rows",
				rows: [
					{ label: "Date", value: fillBlank(n.dateLabel) },
					{ label: "Request Reference No.", value: fillBlank(n.referenceNo) },
					...addresseeRows({ ...n.to, company: n.to.company ?? "" }),
				],
			},
			{
				type: "para",
				text: "This is to inform you that, after review, your request for scheduled inspection and/or reproduction of entries in the Electronic Notarial Book (ENB) has been DECLINED.",
			},
			...inspectionDetailBlocks(n.details, "1. Request Details"),
			{ type: "heading", text: "2. Reason for Denial" },
			...checks(INSPECTION_DENIAL_REASONS, INSPECTION_DENIAL_REASON_LABELS, n.reasons, {
				key: "other",
				text: n.reasonOther,
			}),
			{ type: "heading", text: "3. Explanation of Decision" },
			{ type: "para", text: fillBlank(n.explanation) },
			{ type: "heading", text: "4. Reconsideration or Resubmission" },
			{
				type: "para",
				text: fillBlank(
					n.reconsideration,
					"You may submit a new request with the missing information or documents for further evaluation, subject to the applicable rules."
				),
			},
			{
				type: "para",
				text: "This denial concerns the inspection/reproduction only and is not a finding that the notarization is invalid or the entry does not exist.",
			},
			...enpSignatureBlocks(n.signatory),
			{
				type: "rows",
				rows: [
					{ label: "Decision", value: "DECLINED" },
					{ label: "Date of Decision", value: fillBlank(n.dateOfDecision) },
				],
			},
			SEAL_ROWS,
		],
	}
}

// ---------------------------------------------------------------------------------------------
// 5. Reproduction — Acknowledgment and Acceptance
// ---------------------------------------------------------------------------------------------

export type ReproductionAcknowledgment = {
	dateLabel: string
	referenceNo: string
	to: { name: string; email: string; contact: string }
	from: { enpName: string; commissionNo: string }
	dateOfRequest: string
	details: {
		enpName: string
		commissionNo: string
		dateOfNotarization: string
		documentType: string
		principals: string
		enbEntryNo: string
		requestingParty: string
	}
	dateOfAcceptance: string
}

export const REPRODUCTION_QREDIT_PARAGRAPH =
	"This request is processed through the assigned ENP account in NotarioPH by QLegal. Platform Processing Charge: 1 Qredit. The required 1 Qredit covers the processing and submission of the copy request through the assigned ENP account."

export const REPRODUCTION_QREDIT_ADVISORIES = [
	"The 1 Qredit is the platform processing charge only and does not constitute approval or denial of the request.",
	"The ENP may impose a separate professional or administrative processing fee for reviewing, retrieving, verifying, and preparing the requested records.",
	"Any separate ENP fee shall be communicated to the requesting party for acceptance and settlement before the work is carried out.",
	"The ENP shall independently evaluate whether the requested records may be verified, reproduced, or released.",
	"Processing is nonrefundable and noncancellable, regardless of the results of the review.",
] as const

export function buildReproductionAcknowledgment(
	n: ReproductionAcknowledgment
): NotarialLetterDocument {
	return {
		title: REPRODUCTION_ACKNOWLEDGMENT_TITLE,
		subject: `Acknowledgment and Acceptance — Reproduction request ${n.referenceNo}`,
		blocks: [
			{ type: "title", text: REPRODUCTION_ACKNOWLEDGMENT_TITLE },
			{
				type: "rows",
				rows: [
					{ label: "DATE", value: fillBlank(n.dateLabel) },
					{ label: "REQUEST REFERENCE NO.", value: fillBlank(n.referenceNo) },
				],
			},
			{
				type: "lines",
				lines: ["TO:", fillBlank(n.to.name), fillBlank(n.to.email), fillBlank(n.to.contact)],
			},
			{
				type: "lines",
				lines: [
					"FROM:",
					fillBlank(n.from.enpName),
					"Electronic Notary Public",
					`Commission No.: ${fillBlank(n.from.commissionNo)}`,
					NOTARIAL_RECORD_ENF_PLATFORM_LINE,
				],
			},
			{
				type: "para",
				text: `This acknowledges receipt of your Request for Reproduction, Copy, and Verification of Electronic Notarial Records dated ${fillBlank(n.dateOfRequest)}, and confirms acceptance of the assignment for initial review and processing pursuant to A.M. No. 24-10-14-SC, or the Rules on Electronic Notarization.`,
			},
			{ type: "heading", text: "I. DETAILS OF THE REQUEST" },
			{
				type: "rows",
				rows: [
					{ label: "Electronic Notary Public (ENP)", value: fillBlank(n.details.enpName) },
					{ label: "Commission No.", value: fillBlank(n.details.commissionNo) },
					{ label: "Date of Notarization", value: fillBlank(n.details.dateOfNotarization) },
					{ label: "Document Type", value: fillBlank(n.details.documentType) },
					{ label: "Principal/s", value: fillBlank(n.details.principals) },
					{ label: "ENB Document Entry No.", value: fillBlank(n.details.enbEntryNo) },
					{ label: "Requesting Party", value: fillBlank(n.details.requestingParty) },
				],
			},
			{ type: "heading", text: "II. PROCESSING AND QREDIT REQUIREMENT" },
			{ type: "para", text: REPRODUCTION_QREDIT_PARAGRAPH },
			{ type: "para", text: "Please be advised that:" },
			{ type: "numbered", items: [...REPRODUCTION_QREDIT_ADVISORIES] },
			{ type: "heading", text: "III. ENP REVIEW AND VERIFICATION" },
			{
				type: "para",
				text: "After the requirements and any agreed ENP fee are settled, the ENP will:",
			},
			{
				type: "numbered",
				items: [
					"Verify the transaction and the corresponding ENB entry;",
					"Review the relevant records and supporting documents;",
					"Assess the identity, authority, and lawful purpose of the requesting party;",
					"Determine whether a copy or reproduction may be provided; and",
					"Issue a response stating the findings and whether the release is approved or declined.",
				],
			},
			{ type: "heading", text: "IV. ACKNOWLEDGMENT OF LIMITATIONS" },
			{
				type: "para",
				text: "This acknowledgment confirms acceptance of the request for processing only. It is not a finding of the authenticity of the document, the validity of the ENP's commission, or an approval for the release of any record. The final decision will be communicated separately. Any official certification by the Supreme Court or the Office of the Electronic Notary Administrator shall follow the official procedures of those offices.",
			},
			{ type: "para", text: "Very truly yours," },
			{
				type: "signature",
				name: fillBlank(n.from.enpName, "[ENP NAME]").toUpperCase(),
				lines: [
					"Electronic Notary Public",
					`Commission No.: ${fillBlank(n.from.commissionNo)}`,
					NOTARIAL_RECORD_ENF_PLATFORM_LINE,
				],
			},
			{
				type: "rows",
				rows: [{ label: "Date of Acceptance", value: fillBlank(n.dateOfAcceptance) }],
			},
		],
	}
}

// ---------------------------------------------------------------------------------------------
// 6. Reproduction — Notice of Approval
// ---------------------------------------------------------------------------------------------

export const REPRODUCTION_VERIFIED_RESULT = "Verified against the available ENP records"

export type ReproductionApprovalNotice = {
	dateLabel: string
	referenceNo: string
	to: { name: string; email: string }
	verification: {
		enpName: string
		commissionNo: string
		enbEntryNo: string
		dateOfNotarization: string
		documentTitle: string
		mode: NotarizationMode | null
	}
	approvedItems: ReproductionApprovedItem[]
	releaseMode: ReproductionReleaseMode | null
	releaseOther: string
	signatory: NotarialEnpSignatory
}

export function buildReproductionApprovalNotice(
	n: ReproductionApprovalNotice
): NotarialLetterDocument {
	return {
		title: NOTICE_OF_APPROVAL_TITLE,
		subject: `Notice of Approval — Reproduction request ${n.referenceNo}`,
		blocks: [
			{ type: "title", text: NOTICE_OF_APPROVAL_TITLE },
			{ type: "subtitle", text: REPRODUCTION_NOTICE_SUBTITLE },
			{
				type: "rows",
				rows: [
					{ label: "Date of Notice", value: fillBlank(n.dateLabel) },
					{ label: "Request Reference No.", value: fillBlank(n.referenceNo) },
					...addresseeRows(n.to),
				],
			},
			{
				type: "para",
				text: "This is to inform you that your request for reproduction, copy, and verification of electronic notarial records has been reviewed, verified, and APPROVED.",
			},
			{ type: "heading", text: "Verification Results" },
			{
				type: "rows",
				rows: [
					{ label: "Electronic Notary Public (ENP)", value: fillBlank(n.verification.enpName) },
					{ label: "Commission No.", value: fillBlank(n.verification.commissionNo) },
					{ label: "ENB Entry No.", value: fillBlank(n.verification.enbEntryNo) },
					{ label: "Date of Notarization", value: fillBlank(n.verification.dateOfNotarization) },
					{ label: "Document Title/Type", value: fillBlank(n.verification.documentTitle) },
				],
			},
			{ type: "subheading", text: "Notarization Mode" },
			...modeChecks(n.verification.mode, false),
			{
				type: "rows",
				rows: [{ label: "Verification Result", value: REPRODUCTION_VERIFIED_RESULT }],
			},
			{ type: "heading", text: "Approved Request" },
			...checks(REPRODUCTION_APPROVED_ITEMS, REPRODUCTION_APPROVED_ITEM_LABELS, n.approvedItems),
			{ type: "heading", text: "Release Instructions" },
			...checks(
				REPRODUCTION_RELEASE_MODES,
				REPRODUCTION_RELEASE_MODE_LABELS,
				n.releaseMode ? [n.releaseMode] : [],
				{
					key: "other",
					text: n.releaseOther,
				}
			),
			{
				type: "para",
				text: "This approval applies only to the records identified above and does not constitute a separate certification by the Supreme Court or the Office of the Electronic Notary Administrator.",
			},
			...enpSignatureBlocks(n.signatory, { withPlatform: false }),
			SEAL_ROWS,
		],
	}
}

// ---------------------------------------------------------------------------------------------
// 7. Reproduction — Notice of Unable to Verify
// ---------------------------------------------------------------------------------------------

export type ReproductionUnableToVerifyNotice = {
	dateLabel: string
	referenceNo: string
	to: { name: string; email: string }
	details: {
		enpName: string
		commissionNo: string
		enbEntryNo: string
		dateOfNotarization: string
		documentTitle: string
		mode: NotarizationMode | null
	}
	reasons: Array<(typeof UNABLE_TO_VERIFY_REASONS)[number]>
	reasonOther: string
	additionalInformation: string
	signatory: NotarialEnpSignatory
}

export function buildReproductionUnableToVerifyNotice(
	n: ReproductionUnableToVerifyNotice
): NotarialLetterDocument {
	return {
		title: NOTICE_OF_UNABLE_TO_VERIFY_TITLE,
		subject: `Notice of Unable to Verify — Reproduction request ${n.referenceNo}`,
		blocks: [
			{ type: "title", text: NOTICE_OF_UNABLE_TO_VERIFY_TITLE },
			{ type: "subtitle", text: REPRODUCTION_NOTICE_SUBTITLE },
			{
				type: "rows",
				rows: [
					{ label: "Date of Notice", value: fillBlank(n.dateLabel) },
					{ label: "Request Reference No.", value: fillBlank(n.referenceNo) },
					...addresseeRows(n.to),
				],
			},
			{
				type: "para",
				text: "This is to inform you that, based on the available records, we are UNABLE TO VERIFY the electronic notarization or record described in your request.",
			},
			{ type: "heading", text: "Request Details" },
			{
				type: "rows",
				rows: [
					{ label: "Electronic Notary Public (ENP)", value: fillBlank(n.details.enpName) },
					{ label: "Commission No. (if available)", value: fillBlank(n.details.commissionNo) },
					{ label: "ENB Entry No. (if available)", value: fillBlank(n.details.enbEntryNo) },
					{ label: "Date of Notarization", value: fillBlank(n.details.dateOfNotarization) },
					{ label: "Document Title/Type", value: fillBlank(n.details.documentTitle) },
				],
			},
			{ type: "subheading", text: "Notarization Mode" },
			...modeChecks(n.details.mode),
			{ type: "heading", text: "Verification Result" },
			{ type: "rows", rows: [{ label: "Status", value: "UNABLE TO VERIFY" }] },
			{ type: "heading", text: "Reason for Inability to Verify" },
			...checks(UNABLE_TO_VERIFY_REASONS, UNABLE_TO_VERIFY_REASON_LABELS, n.reasons, {
				key: "other",
				text: n.reasonOther,
			}),
			{ type: "heading", text: "Additional Information Required" },
			{ type: "para", text: fillBlank(n.additionalInformation) },
			{
				type: "para",
				text: "Inability to verify does not establish that the notarization did not occur or that the document is invalid.",
			},
			{
				type: "para",
				text: "Your request may be reviewed again once the additional information or documents are submitted.",
			},
			...enpSignatureBlocks(n.signatory),
			SEAL_ROWS,
		],
	}
}

/** Quanby Legal ENF name, re-exported for letter callers. */
export const NOTARIAL_RECORD_LETTER_ENF = NOTARIAL_RECORD_ENF_NAME
