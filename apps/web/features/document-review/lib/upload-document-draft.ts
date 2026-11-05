import {
	normalizeWitnessEmail,
	signingPartyDisplayName,
	signingPartyLegalNameError,
	type AttestationPrincipalCapacity,
	type DocumentNotarizationMode,
	type DocumentSigningDetails,
	type DocumentSigningPartyDetail,
	type PartyAppearanceMode,
	type PartySigningStatus,
	type SigningPartyRole,
} from "@repo/contracts"

import { FUTURE_DATE_ERROR, isFutureDateKey } from "@/core/lib/manila-date-bounds"

import { normalizeSigningDetails } from "./document-signing-details"

/**
 * FEAT-033 principal upload, Step 2: what the uploader fills in for one document.
 *
 * Kept as raw form state (names are not trimmed or collapsed while typing, which is
 * what stripped spaces in BUG-016) and turned into the stored `DocumentSigningDetails`
 * shape only on submit.
 */
export type UploadPartyType = "individual" | "multiple"

export interface UploadSignerDraft {
	/** Stable React key. */
	key: string
	/** The account holder. Always the first signer, pre-filled, never removable. */
	isUploader: boolean
	firstName: string
	middleName: string
	lastName: string
	suffix: string
	email: string
	role: SigningPartyRole | null
	capacity: AttestationPrincipalCapacity | null
	signingType: PartySigningStatus | null
	signedAt: string
	signedLocation: string
	/** Hybrid documents only: REN or IEN for this signer. */
	method: PartyAppearanceMode | null
}

export interface UploadDocumentDraft {
	partyType: UploadPartyType | null
	mode: DocumentNotarizationMode | null
	signers: UploadSignerDraft[]
}

export interface UploaderIdentity {
	name: string
	firstName?: string | null
	middleName?: string | null
	lastName?: string | null
	email?: string | null
}

export const MAX_UPLOAD_SIGNERS = 20

let signerKeySeq = 0
function nextSignerKey(): string {
	signerKeySeq += 1
	return `signer-${signerKeySeq}`
}

export function createUploaderSigner(uploader: UploaderIdentity): UploadSignerDraft {
	return {
		key: nextSignerKey(),
		isUploader: true,
		firstName: uploader.firstName?.trim() ?? "",
		middleName: uploader.middleName?.trim() ?? "",
		lastName: uploader.lastName?.trim() ?? "",
		suffix: "",
		email: uploader.email?.trim() ?? "",
		// The booking client is always the principal downstream (party 0).
		role: "client",
		capacity: null,
		signingType: null,
		signedAt: "",
		signedLocation: "",
		method: null,
	}
}

export function createEmptySigner(): UploadSignerDraft {
	return {
		key: nextSignerKey(),
		isUploader: false,
		firstName: "",
		middleName: "",
		lastName: "",
		suffix: "",
		email: "",
		role: null,
		capacity: null,
		signingType: null,
		signedAt: "",
		signedLocation: "",
		method: null,
	}
}

export function createUploadDocumentDraft(
	uploader: UploaderIdentity,
	lockedMode?: DocumentNotarizationMode | null
): UploadDocumentDraft {
	return { partyType: null, mode: lockedMode ?? null, signers: [createUploaderSigner(uploader)] }
}

/** Keeps the uploader row in sync with the account (name and email are not editable). */
export function syncUploaderIdentity(
	draft: UploadDocumentDraft,
	uploader: UploaderIdentity
): UploadDocumentDraft {
	const first = draft.signers[0]
	if (!first?.isUploader) return draft
	const synced = createUploaderSigner(uploader)
	if (
		first.firstName === synced.firstName &&
		first.middleName === synced.middleName &&
		first.lastName === synced.lastName &&
		first.email === synced.email
	)
		return draft
	return {
		...draft,
		signers: [
			{
				...first,
				firstName: synced.firstName,
				middleName: synced.middleName,
				lastName: synced.lastName,
				email: synced.email,
			},
			...draft.signers.slice(1),
		],
	}
}

