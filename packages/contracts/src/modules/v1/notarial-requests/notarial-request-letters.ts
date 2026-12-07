import {
	fillBlank,
	type NotarialLetterBlock,
	type NotarialLetterDocument,
} from "../notarial-record-requests/notarial-record-letters.js"
import {
	NOTARIAL_CTC_COMMISSION_RESULT_LABELS,
	NOTARIAL_CTC_COMMISSION_RESULTS,
	NOTARIAL_CTC_DENIAL_REASON_LABELS,
	NOTARIAL_CTC_DENIAL_REASONS,
	NOTARIAL_CTC_RECORD_RESULT_LABELS,
	NOTARIAL_CTC_RECORD_RESULTS,
	NOTARIAL_CTC_RELEASE_ITEM_LABELS,
	NOTARIAL_CTC_RELEASE_ITEMS,
	NOTARIAL_REQUEST_ACCOUNTING_EMAIL,
	NOTARIAL_REQUEST_CEO_EMAIL,
	NOTARIAL_REQUEST_CEO_NAME,
	NOTARIAL_REQUEST_CTC_FEE,
	NOTARIAL_REQUEST_ENF_NAME,
	NOTARIAL_REQUEST_WEBSITE,
	type NotarialCtcCommissionResult,
	type NotarialCtcDenialReason,
	type NotarialCtcRecordResult,
	type NotarialCtcReleaseItem,
	type NotarialCtcRequestLetterFields,
	type NotarialRequestDocumentKind,
} from "./notarial-request.schema.js"

/**
 * Notarial Request (CTC) letters — the four CTC templates as the shared block model, so the
 * client's live preview, the stored PDF (backend RON-140 letterhead) and the email body carry the
 * same wording. Template text is kept verbatim; only the bracketed blanks are filled.
 */

export const NOTARIAL_CTC_REQUEST_LETTER_TITLE =
	"CERTIFIED TRUE COPY OF ELECTRONIC NOTARIZED DOCUMENT"
export const NOTARIAL_CTC_ACKNOWLEDGMENT_TITLE =
	"ACKNOWLEDGMENT OF REQUEST AND NOTICE OF PROCESSING"
export const NOTARIAL_CTC_ACKNOWLEDGMENT_SUBTITLE =
	"Verification of Electronic Notarial Commission and/or Electronic Notarization"
export const NOTARIAL_CTC_NOTICE_OF_APPROVAL_TITLE =
	"NOTICE OF APPROVAL AND CONFIRMATION OF CERTIFIED TRUE COPY OF THE ELECTRONIC NOTARIZED DOCUMENT"
export const NOTARIAL_CTC_NOTICE_OF_DENIAL_TITLE =
	"NOTICE OF DECLINED REQUEST FOR VERIFICATION AND/OR REPRODUCTION OF ELECTRONIC NOTARIAL RECORDS"

/** The template's processing note under the request letter's signature block (verbatim). */
export const NOTARIAL_CTC_REQUEST_PROCESSING_NOTE =
	"The response to process this request through accounting@quanbyit.com and chrisma@quanbyit.com Ms. Maxwell requires 1 Qredit plus processing fee of Php 500.00 standard fee settled directly to NotarioPH by QLegal , this request does not go to the pool but directly to QLegal CEO account"

const FILE_PREFIX: Record<NotarialRequestDocumentKind, string> = {
	request_letter: "CTC-Request-Letter",
	acknowledgment: "CTC-Acknowledgment",
	approval: "CTC-Notice-of-Approval",
	denial: "CTC-Notice-of-Declined-Request",
}

export function notarialRequestDocumentFilename(
	kind: NotarialRequestDocumentKind,
	referenceNo: string
): string {
	const ref = referenceNo.trim().replace(/[^A-Za-z0-9-]+/g, "-") || "request"
	return `${FILE_PREFIX[kind]}-${ref}.pdf`
}

export type NotarialCtcRecordDetails = {
	enpName: string
	commissionNo: string
	dateOfNotarization: string
	documentType: string
	principals: string
	enbEntryNo: string
}

export type NotarialCtcRequester = { name: string; address: string; email: string }

