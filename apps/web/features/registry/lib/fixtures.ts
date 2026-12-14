import {
	enpRemarksForNotarialBook,
	formatPartyGovernmentIdEvidence,
	notarialFeeReasonDisplay,
	NOTARIAL_BOOK_ADDRESS_MISSING,
	notarialBookLocationLines,
	parseDocumentNoFromActNumber,
	resolvePartyGovernmentId,
	type EnbAccessRequest,
	type RegistryAct as RegistryActApi,
} from "@repo/contracts"

import { formatRegistryCsvFee } from "./format-registry-fees-charged"
import { formatScEntryNo } from "./sc-entry-number"
import { scNotarialActLabel } from "./sc-notarial-act-labels"

export function displayEntryNumber(
	act: Pick<RegistryAct, "entryNumber" | "registryNo" | "pageNo" | "executedAt" | "date">
): string {
	return formatScEntryNo(act)
}

/** Year-to-date document count (all books), derived from `ACT-YYYY-NNN`. */
export function displayDocNo(act: Pick<RegistryAct, "registryNo">): string {
	return parseDocumentNoFromActNumber(act.registryNo)
}

export type RegistryActType = RegistryActApi["actType"]

export const REGISTRY_ACT_TYPE_LABELS: Record<RegistryActType, string> = {
	deed_of_sale: "Deed of Sale",
	affidavit: "Affidavit",
	special_power_of_attorney: "Special Power of Attorney",
	general_power_of_attorney: "General Power of Attorney",
	acknowledgment: "Acknowledgment",
	jurat: "Jurat",
	oath: "Oath / Affirmation",
	certification: "Copy Certification",
	protest: "Protest",
	deposition: "Deposition",
	other: "Other",
}

export type SCSyncStatus = "synced" | "pending" | "failed" | "not_started"

export const SC_SYNC_LABELS: Record<SCSyncStatus, string> = {
	synced: "Synced",
	pending: "Pending",
	failed: "Failed",
	not_started: "Not Started",
}

export type RegistryScEnvironment = "production" | "staging" | "legacy" | "stub"

export const REGISTRY_SC_ENVIRONMENT_LABELS: Record<RegistryScEnvironment, string> = {
	production: "SC Production",
	staging: "SC Staging",
	legacy: "SC Legacy test",
	stub: "Stub (not sent)",
}

export interface RegistryPrincipal {
	name: string
	role: string
	/** Home address from the principal's profile. Null when none is on file. */
	address?: string | null
}

export interface RegistryAct {
	id: string
	registryNo: string
	/** Canonical SC-format ENB entry number (doc-page-month-year). */
	entryNumber: string | null
	completionStatus: "completed" | "incomplete" | "void"
	incompleteReason: string | null
	incompleteCircumstances: string | null
	/** Client reason when requesting ENP to void this entry. */
	voidRequestReason: string | null
	voidRequestedAt: string | null
	voidRequestedByUserId: string | null
	/** Optional client supporting PDF (`file_objects.id`) for the void request. */
	voidRequestAttachmentFileId: string | null
	/** Reason recorded by ENP when marking void. */
	voidReason: string | null
	/** ISO timestamp of notarization (SC date & time column). */
	executedAt: string
	date: string
	documentTitle: string
	actType: RegistryActType
	fee: number
	/**
	 * Stored quote fee. Null when the row has no quote.
	 * Omitted on older fixtures, which then use `fee`.
	 */
	quotedFeePhp?: number | null
	/** DST pesos on that quote. Null or omitted when none was stored. */
	edstAmountPhp?: number | null
	/** ENP note. Null when the quote left remarks blank. */
	feeRemarks: string | null
	scSync: SCSyncStatus
	nrid: string
	nrn: string
	/** SC API the act was synced to; null when never synced. */
	scEnvironment?: RegistryScEnvironment | null
	bookNo: string | null
	pageNo: string | null
	/** Linked appointment when the act originated from a booking session. */
	appointmentId: string | null
	/** Linked appointment status. Cancelled bookings stay Cancelled in the book (PDF may still open). */
	appointmentStatus?: string | null
	/** Reason stored when that appointment was cancelled, including a client no-show. */
	appointmentCancelReason?: string | null
	/** Client purpose / notes from linked appointment booking. */
	appointmentPurpose: string | null
	/** Why the client asked for this document to be notarized. */
	purposeOfNotarization: string | null
	/** From linked appointment when available (IEN vs REN). */
	sessionMode: "remote" | "in_person" | "hybrid" | null
	/** Pre-signed upload: principal signed on the file before the live session. */
	signingMode: "live" | "pre_signed" | null
	/** Geolocation or venue text captured at notarization (SC col. 8). */
	notarizationLocation: string | null
	/** Client places of signing. Used when no session location was verified. */
	partySigningLocations?: string[]
	/** Date and place entered at upload when the document was already signed. */
	preSignedFacts?: { signedAt: string | null; signedLocation: string | null }[]
	principals: RegistryPrincipal[]
	/** Witness home addresses keyed by lowercase name. Absent when that witness has none on file. */
	witnessAddressByName?: Record<string, string>
	/** Principal ENB e-signatures from the live session (Rule §4). */
	principalEnbSignatures: {
		signerName: string
		signerRole?: "principal" | "witness"
		signedAt: string
		signatureAcknowledgment: string | null
		signatureImageData?: string | null
	}[]
	/** IEN checkbox acknowledgments before DocOnChain signing. */
	ienNotarialAttestations: {
		role: "enp" | "principal" | "witness"
		signerName: string
		signerEmail: string
		confirmedAt: string
		acknowledgmentText: string
	}[]
	/** KYC government ID type per principal/witness. */
	partyIdentityEvidence: {
		name: string
		role: "principal" | "witness"
		governmentIdType: string
		governmentIdNumber?: string | null
	}[]
	witnesses: string[]
	/** Detail-view place: lobby geolocation, else the appointment's location, else the Philippines statement. */
	location: string
	/** `appointments.location` of the linked appointment. */
	appointmentLocation?: string | null
	/** Stored `document_url` on the registry act, when set. */
	documentUrl: string
	/** Meeting-sourced acts: file object id used to resolve DocOnChain notarized PDF. */
	documentFileObjectId: string | null
	/** DocOnChain project UUID when the act was created from a meeting signing flow. */
	projectUuid: string | null
	/** DOC Verify code from DocOnChain vault (on sealed PDF / QR). */
	documentCode: string | null
	/** Password for opening the sealed notarized PDF. */
	documentPassword: string | null
	/**
	 * QuickSign seals only: verification code (`QS-XXXXX-XXXXX`) of the in-house document
	 * access gate. When set, View opens `/verify/document/{code}` instead of the raw PDF.
	 */
	qsignVerificationCode?: string | null
	/** T-015: > 0 when a corrected copy was issued; the code above is the current one. */
	qsignRevisionNumber?: number
	/** ENB inspect/copy and CTC requests linked to this registry entry. */
	enbAccessRequests: EnbAccessRequest[]
	/** Free/paid ENB PDF storage entitlement end (ISO). */
	storageExpiresAt: string
	storageStatus: "active" | "expiring" | "expired"
	storageDaysRemaining: number
	scFailureReason: string | null
	scFailureTimestamp: string | null
	pdfUploadPending: boolean
	commissionInactive: boolean
}

