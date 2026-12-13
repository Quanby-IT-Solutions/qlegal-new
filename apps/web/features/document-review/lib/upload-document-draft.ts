import {
	normalizeWitnessEmail,
	sanitizeSigningDisplayName,
	sanitizeSigningNamePart,
	signingDetailsAwaitNotarySigners,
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
	/**
	 * QUA-762, added signers only. `linked`: picked from a registered account, so the
	 * name comes from that account. `pending_invite`: no account matched the email and
	 * the uploader chose "add as new signer"; they are invited at that email.
	 * Missing or null while the email is still being typed.
	 */
	accountStatus?: SignerAccountStatus | null
	/** Linked signers: the name parts came from the account and are read-only. */
	accountNamesLocked?: boolean
}

export type SignerAccountStatus = "linked" | "pending_invite"

/** One registered account from the signer email search (email + legal-name parts only). */
export interface SignerAccountPick {
	email: string
	firstName?: string
	middleName?: string
	lastName?: string
	suffix?: string
}

/**
 * Picking a registered account: email and name parts come from that account. Parts the
 * account does not have stay empty (a missing middle name or suffix is not invented).
 * The names lock when the account has a first and last name.
 */
export function signerPatchForAccountPick(account: SignerAccountPick): Partial<UploadSignerDraft> {
	const firstName = clean(account.firstName ?? "")
	const lastName = clean(account.lastName ?? "")
	return {
		email: account.email.trim().toLowerCase(),
		firstName,
		middleName: clean(account.middleName ?? ""),
		lastName,
		suffix: clean(account.suffix ?? ""),
		accountStatus: "linked",
		accountNamesLocked: Boolean(firstName && lastName),
	}
}

/** Clearing or changing a signer's email: names reset and unlock for manual entry. */
export function signerPatchForClearedAccount(): Partial<UploadSignerDraft> {
	return {
		email: "",
		firstName: "",
		middleName: "",
		lastName: "",
		suffix: "",
		accountStatus: null,
		accountNamesLocked: false,
	}
}

/** "No account found, add as new signer": keep the typed email, names stay manual. */
export function signerPatchForPendingInvite(email: string): Partial<UploadSignerDraft> {
	return {
		email: email.trim().toLowerCase(),
		accountStatus: "pending_invite",
		accountNamesLocked: false,
	}
}

/**
 * Typing in the email field. A pending-invite mark belongs to the address it was set
 * for, so editing the address clears it (the new address may have an account).
 */
export function signerPatchForTypedEmail(
	signer: UploadSignerDraft,
	email: string
): Partial<UploadSignerDraft> {
	if (signer.accountStatus === "pending_invite" || signer.accountStatus === "linked") {
		return { email, accountStatus: null, accountNamesLocked: false }
	}
	return { email }
}

export interface UploadDocumentDraft {
	partyType: UploadPartyType | null
	mode: DocumentNotarizationMode | null
	signers: UploadSignerDraft[]
	/**
	 * "I'm not a signer of this document": the uploader is only the requester. Saved as
	 * `requesterOnly` on party 0. Needs other signers, so the party type is multiple.
	 */
	uploaderNotSigner?: boolean
}

/** Tick or untick "I'm not a signer". Ticking forces multiple parties and drops Hybrid. */
export function setUploaderNotSigner(
	draft: UploadDocumentDraft,
	notSigner: boolean
): UploadDocumentDraft {
	if (Boolean(draft.uploaderNotSigner) === notSigner) return draft
	if (!notSigner) return { ...draft, uploaderNotSigner: false }
	const uploader = draft.signers[0]!
	const signers = draft.signers.length > 1 ? draft.signers : [uploader, createEmptySigner()]
	return {
		...draft,
		uploaderNotSigner: true,
		partyType: "multiple",
		mode: draft.mode === "hybrid" ? null : draft.mode,
		signers: signers.map(signer => ({ ...signer, method: null })),
	}
}

export interface UploaderIdentity {
	name: string
	firstName?: string | null
	middleName?: string | null
	lastName?: string | null
	suffix?: string | null
	email?: string | null
}

let signerKeySeq = 0
function nextSignerKey(): string {
	signerKeySeq += 1
	return `signer-${signerKeySeq}`
}

/**
 * Upload-for-client only has a display `name` on EnpClient. Split it so the
 * principal row has first/last for validation (read-only UI still shows the full name).
 * Scrubs OCR junk (e.g. leading `.` on a surname) so a locked principal can still validate.
 */
export function splitUploaderDisplayName(name: string): { firstName: string; lastName: string } {
	const parts = sanitizeSigningDisplayName(name).split(" ").filter(Boolean)
	if (parts.length === 0) return { firstName: "", lastName: "" }
	if (parts.length === 1) return { firstName: parts[0]!, lastName: "" }
	return { firstName: parts[0]!, lastName: parts.slice(1).join(" ") }
}