function recordRows(r: NotarialCtcRecordDetails): NotarialLetterBlock {
	return {
		type: "rows",
		rows: [
			{ label: "Electronic Notary Public (ENP)", value: fillBlank(r.enpName) },
			{ label: "Electronic Notarial Commission No.", value: fillBlank(r.commissionNo) },
			{ label: "Date of Notarization", value: fillBlank(r.dateOfNotarization) },
			{ label: "Document Type", value: fillBlank(r.documentType) },
			{ label: "Principal/s", value: fillBlank(r.principals) },
			{ label: "Electronic Notarization Facility (ENF)", value: NOTARIAL_REQUEST_ENF_NAME },
			{ label: "ENB Document Entry No.", value: fillBlank(r.enbEntryNo) },
		],
	}
}

function toLines(r: NotarialCtcRequester): NotarialLetterBlock {
	return {
		type: "lines",
		lines: [
			`TO: ${fillBlank(r.name, "[NAME OF REQUESTING PARTY]").toUpperCase()}`,
			fillBlank(r.address, "[Address]"),
			fillBlank(r.email, "[Email Address]"),
		],
	}
}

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
				? `${labels[key]}: ${picked.includes(key) ? fillBlank(other.text) : "______________________________________"}`
				: labels[key],
	}))
}

// ---------------------------------------------------------------------------------------------
// 1. Request letter (client e-signs)
// ---------------------------------------------------------------------------------------------

export function buildNotarialCtcRequestLetter(
	f: Partial<NotarialCtcRequestLetterFields>
): NotarialLetterDocument {
	const name = fillBlank(f.requestingPartyName, "[Name of Requesting Party]")
	const enpName = fillBlank(f.enpName, "[Name of ENP]")
	return {
		title: NOTARIAL_CTC_REQUEST_LETTER_TITLE,
		subject: `Certified True Copy request — ${fillBlank(f.enbEntryNo, "ENB entry")}`,
		blocks: [
			{ type: "rows", rows: [{ label: "Date of Request", value: fillBlank(f.dateOfRequest) }] },
			{
				type: "lines",
				lines: [
					"OFFICE OF THE ELECTRONIC NOTARY ADMINISTRATOR",
					"Supreme Court of the Philippines",
					"ens.enfaccreditation@judiciary.gov.ph",
				],
			},
			{
				type: "lines",
				lines: ["QUANBY LEGAL - QUANBY SOLUTIONS INC.", NOTARIAL_REQUEST_CEO_EMAIL],
			},
			{ type: "para", bold: true, text: `Subject: ${NOTARIAL_CTC_REQUEST_LETTER_TITLE}` },
			{ type: "para", text: "Ladies and Gentlemen:" },
			{
				type: "para",
				text: `I/We, ${name}, respectfully request verification and confirmation of the electronic notarization described below pursuant to A.M. No. 24-10-14-SC, or the Rules on Electronic Notarization:`,
			},
			{
				type: "rows",
				rows: [
					{ label: "Electronic Notary Public (ENP)", value: fillBlank(f.enpName) },
					{ label: "Date of Notarization", value: fillBlank(f.dateOfNotarization) },
					{ label: "Electronic Notarial Commission No.", value: fillBlank(f.commissionNo) },
					{ label: "Document Type", value: fillBlank(f.documentType) },
					{ label: "Principal/s", value: fillBlank(f.principals) },
					{
						label: "Electronic Notarization Facility (ENF)",
						value: fillBlank(f.enfName, NOTARIAL_REQUEST_ENF_NAME),
					},
					{ label: "ENB Doc Entry No.", value: fillBlank(f.enbEntryNo) },
				],
			},
			{
				type: "para",
				text: "In particular, I/we respectfully request confirmation of the following:",
			},
			{
				type: "numbered",
				items: [
					`Whether ${enpName} held a valid and subsisting electronic notarial commission on the date of the above notarization, including the validity period of such commission; and/or`,
					"Whether the above-described document and electronic notarization are reflected in the official electronic notarial records maintained by or submitted to the proper authority.",
				],
			},
			{
				type: "para",
				text: "I/We likewise respectfully request a copy of the relevant electronic notarial record, electronically notarized document, and/or appropriate certification or record confirming the ENP’s commission, as may be available and subject to applicable rules and procedures.",
			},
			{
				type: "para",
				text: `This request is being made for ${fillBlank(f.purpose, "[purpose]")}. The requested information is necessary for, and will be used solely in connection with, such purpose, pursuant to an applicable lawful basis under the Data Privacy Act, except as otherwise required by law.`,
			},
			{
				type: "para",
				text: `Attached are copies of ${fillBlank(f.attachmentsDescribed, "valid identification")} for reference.`,
			},
			{
				type: "para",
				text: "Should additional information or documentation be required to process this request, please advise me/us accordingly. Thank you.",
			},
			{ type: "para", text: "Very truly yours," },
			{
				type: "signature",
				name: name.toUpperCase(),
				lines: [
					fillBlank(f.address, "[Address]"),
					fillBlank(f.email, "[Email Address]"),
					fillBlank(f.contactNumber, "[Contact Number]"),
				],
			},
			{ type: "para", text: NOTARIAL_CTC_REQUEST_PROCESSING_NOTE },
		],
	}
}