export function changePartyType(
	draft: UploadDocumentDraft,
	partyType: UploadPartyType
): UploadDocumentDraft {
	if (draft.partyType === partyType) return draft
	const uploader = draft.signers[0]!
	const signers =
		partyType === "individual"
			? [{ ...uploader, method: null }]
			: draft.signers.length > 1
				? draft.signers
				: [uploader, createEmptySigner()]
	// A single party is one signer, so Hybrid does not apply there.
	const mode = partyType === "individual" && draft.mode === "hybrid" ? null : draft.mode
	return { ...draft, partyType, mode, signers }
}

export function uploaderDisplayName(uploader: UploaderIdentity): string {
	return (
		signingPartyDisplayName({
			name: uploader.name,
			firstName: uploader.firstName ?? undefined,
			middleName: uploader.middleName ?? undefined,
			lastName: uploader.lastName ?? undefined,
		}) || uploader.name.trim()
	)
}

/** Field-level errors keyed `mode`, `partyType`, `signers.<i>.<field>`. */
/** REN signers must sign in their individual capacity. */
export function signerUsesRen(draft: UploadDocumentDraft, signer: UploadSignerDraft): boolean {
	if (draft.mode === "remote") return true
	return draft.partyType === "multiple" && draft.mode === "hybrid" && signer.method === "remote"
}

/** Capacity saved for a client signer: REN always forces Individual. */
export function effectiveSignerCapacity(
	draft: UploadDocumentDraft,
	signer: UploadSignerDraft
): UploadSignerDraft["capacity"] {
	if (signer.role !== "client") return null
	return signerUsesRen(draft, signer) ? "individual" : signer.capacity
}

export type UploadDocumentDraftErrors = Record<string, string>

export function validateUploadDocumentDraft(
	draft: UploadDocumentDraft,
	options: { uploaderEmail?: string | null; requireUnsigned?: boolean } = {}
): UploadDocumentDraftErrors {
	const errors: UploadDocumentDraftErrors = {}
	if (!draft.partyType)
		errors.partyType = "Choose who signs this document: only you, or you and others."
	if (!draft.mode) {
		errors.mode = "Choose how you'll meet the notary: online (REN), in person (IEN) or hybrid."
	} else if (draft.partyType === "individual" && draft.mode === "hybrid") {
		errors.mode = "Hybrid needs more than one signer. Choose online (REN) or in person (IEN)."
	}
	if (!draft.partyType) return errors
	const signers = draft.partyType === "individual" ? draft.signers.slice(0, 1) : draft.signers
	const reserved = options.uploaderEmail?.trim().toLowerCase() ?? ""
	const seenEmails = new Set<string>()
	signers.forEach((signer, index) => {
		const at = (field: string) => `signers.${index}.${field}`
		if (!signer.isUploader) {
			if (!signer.firstName.trim()) errors[at("firstName")] = "Enter their first name."
			if (!signer.lastName.trim()) errors[at("lastName")] = "Enter their last name."
			if (signer.firstName.trim() && signer.lastName.trim()) {
				const nameError = signingPartyLegalNameError({
					firstName: signer.firstName,
					lastName: signer.lastName,
				})
				if (nameError) errors[at("firstName")] = nameError
			}
			if (!signer.role) errors[at("role")] = "Choose whether this person is a client or a witness."
			const raw = signer.email.trim().toLowerCase()
			const email = normalizeWitnessEmail(raw)
			if (!raw) errors[at("email")] = "Enter their email address."
			else if (!email) errors[at("email")] = "Enter a valid email address, like name@example.com."
			else if (reserved && email === reserved)
				errors[at("email")] = "This is your email. Enter this signer's own email, not yours."
			else if (seenEmails.has(email))
				errors[at("email")] = "Another signer already uses this email. Each signer needs their own."
			if (email) seenEmails.add(email)
		}
		if (!signer.signingType) {
			errors[at("signingType")] = options.requireUnsigned
				? "This document type must be unsigned. You will sign it during the session."
				: "Say whether this document is already signed or will be signed at the session."
		} else if (options.requireUnsigned && signer.signingType === "pre_signed") {
			errors[at("signingType")] =
				"This document type must be unsigned. You will sign it during the session."
		}
		if (signer.role === "client" && !signerUsesRen(draft, signer) && !signer.capacity) {
			errors[at("capacity")] = "Choose who this signer is signing for: themselves or someone else."
		}
		if (!options.requireUnsigned && signer.signingType === "pre_signed") {
			if (!signer.signedAt.trim()) errors[at("signedAt")] = "Enter the date it was signed."
			else if (isFutureDateKey(signer.signedAt)) errors[at("signedAt")] = FUTURE_DATE_ERROR
			if (!signer.signedLocation.trim())
				errors[at("signedLocation")] = "Enter the place it was signed (city or municipality)."
		}
		if (draft.partyType === "multiple" && draft.mode === "hybrid" && !signer.method) {
			errors[at("method")] = "Choose how this signer will join: online (REN) or in person (IEN)."
		}
	})
	return errors
}