/** Download filename for DocOnChain notarized PDF (`document_url` rows). */
export function notarizedPdfDownloadFilename(
	act: Pick<RegistryAct, "documentTitle" | "registryNo">
): string {
	const base = act.documentTitle.trim() || act.registryNo
	const safe = base.replace(/[/\\?%*:|"<>]/g, "-").slice(0, 120)
	return /\.pdf$/i.test(safe)
		? `${safe.replace(/\.pdf$/i, "")}-notarized.pdf`
		: `${safe}-notarized.pdf`
}

/** On-screen ENP remarks. An explicit note wins; a notarized act with none shows Completed. */
export function formatLedgerEnpRemarks(
	act: Pick<RegistryAct, "completionStatus" | "feeRemarks">
): string {
	const status = act.completionStatus === "completed" ? "notarized" : act.completionStatus
	return enpRemarksForNotarialBook({
		status,
		remark: act.feeRemarks,
		empty: "—",
	})
}

/** Mid-session placeholder. A cancelled session keeps the reason recorded on the appointment. */
const MID_SESSION_INCOMPLETE_REASON = "Awaiting end of notarization session"

/**
 * Cancelled booking row in the ENB (badge, remarks, CSV).
 * Stays Cancelled even when a document was already sealed — SCP still needs
 * the PDF, but the book label remains Cancelled.
 */
export function isCancelledRegistryAct(
	act: Pick<RegistryAct, "appointmentStatus">
): boolean {
	return act.appointmentStatus === "cancelled"
}

/** True when the ENB row has a sealed notarized PDF the ENP can open for SCP. */
export function registryActHasNotarizedDocument(
	act: Pick<RegistryAct, "documentFileObjectId" | "documentUrl" | "completionStatus">
): boolean {
	if (act.completionStatus !== "completed") return false
	return Boolean(act.documentFileObjectId?.trim() || act.documentUrl?.trim())
}

/**
 * View/Download in the notarial book.
 * Cancelled bookings keep the Cancelled tag, but if a sealed PDF already
 * exists it stays open for SCP submission.
 */
export function registryActCanOpenNotarizedPdf(
	act: Pick<
		RegistryAct,
		"appointmentStatus" | "completionStatus" | "documentFileObjectId" | "documentUrl"
	>
): boolean {
	const hasProxyOrUrl = Boolean(act.documentFileObjectId?.trim() || act.documentUrl?.trim())
	if (!hasProxyOrUrl) return false
	if (registryActHasNotarizedDocument(act)) return true
	return !isCancelledRegistryAct(act)
}

/**
 * SC col. 10 / CSV “Not Completed — Reasons”: incomplete circumstances, void, or cancelled.
 * A notarized act with no explicit ENP remark shows Completed.
 */
export function formatNotCompletedReasons(
	act: Pick<
		RegistryAct,
		| "completionStatus"
		| "incompleteReason"
		| "incompleteCircumstances"
		| "voidReason"
		| "voidRequestReason"
		| "appointmentStatus"
		| "appointmentCancelReason"
		| "scSync"
		| "scFailureReason"
		| "pdfUploadPending"
		| "feeRemarks"
	>
): string {
	if (act.completionStatus === "void") {
		const reason = act.voidReason?.trim() || act.voidRequestReason?.trim()
		return reason ? `Void. Reason: ${reason}` : "Void"
	}
	if (isCancelledRegistryAct(act)) {
		const reason =
			act.appointmentCancelReason?.trim() ||
			(act.incompleteReason?.trim() === MID_SESSION_INCOMPLETE_REASON
				? ""
				: act.incompleteReason?.trim()) ||
			act.incompleteCircumstances?.trim() ||
			""
		return reason ? `Cancelled. Reason: ${reason}` : "Cancelled"
	}
	if (act.completionStatus === "incomplete") {
		const reason =
			act.incompleteReason?.trim() === MID_SESSION_INCOMPLETE_REASON
				? ""
				: act.incompleteReason?.trim()
		const circumstances = act.incompleteCircumstances?.trim()
		if (reason && circumstances) return `${reason}. Circumstances: ${circumstances}`
		if (reason) return reason
		if (circumstances) return circumstances
		return "Electronic notarial act not completed"
	}
	if (act.scSync === "failed" && act.scFailureReason?.trim()) {
		return `Not completed for registry purposes: ${act.scFailureReason.trim()}`
	}
	if (act.pdfUploadPending) {
		return "Not completed: notarized electronic document pending upload to ENF"
	}
	const explicitRemark = notarialFeeReasonDisplay(act.feeRemarks)
	if (explicitRemark) return explicitRemark
	return enpRemarksForNotarialBook({ status: "completed", remark: null, empty: "—" })
}

export function generateCsvContent(acts: RegistryAct[]): string {
	const header = [
		"Entry No.",
		"Electronic Notarial Act",
		"Date and Time",
		"Document Title or Description",
		"Principals (Name and Address)",
		"Witnesses (Name and Address)",
		"Competent Evidence of Identity",
		"Fee Charged",
		"Parties Within Philippines Statement",
		"Mode (IEN/REN) and Circumstances",
		"Not Completed — Reasons",
		"Inspect / Copy / CTC Requests",
	].join(",")
	const rows = acts.map(a => {
		const principals = a.principals
			.map(p => {
				const name = p.name.trim()
				if (!name) return null
				const address = p.address?.trim() || NOTARIAL_BOOK_ADDRESS_MISSING
				return `${name}, ${address}`
			})
			.filter(Boolean)
			.join("; ")
		const witnesses = a.witnesses
			.map(name => {
				const trimmed = name.trim()
				if (!trimmed) return null
				const address = a.witnessAddressByName?.[trimmed.toLowerCase()]?.trim() || "—"
				return `${trimmed}, ${address}`
			})
			.filter(Boolean)
			.join("; ")
		const principalNames = a.principals.map(p => p.name.trim()).filter(Boolean)
		const witnessNames = a.witnesses.map(w => w.trim()).filter(Boolean)
		const identity = [
			...a.principals.map(p => {
				const name = p.name.trim()
				if (!name) return null
				const idType = formatPartyGovernmentIdEvidence(
					resolvePartyGovernmentId(a.partyIdentityEvidence, name, "principal", principalNames)
				)
				return `${name}: ${idType}`
			}),
			...witnessNames.map(name => {
				const idType = formatPartyGovernmentIdEvidence(
					resolvePartyGovernmentId(a.partyIdentityEvidence, name, "witness", witnessNames)
				)
				return `${name}: ${idType}`
			}),
		]
			.filter(Boolean)
			.join("; ")
		const mode =
			a.sessionMode === "in_person" ? "IEN" : a.sessionMode === "hybrid" ? "Hybrid" : "REN"
		const incomplete = formatNotCompletedReasons(a)
		const access = (a.enbAccessRequests ?? [])
			.map(
				r =>
					`${r.requestType}${r.certifiedTrueCopy ? " (CTC)" : ""}: ${r.requesterName} — ${r.outcome}`
			)
			.join(" | ")
		// The same resolver as the registry detail, the book PDF and the print view (QUA-622).
		const philippinesStatement = notarialBookLocationLines({
			notarizationLocation: a.notarizationLocation,
			appointmentLocation: a.appointmentLocation,
			listedLocation: a.location,
			partySigningLocations: a.partySigningLocations,
		}).join("; ")
		return [
			displayEntryNumber(a),
			scNotarialActLabel(a.actType),
			a.executedAt,
			a.documentTitle,
			principals,
			witnesses,
			identity,
			formatRegistryCsvFee(a),
			philippinesStatement,
			mode,
			incomplete,
			access,
		]
			.map(cell => `"${String(cell).replace(/"/g, '""')}"`)
			.join(",")
	})
	return [header, ...rows].join("\n")
}