// ---------------------------------------------------------------------------------------------
// 2. Acknowledgment of Request and Notice of Processing (after the ENP agrees)
// ---------------------------------------------------------------------------------------------

export type NotarialCtcAcknowledgment = {
	dateLabel: string
	referenceNo: string
	requester: NotarialCtcRequester
	dateOfRequest: string
	record: NotarialCtcRecordDetails
}

export function buildNotarialCtcAcknowledgment(
	n: NotarialCtcAcknowledgment
): NotarialLetterDocument {
	const fee = NOTARIAL_REQUEST_CTC_FEE
	return {
		title: NOTARIAL_CTC_ACKNOWLEDGMENT_TITLE,
		subject: `Acknowledgment of Request and Notice of Processing — ${n.referenceNo}`,
		blocks: [
			{ type: "title", text: NOTARIAL_CTC_ACKNOWLEDGMENT_TITLE },
			{ type: "subtitle", text: NOTARIAL_CTC_ACKNOWLEDGMENT_SUBTITLE },
			{
				type: "rows",
				rows: [
					{ label: "Date", value: fillBlank(n.dateLabel) },
					{ label: "Request Reference No.", value: fillBlank(n.referenceNo) },
				],
			},
			toLines(n.requester),
			{
				type: "para",
				bold: true,
				text: "SUBJECT: ACKNOWLEDGMENT OF REQUEST FOR VERIFICATION AND/OR REPRODUCTION OF ELECTRONIC NOTARIAL RECORDS",
			},
			{ type: "para", text: `Dear ${fillBlank(n.requester.name, "[Name of Requesting Party]")}:` },
			{
				type: "para",
				text: `This is to formally acknowledge receipt of your request dated ${fillBlank(n.dateOfRequest)} for the verification of an Electronic Notary Public's (ENP) commission and/or the electronic notarization identified in your submission, pursuant to A.M. No. 24-10-14-SC, otherwise known as the Rules on Electronic Notarization.`,
			},
			{
				type: "para",
				text: "We acknowledge the information provided in your request, particularly the following details:",
			},
			recordRows(n.record),
			{ type: "heading", text: "I. PROCESSING AND HANDLING OF REQUEST" },
			{
				type: "para",
				text: "Your request will be handled directly by Ms. Crisma Maxwell, CEO of Quanby Solutions, Inc., through Quanby Legal, for coordination, retrieval, initial verification, and processing of the relevant electronic notarial records.",
			},
			{
				type: "para",
				text: "This is a specialized verification and records assistance service and, accordingly, will be processed through the designated CEO account of NotarioPH by QLegal. It will not be routed through the general pool of Electronic Notary Public (ENP) partners.",
			},
			{ type: "para", text: "The processing may involve the following:" },
			{
				type: "numbered",
				items: [
					"Electronic Notarial Record Verification – Review of the available electronic notarial transaction records and corresponding Electronic Notarial Book (ENB) entry.",
					"Commission Verification Coordination – Coordination with the appropriate authority, including the Office of the Electronic Notary Administrator, when official confirmation of the ENP's commission is required.",
					"Document and Record Reproduction – Processing of the request for available copies of the electronically notarized document, relevant ENB entries, and other supporting electronic notarial records, subject to applicable access and authorization requirements.",
					"Status Updates and Release – Communication of the request status and release of available records or the appropriate response upon completion of the verification process.",
				],
			},
			{ type: "heading", text: "II. PROCESSING FEES AND QREDIT REQUIREMENT" },
			{
				type: "para",
				text: "To proceed with the processing of this request, the following charges shall apply:",
			},
			{
				type: "rows",
				rows: [
					{ label: "Description", value: "Amount" },
					{
						label: "NotarioPH Platform Fee",
						value: `${fee.platformQredits} Qredit = ₱${fee.qreditPhp}`,
					},
					{
						label: "Standard Verification and Records Processing Fee",
						value: `₱${fee.processingFeePhp.toFixed(2)}`,
					},
					{ label: "Total", value: `₱${fee.totalPhp.toFixed(2)}` },
				],
			},
			{ type: "subheading", text: "Payment and Processing Conditions:" },
			{
				type: "para",
				text: "Please settle this amount through our dedicated facility. Note that the above fees cover the processing and coordination of the request and are non refundable or cancellable. They do not guarantee the issuance of an official certification or the release of records that may be restricted under applicable rules.",
			},
			{ type: "heading", text: "III. ESTIMATED PROCESSING PERIOD" },
			{
				type: "para",
				text: "Please allow approximately fourteen (14) business days for the processing and coordination of your request, subject to the availability of records and the response time of the Electronic Notarization Facility (ENF) and/or the Office of the Electronic Notary Administrator (ENS).",
			},
			{
				type: "para",
				text: "The processing period may be extended when additional documentation, verification, clarification, or action from the appropriate authority is necessary.",
			},
			{
				type: "para",
				text: "We will provide updates should there be any material developments or additional requirements affecting your request.",
			},
			{ type: "heading", text: "IV. IMPORTANT NOTICE" },
			{
				type: "para",
				text: "Please be advised that Quanby Legal, as an Electronic Notarization Facility, may facilitate the retrieval, review, and coordination of electronic notarial records within its authorized custody and access.",
			},
			{
				type: "para",
				text: "However, official confirmation of an Electronic Notary Public's commission and the issuance of official certifications or records remain subject to the authority and procedures of the Supreme Court and the Office of the Electronic Notary Administrator.",
			},
			{
				type: "para",
				text: "This acknowledgment and processing arrangement do not constitute an official Supreme Court certification or a guarantee of the requested outcome.",
			},
			{
				type: "para",
				text: "All information and documents received and processed shall be handled in accordance with A.M. No. 24-10-14-SC, Republic Act No. 10173 (Data Privacy Act of 2012), and other applicable laws, rules, and regulations.",
			},
			{ type: "heading", text: "V. CONFIRMATION TO PROCEED" },
			{
				type: "para",
				text: "To authorize the commencement of processing, kindly confirm your acceptance of the applicable fees and processing conditions and ensure that the required Qredit and processing fee have been settled.",
			},
			{
				type: "para",
				text: "For questions, payment coordination, or additional documentation, you may contact:",
			},
			{
				type: "lines",
				lines: [
					"Quanby Legal – NotarioPH by QLegal",
					`Email: ${NOTARIAL_REQUEST_ACCOUNTING_EMAIL}`,
					`Website: ${NOTARIAL_REQUEST_WEBSITE}`,
				],
			},
		],
	}
}