/** Readable list for the summary at the top of Step 2. */
export function describeUploadDocumentDraftErrors(
	draft: UploadDocumentDraft,
	errors: UploadDocumentDraftErrors
): string[] {
	return Object.entries(errors).map(([key, message]) => {
		const match = /^signers\.(\d+)\./.exec(key)
		if (!match) return message
		const index = Number(match[1])
		const signer = draft.signers[index]
		const label = signer?.isUploader ? "You" : `Signer ${index + 1}`
		return `${label}: ${message}`
	})
}

function clean(value: string): string {
	return value.trim().replace(/\s+/g, " ")
}

/**
 * Stored shape for one document. Pre-signed and For signature map onto the existing
 * document `mode` plus per-party `signingStatus` (QUA-206), so the ENP review, the
 * notarial book export and the quote keep reading the same fields.
 */
export function uploadDraftToSigningDetails(
	draft: UploadDocumentDraft,
	uploader: UploaderIdentity
): DocumentSigningDetails {
	const partyStructure = draft.partyType ?? "individual"
	const signers = partyStructure === "individual" ? draft.signers.slice(0, 1) : draft.signers
	const anyPreSigned = signers.some(signer => signer.signingType === "pre_signed")
	const uploaderName = uploaderDisplayName(uploader)
	const parties: DocumentSigningPartyDetail[] = signers.map((signer, index) => {
		const firstName = clean(signer.firstName)
		const middleName = clean(signer.middleName)
		const lastName = clean(signer.lastName)
		const suffix = clean(signer.suffix)
		const preSigned = signer.signingType === "pre_signed"
		const name = signer.isUploader
			? uploaderName
			: signingPartyDisplayName({ firstName, middleName, lastName, suffix })
		return {
			partyIndex: index,
			name,
			...(signer.isUploader ? {} : { role: signer.role ?? "witness" }),
			...(firstName && lastName
				? { firstName, middleName: middleName || null, lastName, suffix: suffix || null }
				: {}),
			email: signer.isUploader ? null : signer.email.trim().toLowerCase() || null,
			// Saved for every signer on every document (FEAT-033).
			signingStatus: signer.signingType,
			appearanceMode:
				partyStructure === "multiple" && draft.mode === "hybrid" ? signer.method : null,
			principalCapacity: effectiveSignerCapacity(draft, signer),
			signedAt: preSigned ? signer.signedAt.trim() || null : null,
			signedLocation: preSigned ? clean(signer.signedLocation) || null : null,
		}
	})
	return normalizeSigningDetails({
		mode: anyPreSigned ? "pre_signed" : "live",
		partyStructure,
		principalCapacity:
			(signers[0] ? effectiveSignerCapacity(draft, signers[0]) : null) ?? "individual",
		parties,
		...(draft.mode ? { notarizationMode: draft.mode } : {}),
	})
}

/**
 * Request-level session mode from the documents' own modes: one shared mode when every
 * document agrees, otherwise Hybrid.
 */
export function requestSessionModeFromDrafts(
	drafts: UploadDocumentDraft[]
): DocumentNotarizationMode | null {
	const modes = drafts.map(draft => draft.mode)
	if (modes.length === 0 || modes.some(mode => !mode)) return null
	const unique = new Set(modes)
	return unique.size === 1 ? (modes[0] as DocumentNotarizationMode) : "hybrid"
}

/** The uploader's own appearance on a Hybrid request: in person unless every document says remote. */
export function uploaderAppearanceFromDrafts(drafts: UploadDocumentDraft[]): PartyAppearanceMode {
	const methods = drafts.map(draft => {
		if (draft.mode === "remote" || draft.mode === "in_person") return draft.mode
		return draft.signers[0]?.method ?? "in_person"
	})
	return methods.length > 0 && methods.every(method => method === "remote") ? "remote" : "in_person"
}