export function createUploaderSigner(uploader: UploaderIdentity): UploadSignerDraft {
	const parts = legalNamePartsFromIdentity(uploader)
	return {
		key: nextSignerKey(),
		isUploader: true,
		firstName: parts.firstName,
		middleName: parts.middleName,
		lastName: parts.lastName,
		suffix: parts.suffix,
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

/**
 * Keeps the uploader row in sync with the account. Email always follows the account.
 * Name parts follow the account only while the row still matches the previous account
 * values, so in-progress edits are not overwritten by a profile refetch.
 */
export function syncUploaderIdentity(
	draft: UploadDocumentDraft,
	uploader: UploaderIdentity,
	previousUploader?: UploaderIdentity | null
): UploadDocumentDraft {
	const first = draft.signers[0]
	if (!first?.isUploader) return draft
	const synced = createUploaderSigner(uploader)
	const namesPristine =
		previousUploader === undefined ||
		previousUploader === null ||
		legalNamePartsEqual(
			legalNamePartsFromSigner(first),
			legalNamePartsFromIdentity(previousUploader)
		)
	const nextFirstName = namesPristine ? synced.firstName : first.firstName
	const nextMiddleName = namesPristine ? synced.middleName : first.middleName
	const nextLastName = namesPristine ? synced.lastName : first.lastName
	const nextSuffix = namesPristine ? synced.suffix : first.suffix
	if (
		first.firstName === nextFirstName &&
		first.middleName === nextMiddleName &&
		first.lastName === nextLastName &&
		first.suffix === nextSuffix &&
		first.email === synced.email
	)
		return draft
	return {
		...draft,
		signers: [
			{
				...first,
				firstName: nextFirstName,
				middleName: nextMiddleName,
				lastName: nextLastName,
				suffix: nextSuffix,
				email: synced.email,
			},
			...draft.signers.slice(1),
		],
	}
}

export type UploaderLegalNameParts = {
	firstName: string
	middleName: string
	lastName: string
	suffix: string
}

export function legalNamePartsFromIdentity(uploader: UploaderIdentity): UploaderLegalNameParts {
	const firstName = sanitizeSigningNamePart(uploader.firstName ?? "")
	const middleName = sanitizeSigningNamePart(uploader.middleName ?? "")
	const lastName = sanitizeSigningNamePart(uploader.lastName ?? "")
	const suffix = clean(uploader.suffix ?? "")
	if (firstName || lastName) {
		return { firstName, middleName, lastName, suffix }
	}
	const split = splitUploaderDisplayName(uploader.name ?? "")
	return {
		firstName: sanitizeSigningNamePart(split.firstName),
		middleName: "",
		lastName: sanitizeSigningNamePart(split.lastName),
		suffix: "",
	}
}

export function legalNamePartsFromSigner(signer: UploadSignerDraft): UploaderLegalNameParts {
	return {
		firstName: clean(signer.firstName),
		middleName: clean(signer.middleName),
		lastName: clean(signer.lastName),
		suffix: clean(signer.suffix),
	}
}

export function legalNamePartsEqual(
	left: UploaderLegalNameParts,
	right: UploaderLegalNameParts
): boolean {
	return (
		left.firstName === right.firstName &&
		left.middleName === right.middleName &&
		left.lastName === right.lastName &&
		left.suffix === right.suffix
	)
}

export function uploaderLegalNameChanged(
	signer: UploadSignerDraft,
	uploader: UploaderIdentity
): boolean {
	return !legalNamePartsEqual(
		legalNamePartsFromSigner(signer),
		legalNamePartsFromIdentity(uploader)
	)
}

export function applyUploaderLegalNameToDraft(
	draft: UploadDocumentDraft,
	parts: UploaderLegalNameParts
): UploadDocumentDraft {
	const first = draft.signers[0]
	if (!first?.isUploader) return draft
	if (legalNamePartsEqual(legalNamePartsFromSigner(first), parts)) return draft
	return {
		...draft,
		signers: [{ ...first, ...parts }, ...draft.signers.slice(1)],
	}
}

export function propagateUploaderLegalName(
	drafts: Record<string, UploadDocumentDraft>,
	parts: UploaderLegalNameParts
): Record<string, UploadDocumentDraft> {
	let changed = false
	const next: Record<string, UploadDocumentDraft> = {}
	for (const [id, draft] of Object.entries(drafts)) {
		const synced = applyUploaderLegalNameToDraft(draft, parts)
		if (synced !== draft) changed = true
		next[id] = synced
	}
	return changed ? next : drafts
}

export function changePartyType(
	draft: UploadDocumentDraft,
	partyType: UploadPartyType
): UploadDocumentDraft {
	if (draft.partyType === partyType) return draft
	if (draft.uploaderNotSigner) return draft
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

/** Most signers a client can list on one upload (same cap as the ENP's quote). */
export const UPLOAD_SIGNER_COUNT_MAX = 20

/**
 * Signers on a document as the client counts them: every row except a requester-only
 * uploader. Zero until the client sets the number.
 */
export function uploadSignerCount(draft: UploadDocumentDraft): number {
	if (!draft.partyType) return 0
	const signers = draft.partyType === "individual" ? draft.signers.slice(0, 1) : draft.signers
	return signers.filter(signer => !(signer.isUploader && draft.uploaderNotSigner)).length
}

/** Fields the client sets once per document, then every listed signer shares. */
export type DocumentSigningStatusPatch = Partial<
	Pick<UploadSignerDraft, "signingType" | "signedAt" | "signedLocation">
>

/** True for the uploader row when they ticked "I am not a signer": it is never shown or numbered. */
export function isHiddenUploaderRow(
	draft: UploadDocumentDraft,
	signer: UploadSignerDraft
): boolean {
	return Boolean(signer.isUploader && draft.uploaderNotSigner)
}

/**
 * The number a signer is shown with (1, 2, 3...). A requester-only uploader row is hidden,
 * so the first visible signer is always "Signer 1" and not "Signer 2".
 */
export function signerDisplayNumber(draft: UploadDocumentDraft, index: number): number {
	let hidden = 0
	for (let i = 0; i < index; i++) {
		const signer = draft.signers[i]
		if (signer && isHiddenUploaderRow(draft, signer)) hidden += 1
	}
	return index + 1 - hidden
}

/** Index in `draft.signers` of the first signer the client sees, or -1 when none is set yet. */
export function firstVisibleSignerIndex(draft: UploadDocumentDraft): number {
	if (!draft.partyType) return -1
	const signers = draft.partyType === "individual" ? draft.signers.slice(0, 1) : draft.signers
	return signers.findIndex(signer => !isHiddenUploaderRow(draft, signer))
}

function signingStatusOf(signer: UploadSignerDraft): DocumentSigningStatusPatch {
	return {
		signingType: signer.signingType,
		signedAt: signer.signedAt,
		signedLocation: signer.signedLocation,
	}
}

/**
 * Client upload: "Have you already signed this document?" is asked once per document.
 * Copies one answer (with the date and place when pre-signed) onto every visible signer.
 */
export function applyDocumentSigningStatus(
	draft: UploadDocumentDraft,
	status: DocumentSigningStatusPatch
): UploadDocumentDraft {
	return {
		...draft,
		signers: draft.signers.map(signer =>
			isHiddenUploaderRow(draft, signer) ? signer : { ...signer, ...status }
		),
	}
}

/**
 * Client upload fills in what the slim signer rows never ask for: every listed signer is
 * a principal signing for themselves (the notary can change it on the quote), and they
 * share the document's "already signed?" answer.
 */
export function withClientSignerDefaults(
	draft: UploadDocumentDraft,
	status?: DocumentSigningStatusPatch
): UploadDocumentDraft {
	const source = status ?? signingStatusFrom(draft)
	return {
		...draft,
		signers: draft.signers.map(signer =>
			isHiddenUploaderRow(draft, signer)
				? signer
				: {
						...signer,
						role: signer.role ?? "client",
						capacity: signer.capacity ?? "individual",
						...source,
					}
		),
	}
}

function signingStatusFrom(draft: UploadDocumentDraft): DocumentSigningStatusPatch {
	const first = draft.signers.find(
		signer => !isHiddenUploaderRow(draft, signer) && signer.signingType
	)
	return first ? signingStatusOf(first) : {}
}

/**
 * Client upload: tick or untick "I am not a signer". Unticked (default) the uploader is
 * Signer 1. Ticked, the uploader is only the requester and is left out of the session.
 * The number of signers the client set stays the same (at least 1) either way.
 */
export function setUploaderNotSignerForClient(
	draft: UploadDocumentDraft,
	notSigner: boolean
): UploadDocumentDraft {
	const count = Math.max(1, uploadSignerCount(draft))
	const status = signingStatusFrom(draft)
	const next = setUploadSignerCount(setUploaderNotSigner(draft, notSigner), count)
	return withClientSignerDefaults(next, status)
}

/** Client upload: how the client meets the notary when they have not picked yet. */
export const CLIENT_UPLOAD_DEFAULT_MODE: DocumentNotarizationMode = "remote"

const CLIENT_UPLOAD_SIGNING_STATUS: DocumentSigningStatusPatch = {
	signingType: "to_sign",
	signedAt: "",
	signedLocation: "",
}

/**
 * Client upload (notary collects the signers): the client only says whether they sign,
 * how many people sign and how they meet the notary. The draft always has at least one
 * signer (the uploader when they sign), an Online (REN) or In person (IEN) mode (Hybrid
 * needs per-signer choices, which the notary handles), and every signer signs during the
 * session; the notary sets Pre-signed or For signature on the quote.
 * Returns the same draft when nothing needs filling in.
 */
export function withClientUploadDefaults(
	draft: UploadDocumentDraft,
	lockedMode?: DocumentNotarizationMode | null
): UploadDocumentDraft {
	const mode =
		lockedMode ?? (draft.mode && draft.mode !== "hybrid" ? draft.mode : CLIENT_UPLOAD_DEFAULT_MODE)
	const settled =
		Boolean(draft.partyType) &&
		draft.mode === mode &&
		draft.signers.every(
			signer =>
				isHiddenUploaderRow(draft, signer) ||
				(signer.signingType === "to_sign" &&
					signer.signedAt === "" &&
					signer.signedLocation === "" &&
					signer.role !== null &&
					signer.capacity !== null &&
					signer.method === null)
		)
	if (settled) return draft
	const counted = draft.partyType ? draft : setUploadSignerCount(draft, 1)
	return withClientSignerDefaults(
		{
			...counted,
			mode,
			signers: counted.signers.map(signer => (signer.method ? { ...signer, method: null } : signer)),
		},
		CLIENT_UPLOAD_SIGNING_STATUS
	)
}

/**
 * "Number of signers" on the client upload: grows or trims the signer rows to match.
 * The uploader row always stays first; added rows start empty and the last rows are the
 * ones removed. One signer is a single party, more is multiple (Hybrid needs multiple).
 */
export function setUploadSignerCount(
	draft: UploadDocumentDraft,
	count: number
): UploadDocumentDraft {
	const target = Math.min(UPLOAD_SIGNER_COUNT_MAX, Math.max(1, Math.floor(count)))
	const uploader = draft.signers[0]!
	const others = draft.signers.slice(1)
	const othersNeeded = draft.uploaderNotSigner ? target : target - 1
	const nextOthers =
		others.length >= othersNeeded
			? others.slice(0, othersNeeded)
			: [
					...others,
					...Array.from({ length: othersNeeded - others.length }, () => createEmptySigner()),
				]
	const signers = [uploader, ...nextOthers]
	if (signers.length === 1) {
		return withClientSignerDefaults(
			{
				...draft,
				partyType: "individual",
				mode: draft.mode === "hybrid" ? null : draft.mode,
				signers: [{ ...uploader, method: null }],
			},
			signingStatusFrom(draft)
		)
	}
	return withClientSignerDefaults(
		{ ...draft, partyType: "multiple", signers },
		signingStatusFrom(draft)
	)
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
	options: {
		uploaderEmail?: string | null
		requireUnsigned?: boolean
		/** Client upload asks for the number of signers instead of "who signs". */
		signerCountWording?: boolean
		/**
		 * Client upload: the notary adds each signer's name and email on the quote, so only
		 * the number of signers and the meeting mode are checked here.
		 */
		signersByNotary?: boolean
	} = {}
): UploadDocumentDraftErrors {
	const errors: UploadDocumentDraftErrors = {}
	if (options.signersByNotary) {
		if (!draft.partyType || uploadSignerCount(draft) < 1)
			errors.partyType = "Set the number of signers for this document."
		if (!draft.mode) {
			errors.mode = "Choose how you'll meet the notary: online (REN) or in person (IEN)."
		} else if (draft.mode === "hybrid") {
			errors.mode = "Choose online (REN) or in person (IEN)."
		}
		return errors
	}
	if (!draft.partyType)
		errors.partyType = options.signerCountWording
			? "Set the number of signers for this document."
			: "Choose who signs this document: only you, or you and others."
	if (!draft.mode) {
		errors.mode = "Choose how you'll meet the notary: online (REN), in person (IEN) or hybrid."
	} else if (draft.partyType === "individual" && draft.mode === "hybrid") {
		errors.mode = "Hybrid needs more than one signer. Choose online (REN) or in person (IEN)."
	}
	if (draft.uploaderNotSigner) {
		if (draft.mode === "hybrid") {
			errors.mode =
				"Hybrid isn't available when you're not a signer. Choose online (REN) or in person (IEN)."
		}
		if (!draft.signers.some(signer => !signer.isUploader)) {
			errors.signers = "Add at least one other signer, since you are not signing."
		}
	}
	if (!draft.partyType) return errors
	const signers = draft.partyType === "individual" ? draft.signers.slice(0, 1) : draft.signers
	const reserved = options.uploaderEmail?.trim().toLowerCase() ?? ""
	const seenEmails = new Set<string>()
	// Client upload (slim signer rows): the signing answer is asked once for the document,
	// so it is checked on the first listed signer, and role and capacity are defaulted.
	const documentLevelSigning = Boolean(options.signerCountWording)
	const signingIndex = documentLevelSigning ? firstVisibleSignerIndex(draft) : -1
	signers.forEach((signer, index) => {
		const at = (field: string) => `signers.${index}.${field}`
		// Not a signer: no name, signing status or capacity is needed from the uploader.
		if (signer.isUploader && draft.uploaderNotSigner) return
		if (signer.isUploader) {
			if (!signer.firstName.trim()) errors[at("firstName")] = "Enter your first name."
			if (!signer.lastName.trim()) errors[at("lastName")] = "Enter your last name."
			if (signer.firstName.trim() && signer.lastName.trim()) {
				const nameError = signingPartyLegalNameError({
					firstName: signer.firstName,
					lastName: signer.lastName,
				})
				if (nameError) errors[at("firstName")] = nameError
			}
		} else {
			if (!signer.firstName.trim()) errors[at("firstName")] = "Enter their first name."
			if (!signer.lastName.trim()) errors[at("lastName")] = "Enter their last name."
			if (signer.firstName.trim() && signer.lastName.trim()) {
				const nameError = signingPartyLegalNameError({
					firstName: signer.firstName,
					lastName: signer.lastName,
				})
				if (nameError) errors[at("firstName")] = nameError
			}
			if (!signer.role && !documentLevelSigning)
				errors[at("role")] = "Choose whether this person is a client or a witness."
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
		if (!documentLevelSigning || index === signingIndex) {
			if (!signer.signingType) {
				errors[at("signingType")] = options.requireUnsigned
					? "Jurat must be unsigned. You will sign it during the session."
					: "Say whether this document is already signed or will be signed at the session."
			} else if (options.requireUnsigned && signer.signingType === "pre_signed") {
				errors[at("signingType")] = "Jurat must be unsigned. You will sign it during the session."
			}
			if (
				!documentLevelSigning &&
				signer.role === "client" &&
				!signerUsesRen(draft, signer) &&
				!signer.capacity
			) {
				errors[at("capacity")] =
					"Choose who this signer is signing for: themselves or someone else."
			}
			if (!options.requireUnsigned && signer.signingType === "pre_signed") {
				if (!signer.signedAt.trim()) errors[at("signedAt")] = "Enter the date it was signed."
				else if (isFutureDateKey(signer.signedAt)) errors[at("signedAt")] = FUTURE_DATE_ERROR
				if (!signer.signedLocation.trim())
					errors[at("signedLocation")] = "Enter the place it was signed (city or municipality)."
			}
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
		const label = signer?.isUploader ? "You" : `Signer ${signerDisplayNumber(draft, index)}`
		return `${label}: ${message}`
	})
}

/** Document N, and the filename when the uploader gave one. */
export function documentUploadLabel(index: number, displayName?: string | null): string {
	const name = displayName?.trim()
	return name ? `Document ${index + 1} (${name})` : `Document ${index + 1}`
}

/**
 * Summary messages for one document, with date and place combined when both
 * are missing on a pre-signed signer.
 */
export function summarizeUploadDocumentDraftErrors(
	documentIndex: number,
	displayName: string | null | undefined,
	draft: UploadDocumentDraft,
	errors: UploadDocumentDraftErrors
): string[] {
	const label = documentUploadLabel(documentIndex, displayName)
	const used = new Set<string>()
	const messages: string[] = []
	const signerIndexes = new Set<number>()
	for (const key of Object.keys(errors)) {
		const match = /^signers\.(\d+)\.(signedAt|signedLocation)$/.exec(key)
		if (match) signerIndexes.add(Number(match[1]))
	}
	for (const signerIndex of [...signerIndexes].sort((a, b) => a - b)) {
		const dateKey = `signers.${signerIndex}.signedAt`
		const placeKey = `signers.${signerIndex}.signedLocation`
		const dateError = errors[dateKey]
		const placeError = errors[placeKey]
		used.add(dateKey)
		used.add(placeKey)
		const missingDate = Boolean(dateError) && dateError !== FUTURE_DATE_ERROR
		const futureDate = dateError === FUTURE_DATE_ERROR
		const missingPlace = Boolean(placeError)
		const multiple = draft.partyType === "multiple" && draft.signers.length > 1
		const signer = draft.signers[signerIndex]
		const who = multiple
			? signer?.isUploader
				? "You: "
				: `Signer ${signerDisplayNumber(draft, signerIndex)}: `
			: ""
		if (missingDate && missingPlace) {
			messages.push(`${label}: ${who}enter the date and place it was signed`)
		} else if (missingDate) {
			messages.push(`${label}: ${who}enter the date it was signed`)
		} else if (missingPlace) {
			messages.push(`${label}: ${who}enter the place it was signed`)
		}
		if (futureDate) {
			messages.push(`${label}: ${who}${FUTURE_DATE_ERROR}`)
		}
	}
	const rest: UploadDocumentDraftErrors = {}
	for (const [key, message] of Object.entries(errors)) {
		if (!used.has(key)) rest[key] = message
	}
	messages.push(
		...describeUploadDocumentDraftErrors(draft, rest).map(error => `${label}: ${error}`)
	)
	return messages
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
	sourceDraft: UploadDocumentDraft,
	uploader: UploaderIdentity,
	options: {
		/**
		 * Client upload: signers are saved as principals signing for themselves and share
		 * the document's "already signed?" answer.
		 */
		clientMinimal?: boolean
		/**
		 * Client upload where the notary collects the signers: only the uploader is saved
		 * (as requester-only when they do not sign), with the number of signers in
		 * `clientPartyCount`. The notary adds every other signer on the quote.
		 */
		signersByNotary?: boolean
	} = {}
): DocumentSigningDetails {
	if (options.signersByNotary) return clientCountOnlySigningDetails(sourceDraft, uploader)
	const draft = options.clientMinimal ? withClientSignerDefaults(sourceDraft) : sourceDraft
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
		const name = signingPartyDisplayName({
			firstName,
			middleName,
			lastName,
			suffix,
			name: signer.isUploader ? uploaderName : undefined,
		})
		const requesterOnly = Boolean(signer.isUploader && draft.uploaderNotSigner)
		return {
			partyIndex: index,
			name,
			...(signer.isUploader ? {} : { role: signer.role ?? "witness" }),
			...(requesterOnly ? { requesterOnly: true } : {}),
			...(firstName && lastName
				? { firstName, middleName: middleName || null, lastName, suffix: suffix || null }
				: {}),
			email: signer.isUploader ? null : signer.email.trim().toLowerCase() || null,
			// Requester-only uploader does not sign — never carry leftover signing facts.
			signingStatus: requesterOnly ? null : signer.signingType,
			appearanceMode:
				partyStructure === "multiple" && draft.mode === "hybrid" ? signer.method : null,
			principalCapacity: effectiveSignerCapacity(draft, signer),
			signedAt: requesterOnly ? null : preSigned ? signer.signedAt.trim() || null : null,
			signedLocation: requesterOnly
				? null
				: preSigned
					? clean(signer.signedLocation) || null
					: null,
			...(!signer.isUploader && signer.accountStatus === "pending_invite"
				? { pendingInvite: true }
				: {}),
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

function clientCountOnlySigningDetails(
	sourceDraft: UploadDocumentDraft,
	uploader: UploaderIdentity
): DocumentSigningDetails {
	const draft = withClientUploadDefaults(sourceDraft)
	const count = Math.max(1, uploadSignerCount(draft))
	const notSigner = Boolean(draft.uploaderNotSigner)
	const signer = draft.signers[0]!
	const firstName = clean(signer.firstName)
	const middleName = clean(signer.middleName)
	const lastName = clean(signer.lastName)
	const suffix = clean(signer.suffix)
	const party: DocumentSigningPartyDetail = {
		partyIndex: 0,
		name: signingPartyDisplayName({
			firstName,
			middleName,
			lastName,
			suffix,
			name: uploaderDisplayName(uploader),
		}),
		...(notSigner ? { requesterOnly: true } : {}),
		...(firstName && lastName
			? { firstName, middleName: middleName || null, lastName, suffix: suffix || null }
			: {}),
		email: null,
		signingStatus: notSigner ? null : "to_sign",
		appearanceMode: null,
		principalCapacity: notSigner ? null : "individual",
		signedAt: null,
		signedLocation: null,
	}
	return normalizeSigningDetails({
		mode: "live",
		partyStructure: count + (notSigner ? 1 : 0) > 1 ? "multiple" : "individual",
		principalCapacity: "individual",
		parties: [party],
		...(draft.mode ? { notarizationMode: draft.mode } : {}),
		clientPartyCount: count,
		// The uploader alone is the only signer: nobody is left for the notary to collect.
		...(notSigner || count > 1 ? { signersPendingNotary: true } : {}),
	})
}

/**
 * Restore Step 2 draft state from a cancelled review's stored `clientSigningDetails`.
 * Used when re-uploading so the client does not re-enter the long form.
 */
export function uploadDraftFromSigningDetails(
	details: DocumentSigningDetails | null | undefined,
	uploader: UploaderIdentity,
	fallbackMode?: DocumentNotarizationMode | null
): UploadDocumentDraft {
	if (!details) return createUploadDocumentDraft(uploader, fallbackMode)
	const partyType: UploadPartyType =
		details.partyStructure === "multiple" ? "multiple" : "individual"
	const mode = details.notarizationMode ?? fallbackMode ?? null
	const parties = partyType === "individual" ? details.parties.slice(0, 1) : details.parties.slice()
	const signers: UploadSignerDraft[] = parties.map((party, index) => {
		const isUploader = index === 0
		const split = isUploader
			? legalNamePartsFromIdentity(uploader)
			: {
					firstName: clean(party.firstName ?? ""),
					middleName: clean(party.middleName ?? ""),
					lastName: clean(party.lastName ?? ""),
					suffix: clean(party.suffix ?? ""),
				}
		const hasSplit = Boolean(split.firstName || split.lastName)
		const fromName = hasSplit ? split : splitUploaderDisplayName(party.name ?? "")
		return {
			key: nextSignerKey(),
			isUploader,
			firstName: hasSplit ? split.firstName : clean(fromName.firstName),
			middleName: hasSplit ? split.middleName : "",
			lastName: hasSplit ? split.lastName : clean(fromName.lastName),
			suffix: hasSplit ? split.suffix : "",
			email: isUploader
				? (uploader.email?.trim() ?? "")
				: (party.email?.trim().toLowerCase() ?? ""),
			role: isUploader ? "client" : (party.role ?? "witness"),
			capacity: party.principalCapacity ?? (isUploader ? details.principalCapacity : null),
			signingType:
				party.signingStatus ?? (details.mode === "pre_signed" ? "pre_signed" : "to_sign"),
			signedAt: party.signedAt?.trim() ?? "",
			signedLocation: party.signedLocation?.trim() ?? "",
			method: party.appearanceMode ?? null,
			...(party.pendingInvite
				? { accountStatus: "pending_invite" as const, accountNamesLocked: false }
				: {}),
		}
	})
	if (signers.length === 0) return createUploadDocumentDraft(uploader, mode)
	const restored: UploadDocumentDraft = {
		partyType,
		mode,
		signers,
		...(parties[0]?.requesterOnly ? { uploaderNotSigner: true } : {}),
	}
	// Client upload where the notary collects the signers: only the number was saved.
	const listed = uploadSignerCount(restored)
	if (
		signingDetailsAwaitNotarySigners(details) &&
		typeof details.clientPartyCount === "number" &&
		details.clientPartyCount > listed
	) {
		return {
			...restored,
			partyType: "multiple",
			signers: [
				...restored.signers,
				...Array.from({ length: details.clientPartyCount - listed }, () => createEmptySigner()),
			],
		}
	}
	return restored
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

/** Eligible signing/meeting fields copied with Autofill all documents (QUA-380). */
export const UPLOAD_DRAFT_AUTOFILL_FIELDS = ["partyType", "mode", "signers"] as const

export type UploadDraftAutofillField = (typeof UPLOAD_DRAFT_AUTOFILL_FIELDS)[number]

const UPLOAD_DRAFT_AUTOFILL_LABELS: Record<UploadDraftAutofillField, string> = {
	partyType: "Who signs this document",
	mode: "How you'll meet the notary",
	signers: "Signer details",
}

export interface UploadDraftAutofillOverwrite {
	fileObjectId: string
	documentName: string
	field: UploadDraftAutofillField
	label: string
	fromLabel: string
	toLabel: string
}

export interface UploadDraftAutofillDocument {
	fileObjectId: string
	displayName: string | null
}

export interface UploadDraftAutofillPlan {
	sourceId: string
	orderedIds: string[]
	source: UploadDocumentDraft
	resolvedById: Record<string, UploadDocumentDraft>
	overwrites: UploadDraftAutofillOverwrite[]
	nextDrafts: Record<string, UploadDocumentDraft>
}

function cloneSignerDraft(signer: UploadSignerDraft): UploadSignerDraft {
	return { ...signer, key: nextSignerKey() }
}

/**
 * Fresh draft copy for another document. Uploader identity stays tied to the
 * account; signing answers and additional signers come from `source`.
 */
export function copyEligibleUploadDocumentDraft(
	source: UploadDocumentDraft,
	options: {
		uploader: UploaderIdentity
		lockedMode?: DocumentNotarizationMode | null
	}
): UploadDocumentDraft {
	const lockedMode = options.lockedMode ?? null
	const mode = lockedMode ?? source.mode
	const partyType = source.partyType
	const sourceSigners =
		partyType === "individual" ? source.signers.slice(0, 1) : [...source.signers]
	const signers = sourceSigners.map((signer, index) => {
		if (index === 0 && signer.isUploader) {
			const identity = createUploaderSigner(options.uploader)
			return {
				...identity,
				role: signer.role,
				capacity: signer.capacity,
				signingType: signer.signingType,
				signedAt: signer.signedAt,
				signedLocation: signer.signedLocation,
				method: mode === "hybrid" ? signer.method : null,
			}
		}
		return {
			...cloneSignerDraft(signer),
			method: mode === "hybrid" ? signer.method : null,
		}
	})
	const resolvedMode = partyType === "individual" && mode === "hybrid" ? null : mode
	return {
		partyType,
		mode: resolvedMode,
		signers,
		...(source.uploaderNotSigner ? { uploaderNotSigner: true } : {}),
	}
}

function signerDraftEqual(left: UploadSignerDraft, right: UploadSignerDraft): boolean {
	return (
		left.isUploader === right.isUploader &&
		left.firstName === right.firstName &&
		left.middleName === right.middleName &&
		left.lastName === right.lastName &&
		left.suffix === right.suffix &&
		left.email === right.email &&
		left.role === right.role &&
		left.capacity === right.capacity &&
		left.signingType === right.signingType &&
		left.signedAt === right.signedAt &&
		left.signedLocation === right.signedLocation &&
		left.method === right.method
	)
}

export function uploadDraftsRawEqual(
	left: UploadDocumentDraft,
	right: UploadDocumentDraft
): boolean {
	if (left.partyType !== right.partyType || left.mode !== right.mode) return false
	if (Boolean(left.uploaderNotSigner) !== Boolean(right.uploaderNotSigner)) return false
	if (left.signers.length !== right.signers.length) return false
	return left.signers.every((signer, index) => {
		const other = right.signers[index]
		return other !== null && other !== undefined && signerDraftEqual(signer, other)
	})
}

export function isUntouchedUploadDocumentDraft(
	draft: UploadDocumentDraft,
	uploader: UploaderIdentity,
	lockedMode?: DocumentNotarizationMode | null
): boolean {
	return uploadDraftsRawEqual(draft, createUploadDocumentDraft(uploader, lockedMode))
}

function partyTypeLabel(value: UploadPartyType | null): string {
	if (value === "individual") return "Only me (single party)"
	if (value === "multiple") return "Me and others (multiple parties)"
	return ""
}

function modeLabel(value: DocumentNotarizationMode | null): string {
	if (value === "remote") return "Online (REN)"
	if (value === "in_person") return "In person (IEN)"
	if (value === "hybrid") return "Hybrid"
	return ""
}

function signersSummary(draft: UploadDocumentDraft): string {
	if (!draft.partyType) return ""
	const signers = draft.partyType === "individual" ? draft.signers.slice(0, 1) : draft.signers
	const parts = signers.map((signer, index) => {
		const who = signer.isUploader
			? "You"
			: [signer.firstName, signer.lastName]
					.map(part => part.trim())
					.filter(Boolean)
					.join(" ") || `Signer ${index + 1}`
		const status =
			signer.isUploader && draft.uploaderNotSigner
				? "not signing"
				: signer.signingType === "pre_signed"
					? "pre-signed"
					: signer.signingType === "to_sign"
						? "for signature"
						: "signing unset"
		return `${who} (${status})`
	})
	return parts.join(", ")
}

function displayDraftAutofillValue(
	field: UploadDraftAutofillField,
	draft: UploadDocumentDraft
): string {
	if (field === "partyType") return partyTypeLabel(draft.partyType)
	if (field === "mode") return modeLabel(draft.mode)
	return signersSummary(draft)
}

function draftFieldIsEmpty(field: UploadDraftAutofillField, draft: UploadDocumentDraft): boolean {
	if (field === "partyType") return draft.partyType === null || draft.partyType === undefined
	if (field === "mode") return draft.mode === null || draft.mode === undefined
	if (!draft.partyType) return true
	return draft.signers.every(
		signer => signer.signingType === null || signer.signingType === undefined
	)
}

function draftFieldDiffers(
	field: UploadDraftAutofillField,
	source: UploadDocumentDraft,
	dest: UploadDocumentDraft
): boolean {
	if (field === "partyType") return source.partyType !== dest.partyType
	if (field === "mode") return source.mode !== dest.mode
	if (Boolean(source.uploaderNotSigner) !== Boolean(dest.uploaderNotSigner)) return true
	const left = source.partyType === "individual" ? source.signers.slice(0, 1) : source.signers
	const right = dest.partyType === "individual" ? dest.signers.slice(0, 1) : dest.signers
	if (left.length !== right.length) return true
	return left.some((signer, index) => {
		const other = right[index]
		return other === null || other === undefined || !signerDraftEqual(signer, other)
	})
}

export function resolveUploadDocumentDraft(
	draftsByFile: Record<string, UploadDocumentDraft>,
	fileObjectId: string,
	uploader: UploaderIdentity,
	lockedMode?: DocumentNotarizationMode | null
): UploadDocumentDraft {
	return draftsByFile[fileObjectId] ?? createUploadDocumentDraft(uploader, lockedMode)
}

/** Merge live autofill into a destination draft (mirrors notarization propagate rules). */
export function mergeAutofillIntoUploadDraft(
	source: UploadDocumentDraft,
	dest: UploadDocumentDraft,
	options: {
		uploader: UploaderIdentity
		lockedMode?: DocumentNotarizationMode | null
		lastMirroredSource?: UploadDocumentDraft | null
	}
): UploadDocumentDraft {
	const lockedMode = options.lockedMode ?? null
	if (
		isUntouchedUploadDocumentDraft(dest, options.uploader, lockedMode) ||
		(options.lastMirroredSource !== null &&
			options.lastMirroredSource !== undefined &&
			uploadDraftsRawEqual(dest, options.lastMirroredSource))
	) {
		return copyEligibleUploadDocumentDraft(source, {
			uploader: options.uploader,
			lockedMode,
		})
	}
	if (!draftFieldIsEmpty("partyType", dest) || !draftFieldIsEmpty("mode", dest)) {
		return dest
	}
	if (!draftFieldIsEmpty("signers", dest)) return dest
	return copyEligibleUploadDocumentDraft(source, {
		uploader: options.uploader,
		lockedMode,
	})
}

export function seedNewlyAddedUploadDrafts(input: {
	autofillEnabled: boolean
	sourceId: string
	source: UploadDocumentDraft
	addedIds: readonly string[]
	draftsByFile: Record<string, UploadDocumentDraft>
	uploader: UploaderIdentity
	lockedMode?: DocumentNotarizationMode | null
}): Record<string, UploadDocumentDraft> {
	if (!input.autofillEnabled || input.addedIds.length === 0) return input.draftsByFile
	let next: Record<string, UploadDocumentDraft> | null = null
	for (const id of input.addedIds) {
		if (id === input.sourceId) continue
		if (!next) next = { ...input.draftsByFile }
		next[id] = copyEligibleUploadDocumentDraft(input.source, {
			uploader: input.uploader,
			lockedMode: input.lockedMode,
		})
	}
	return next ?? input.draftsByFile
}

export interface PropagateUploadDraftAutofillResult {
	draftsByFile: Record<string, UploadDocumentDraft>
	lastMirroredSource: UploadDocumentDraft | null
}

export function propagateUploadDraftAutofillWhileEnabled(input: {
	autofillEnabled: boolean
	documents: readonly UploadDraftAutofillDocument[]
	draftsByFile: Record<string, UploadDocumentDraft>
	uploader: UploaderIdentity
	lockedMode?: DocumentNotarizationMode | null
	pinnedIds?: ReadonlySet<string>
	lastMirroredSource?: UploadDocumentDraft | null
}): PropagateUploadDraftAutofillResult {
	const lastMirroredSource = input.lastMirroredSource ?? null
	if (!input.autofillEnabled || input.documents.length < 2) {
		return { draftsByFile: input.draftsByFile, lastMirroredSource }
	}
	const sourceDocument = input.documents[0]
	if (!sourceDocument) {
		return { draftsByFile: input.draftsByFile, lastMirroredSource }
	}
	const sourceId = sourceDocument.fileObjectId
	const lockedMode = input.lockedMode ?? null
	const source = resolveUploadDocumentDraft(
		input.draftsByFile,
		sourceId,
		input.uploader,
		lockedMode
	)
	if (isUntouchedUploadDocumentDraft(source, input.uploader, lockedMode)) {
		return { draftsByFile: input.draftsByFile, lastMirroredSource }
	}
	let next: Record<string, UploadDocumentDraft> | null = null
	for (let index = 1; index < input.documents.length; index++) {
		const document = input.documents[index]
		if (!document || document.fileObjectId === sourceId) continue
		const id = document.fileObjectId
		if (input.pinnedIds?.has(id)) continue
		const dest = resolveUploadDocumentDraft(input.draftsByFile, id, input.uploader, lockedMode)
		const merged = mergeAutofillIntoUploadDraft(source, dest, {
			uploader: input.uploader,
			lockedMode,
			lastMirroredSource,
		})
		if (uploadDraftsRawEqual(merged, dest) && input.draftsByFile[id]) continue
		if (
			uploadDraftsRawEqual(merged, dest) &&
			!input.draftsByFile[id] &&
			isUntouchedUploadDocumentDraft(merged, input.uploader, lockedMode)
		) {
			continue
		}
		if (!next) next = { ...input.draftsByFile }
		next[id] = merged
	}
	return {
		draftsByFile: next ?? input.draftsByFile,
		lastMirroredSource: copyEligibleUploadDocumentDraft(source, {
			uploader: input.uploader,
			lockedMode,
		}),
	}
}

/** One-time draft copy plan. Returns null when fewer than two documents are present. */
export function planUploadDraftAutofill(
	documents: readonly UploadDraftAutofillDocument[],
	draftsByFile: Record<string, UploadDocumentDraft>,
	options: {
		uploader: UploaderIdentity
		lockedMode?: DocumentNotarizationMode | null
	}
): UploadDraftAutofillPlan | null {
	const sourceDocument = documents[0]
	if (!sourceDocument || documents.length < 2) return null
	const lockedMode = options.lockedMode ?? null
	const sourceId = sourceDocument.fileObjectId
	const source = resolveUploadDocumentDraft(draftsByFile, sourceId, options.uploader, lockedMode)
	const orderedIds = documents.map(document => document.fileObjectId)
	const resolvedById: Record<string, UploadDocumentDraft> = { [sourceId]: source }
	const overwrites: UploadDraftAutofillOverwrite[] = []
	const nextDrafts = { ...draftsByFile }
	documents.forEach((document, index) => {
		if (index === 0 || document.fileObjectId === sourceId) return
		const resolved = resolveUploadDocumentDraft(
			draftsByFile,
			document.fileObjectId,
			options.uploader,
			lockedMode
		)
		resolvedById[document.fileObjectId] = resolved
		const documentName = document.displayName?.trim() || `Document ${index + 1}`
		for (const field of UPLOAD_DRAFT_AUTOFILL_FIELDS) {
			if (draftFieldIsEmpty(field, resolved) || !draftFieldDiffers(field, source, resolved)) {
				continue
			}
			overwrites.push({
				fileObjectId: document.fileObjectId,
				documentName,
				field,
				label: UPLOAD_DRAFT_AUTOFILL_LABELS[field],
				fromLabel: displayDraftAutofillValue(field, resolved),
				toLabel: displayDraftAutofillValue(field, source),
			})
		}
		nextDrafts[document.fileObjectId] = copyEligibleUploadDocumentDraft(source, {
			uploader: options.uploader,
			lockedMode,
		})
	})
	return { sourceId, orderedIds, source, resolvedById, overwrites, nextDrafts }
}

export function uploadDraftAutofillPlansMatch(
	preview: UploadDraftAutofillPlan,
	fresh: UploadDraftAutofillPlan
): boolean {
	if (preview.sourceId !== fresh.sourceId) return false
	if (preview.orderedIds.length !== fresh.orderedIds.length) return false
	for (let index = 0; index < preview.orderedIds.length; index++) {
		if (preview.orderedIds[index] !== fresh.orderedIds[index]) return false
	}
	if (!uploadDraftsRawEqual(preview.source, fresh.source)) return false
	for (const id of preview.orderedIds) {
		const left = preview.resolvedById[id]
		const right = fresh.resolvedById[id]
		if (!left || !right || !uploadDraftsRawEqual(left, right)) return false
	}
	return true
}