// ---------------------------------------------------------------------------------------------
// 3. Notice of Approval (e-signed by the ENP at Agree; issued on the super admin's approval)
// ---------------------------------------------------------------------------------------------

export type NotarialCtcApprovalNotice = {
	dateOfApproval: string
	referenceNo: string
	requester: NotarialCtcRequester
	dateOfRequest: string
	record: NotarialCtcRecordDetails
	commissionResult: NotarialCtcCommissionResult | null
	commissionValidFrom: string
	commissionValidTo: string
	recordResults: NotarialCtcRecordResult[]
	releaseItems: NotarialCtcReleaseItem[]
	releaseOther: string
	modeOfRelease: string
	dateOfRelease: string
	/** The ENP who agreed and e-signed; the signature image is rendered above the name. */
	enpSignatory: { name: string; address: string; email: string }
	attachments: string[]
}

export function buildNotarialCtcApprovalNotice(
	n: NotarialCtcApprovalNotice
): NotarialLetterDocument {
	return {
		title: NOTARIAL_CTC_NOTICE_OF_APPROVAL_TITLE,
		subject: `Notice of Approval — Certified True Copy ${n.referenceNo}`,
		blocks: [
			{ type: "title", text: NOTARIAL_CTC_NOTICE_OF_APPROVAL_TITLE },
			{
				type: "rows",
				rows: [
					{ label: "Date of Approval", value: fillBlank(n.dateOfApproval) },
					{ label: "Request Reference No.", value: fillBlank(n.referenceNo) },
				],
			},
			toLines(n.requester),
			{ type: "para", text: `Dear ${fillBlank(n.requester.name, "[Name of Requesting Party]")}:` },
			{
				type: "para",
				text: `This is in reference to your request dated ${fillBlank(n.dateOfRequest)} concerning the verification of an Electronic Notary Public's (ENP) commission and/or the electronic notarization of the document identified in your submission, pursuant to A.M. No. 24-10-14-SC, otherwise known as the Rules on Electronic Notarization.`,
			},
			{
				type: "para",
				text: "Following our review of the available electronic notarial records within the authorized custody and access of Quanby Legal – Quanby Solutions, Inc., we are pleased to inform you that your request has been APPROVED, subject to the scope and limitations stated in this letter.",
			},
			{ type: "heading", text: "I. DETAILS OF THE ELECTRONIC NOTARIAL RECORD" },
			recordRows(n.record),
			{ type: "heading", text: "II. VERIFICATION RESULTS" },
			{
				type: "para",
				text: "Based on the records reviewed, the following findings are confirmed:",
			},
			{ type: "subheading", text: "1. Electronic Notarial Commission Verification" },
			...checks(
				NOTARIAL_CTC_COMMISSION_RESULTS,
				NOTARIAL_CTC_COMMISSION_RESULT_LABELS,
				n.commissionResult ? [n.commissionResult] : []
			),
			{
				type: "rows",
				rows: [
					{
						label: "Commission Validity Period (if verified) — From",
						value: fillBlank(n.commissionValidFrom),
					},
					{ label: "To", value: fillBlank(n.commissionValidTo) },
				],
			},
			{ type: "subheading", text: "2. Electronic Notarial Record Verification" },
			...checks(NOTARIAL_CTC_RECORD_RESULTS, NOTARIAL_CTC_RECORD_RESULT_LABELS, n.recordResults),
			{ type: "heading", text: "III. DOCUMENTS AND RECORDS RELEASED" },
			{
				type: "para",
				text: "The following records are approved for release, subject to applicable authorization and access restrictions:",
			},
			...checks(NOTARIAL_CTC_RELEASE_ITEMS, NOTARIAL_CTC_RELEASE_ITEM_LABELS, n.releaseItems, {
				key: "other",
				text: n.releaseOther,
			}),
			{
				type: "rows",
				rows: [
					{ label: "Mode of Release", value: fillBlank(n.modeOfRelease) },
					{ label: "Date of Release", value: fillBlank(n.dateOfRelease) },
				],
			},
			{
				type: "para",
				text: "Copies of the approved records are attached to this letter or will be provided through the authorized release channel.",
			},
			{ type: "heading", text: "IV. SCOPE AND LIMITATIONS OF CONFIRMATION" },
			{
				type: "para",
				text: "This confirmation is based on the electronic notarial records reviewed by Quanby Legal – Quanby Solutions, Inc., in its capacity as an Electronic Notarization Facility.",
			},
			{
				type: "para",
				text: "This letter confirms only the specific records and information identified in the verification results above. It shall not be construed as a judicial determination of the validity, enforceability, or legal sufficiency of the underlying document, nor as an official certification issued by the Supreme Court.",
			},
			{
				type: "para",
				text: "Any official confirmation of an Electronic Notary Public's commission or certification by the Office of the Electronic Notary Administrator remains subject to the authority and procedures of the Supreme Court.",
			},
			{
				type: "para",
				text: "All reproduced records and information are provided subject to applicable confidentiality, authorization, and data privacy requirements under Republic Act No. 10173 and other relevant laws and regulations.",
			},
			{
				type: "para",
				text: "Thank you for allowing Quanby Legal to assist you with your verification and records request.",
			},
			{ type: "para", text: "Very truly yours," },
			{
				type: "signature",
				name: fillBlank(n.enpSignatory.name, "ENP NAME").toUpperCase(),
				lines: [
					fillBlank(n.enpSignatory.address, "ADDRESS"),
					fillBlank(n.enpSignatory.email, "EMAIL"),
				],
			},
			{
				type: "para",
				text: `Attachments: ${n.attachments.length > 0 ? n.attachments.join("; ") : "None"}`,
			},
		],
	}
}

// ---------------------------------------------------------------------------------------------
// 4. Notice of Declined Request (from the CEO account)
// ---------------------------------------------------------------------------------------------

export type NotarialCtcDenialNotice = {
	dateOfDenial: string
	denialReferenceNo: string
	requester: NotarialCtcRequester
	dateOfRequest: string
	record: NotarialCtcRecordDetails
	reasons: NotarialCtcDenialReason[]
	reasonOther: string
	explanation: string
	requirements: string[]
}

export function buildNotarialCtcDenialNotice(n: NotarialCtcDenialNotice): NotarialLetterDocument {
	const requirements = [0, 1, 2].map(i => fillBlank(n.requirements[i], "____________________"))
	return {
		title: NOTARIAL_CTC_NOTICE_OF_DENIAL_TITLE,
		subject: `Notice of Declined Request — ${n.denialReferenceNo}`,
		blocks: [
			{ type: "title", text: NOTARIAL_CTC_NOTICE_OF_DENIAL_TITLE },
			{
				type: "rows",
				rows: [
					{ label: "Date of Denial", value: fillBlank(n.dateOfDenial) },
					{ label: "Denial Reference No.", value: fillBlank(n.denialReferenceNo) },
				],
			},
			toLines(n.requester),
			{ type: "para", text: `Dear ${fillBlank(n.requester.name, "[Name of Requesting Party]")}:` },
			{
				type: "para",
				text: `This refers to your request dated ${fillBlank(n.dateOfRequest)} seeking verification of an Electronic Notary Public's (ENP) commission and/or reproduction of electronic notarial records relating to the following transaction:`,
			},
			{ type: "heading", text: "I. DETAILS OF THE REQUEST" },
			recordRows(n.record),
			{ type: "heading", text: "II. DECISION ON THE REQUEST" },
			{
				type: "para",
				text: "Following an initial assessment and review of the information and supporting documents submitted, we regret to inform you that your request has been DECLINED / CANNOT BE PROCESSED AT THIS TIME.",
			},
			{ type: "para", text: "The decision is based on the following reason(s):" },
			...checks(NOTARIAL_CTC_DENIAL_REASONS, NOTARIAL_CTC_DENIAL_REASON_LABELS, n.reasons, {
				key: "other",
				text: n.reasonOther,
			}),
			{ type: "heading", text: "III. EXPLANATION AND ADDITIONAL REQUIREMENTS" },
			{ type: "para", text: `Additional explanation: ${fillBlank(n.explanation)}` },
			{
				type: "para",
				text: "Where applicable, the request may be reconsidered or resubmitted upon compliance with the following requirements:",
			},
			{ type: "numbered", items: requirements },
			{
				type: "para",
				text: "If the requested verification or certification falls within the exclusive authority of the Supreme Court or the Office of the Electronic Notary Administrator, the requesting party may be directed to submit the appropriate request to the proper office.",
			},
			{ type: "heading", text: "IV. RIGHT TO RESUBMIT OR SEEK FURTHER CLARIFICATION" },
			{
				type: "para",
				text: "The declining of this request does not necessarily constitute a finding that the electronic notarization or the Electronic Notary Public's commission is invalid.",
			},
			{
				type: "para",
				text: "You may submit a new request or provide the additional documentation identified above for further evaluation, subject to applicable rules and procedures. Subsequent platform and processing fee will apply during this process.",
			},
			{ type: "para", text: "For clarification or assistance, you may contact:" },
			{
				type: "lines",
				lines: [
					"QUANBY LEGAL – QUANBY SOLUTIONS, INC.",
					"Attention: Ms. Crisma Maxwell",
					"Chief Executive Officer",
					`Email: ${NOTARIAL_REQUEST_CEO_EMAIL}`,
					`Website: ${NOTARIAL_REQUEST_WEBSITE}`,
				],
			},
			{
				type: "para",
				text: "We appreciate your understanding and thank you for considering Quanby Legal – NotarioPH by QLegal for your electronic notarial records verification needs.",
			},
			{ type: "para", text: "Very truly yours," },
			{
				type: "signature",
				name: NOTARIAL_REQUEST_CEO_NAME,
				lines: [
					"Chief Executive Officer",
					"QUANBY SOLUTIONS, INC.",
					"QUANBY LEGAL – NOTARIOPH BY QLEGAL",
					"Electronic Notarization Facility (ENF)",
					`Email: ${NOTARIAL_REQUEST_CEO_EMAIL}`,
					`Website: ${NOTARIAL_REQUEST_WEBSITE}`,
				],
			},
		],
	}
}
