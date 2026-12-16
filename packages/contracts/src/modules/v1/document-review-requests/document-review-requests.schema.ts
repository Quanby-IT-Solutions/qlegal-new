import { z } from "zod"

import {
	FUTURE_MANILA_CALENDAR_DATE_ERROR,
	isFutureManilaCalendarYmd,
} from "../../../utils/manila-time.js"
import {
	AppointmentNotarizationTypeEnum,
	AppointmentPurposeEnum,
	AppointmentSchema,
	AppointmentSessionModeEnum,
	BookingQuoteLineItemSchema,
	ConsultationQuoteLineItemSchema,
} from "../appointments/appointments.schema.js"
import { EdstCountSchema } from "../appointments/edst.schema.js"
import { HybridParticipantsSchema } from "../appointments/hybrid-participants.js"
import {
	NewBookingSignerAdmissionModeSchema,
	SignerAdmissionModeEnum,
} from "../appointments/signer-admission-mode.js"
import { isRetiredLegalExpertiseField } from "../auth-profile/legal-expertise-fields.js"
import { LegalSpecializationsSchema } from "../auth-profile/legal-specializations.js"
import { MeetingAddressSchema } from "../enp-saved-addresses/enp-saved-addresses.schema.js"
import {
	AttestationPrincipalCapacityEnum,
	SigningModeEnum,
} from "../ien-attestation/ien-attestation.schema.js"
import { SignerAppearanceModeEnum } from "../sessions/sessions.schema.js"
import { composeCanonicalDisplayName } from "../shared/canonical-display-name.js"
import {
	refineBillingArrangementPlatformFee,
	refineExternalPaidFeeForQuote,
	refineWaivedNotarialFee,
} from "../shared/external-paid-fee.js"
import {
	ExternalPaymentDetailsSchema,
	QuotePaymentChannelEnum,
	refineQuotePaymentChannel,
} from "../shared/external-payment.schema.js"
import {
	notarialActRequiresUnsigned,
	PH_DOCUMENT_TYPE_OTHER_MAX_LENGTH,
	PhNotarialDocumentTypeEnum,
	refinePhDocumentTypeSelection,
} from "../shared/ph-notarial-document-type.js"
import {
	QUOTE_SIGNING_PARTIES_MAX,
	type QuoteSigningPartyInput,
} from "../shared/quote-signing-parties.js"
import {
	EXPECTED_SESSION_SIGNER_COUNT_DEFAULT,
	EXPECTED_SESSION_SIGNER_COUNT_MIN,
	ExpectedSessionSignerCountSchema,
	isRequesterOnlyParty,
	quotedSessionSignerCountForDocumentSigning,
	SessionSignerRoleSchema,
	SessionSignerRolesSchema,
	SessionSignerSlotsSchema,
} from "../shared/schemas.js"
import { CtcStageEnum, CtcSupportingFilesSchema } from "../signed/ctc-request.schema.js"
import {
	CONSULTATION_DURATION_OPTIONS_MINUTES,
	isConsultationDurationMinutes,
} from "./consultation-duration.js"
import {
	CtcDecisionSchema,
	CtcRequestLetterInputSchema,
	CtcRequestLetterSchema,
} from "./ctc-decision.schema.js"
import {
	DOCUMENT_UPLOAD_LIMIT_BASE_MB,
	DocumentUploadLimitMbSchema,
} from "./document-upload-limit.js"
import {
	isRenSessionDurationMinutes,
	REN_SESSION_DURATION_OPTIONS_MINUTES,
} from "./ren-session-duration.js"

export {
	CONSULTATION_DURATION_OPTIONS_MINUTES,
	CONSULTATION_DURATION_STEP_MINUTES,
	CONSULTATION_RATE_PHP_PER_STEP,
	DEFAULT_CONSULTATION_DURATION_MINUTES,
	consultationFeePhpForDuration,
	formatConsultationDurationLabel,
	isConsultationDurationMinutes,
} from "./consultation-duration.js"
export type { ConsultationDurationMinutes } from "./consultation-duration.js"
export {
	DEFAULT_REN_SESSION_DURATION_MINUTES,
	REN_SESSION_DURATION_ADVISORY,
	REN_SESSION_DURATION_ADVISORY_EXTENSION,
	REN_SESSION_DURATION_OPTIONS_MINUTES,
	REN_SESSION_LONGER_DURATION_DOC_THRESHOLD,
	formatRenSessionDurationLabel,
	isRenSessionDurationMinutes,
	recommendedRenSessionDurationMinutes,
} from "./ren-session-duration.js"
export type { RenSessionDurationMinutes } from "./ren-session-duration.js"

export {
	EXPECTED_SESSION_SIGNER_COUNT_DEFAULT,
	EXPECTED_SESSION_SIGNER_COUNT_MAX,
	EXPECTED_SESSION_SIGNER_COUNT_MIN,
	ExpectedSessionSignerCountSchema,
	SessionSignerRoleSchema,
	SessionSignerRolesSchema,
	SessionSignerSlotsSchema,
} from "../shared/schemas.js"
export type { SessionSignerRole, SessionSignerSlot } from "../shared/schemas.js"
export {
	DOCUMENT_UPLOAD_LIMIT_BASE_MB,
	DOCUMENT_UPLOAD_LIMIT_MAX_MB,
	DocumentUploadLimitMbSchema,
	MAX_DOCUMENT_REVIEW_DOCUMENTS,
	bytesForUploadLimitMb,
	normalizeDocumentUploadLimitMb,
} from "./document-upload-limit.js"
export type { DocumentUploadLimitMb } from "./document-upload-limit.js"

/**
 * How long an assigned ENP has to send a quote after approving from the open pool.
 * Direct client→ENP bookings have no quote-send deadline.
 * Open-pool availability uses {@link DOCUMENT_REVIEW_OPEN_POOL_RETENTION_MS} instead.
 */
export const DOCUMENT_REVIEW_QUOTE_SEND_WINDOW_MS = 30 * 60 * 1000

/** @deprecated Prefer {@link DOCUMENT_REVIEW_QUOTE_SEND_WINDOW_MS}. */
export const DOCUMENT_REVIEW_MARKETPLACE_OFFER_WINDOW_MS = DOCUMENT_REVIEW_QUOTE_SEND_WINDOW_MS

export function documentReviewQuoteSendExpiresAt(from: Date = new Date()): Date {
	return new Date(from.getTime() + DOCUMENT_REVIEW_QUOTE_SEND_WINDOW_MS)
}

/**
 * How long an unclaimed open-pool upload stays on Available Documents.
 * Measured from the request `createdAt` (original client upload).
 */
export const DOCUMENT_REVIEW_OPEN_POOL_RETENTION_MS = 24 * 60 * 60 * 1000

/**
 * When to email the client a completeness follow-up while the upload is still
 * in the open pool (halfway through the retention window).
 */
export const DOCUMENT_REVIEW_OPEN_POOL_COMPLETENESS_REMINDER_MS = 12 * 60 * 60 * 1000

export function documentReviewOpenPoolExpiresAt(from: Date = new Date()): Date {
	return new Date(from.getTime() + DOCUMENT_REVIEW_OPEN_POOL_RETENTION_MS)
}

/** True while an open-pool upload is still within the 24-hour Available Documents window. */
export function isOpenPoolUploadWithinRetention(
	createdAt: string | Date | null | undefined,
	nowMs: number,
	retentionMs: number = DOCUMENT_REVIEW_OPEN_POOL_RETENTION_MS
): boolean {
	if (createdAt === null || createdAt === undefined) return false
	const createdMs = createdAt instanceof Date ? createdAt.getTime() : Date.parse(String(createdAt))
	if (!Number.isFinite(createdMs)) return false
	return createdMs + retentionMs > nowMs
}

/**
 * After this many distinct ENP declines on one open-pool upload, stop recirculating
 * it back to Available Documents — cancel and ask the client to rebook.
 */
export const DOCUMENT_REVIEW_OPEN_POOL_MAX_ENP_DECLINES = 5

function parseOpenPoolScheduleInstant(value: unknown): number | null {
	if (typeof value !== "string" && !(value instanceof Date)) return null
	const ms = value instanceof Date ? value.getTime() : Date.parse(value)
	return Number.isFinite(ms) ? ms : null
}

/**
 * Collect client-proposed meeting times from `proposedSlots` and
 * `sessionSignerSlots[].scheduledAt`. Empty means no schedule constraint.
 */
export function openPoolClientScheduleInstants(input: {
	proposedSlots?: readonly unknown[] | null
	sessionSignerSlots?: readonly unknown[] | null
}): number[] {
	const out: number[] = []
	for (const slot of input.proposedSlots ?? []) {
		const ms = parseOpenPoolScheduleInstant(slot)
		if (ms !== null) out.push(ms)
	}
	for (const slot of input.sessionSignerSlots ?? []) {
		if (!slot || typeof slot !== "object") continue
		const scheduledAt = (slot as { scheduledAt?: unknown }).scheduledAt
		const ms = parseOpenPoolScheduleInstant(scheduledAt)
		if (ms !== null) out.push(ms)
	}
	return out
}

/**
 * True when the upload listed at least one client schedule time and every such
 * time is already in the past (grace of 0 ms — callers may pass a padded `nowMs`).
 */
export function isOpenPoolClientSchedulePast(
	input: {
		proposedSlots?: readonly unknown[] | null
		sessionSignerSlots?: readonly unknown[] | null
	},
	nowMs: number
): boolean {
	const instants = openPoolClientScheduleInstants(input)
	if (instants.length === 0) return false
	return instants.every(ms => ms <= nowMs)
}

/**
 * Reasons an open-pool upload should be cancelled instead of released / kept open.
 * Used on ENP decline (stop recirculation) and on the retention cron.
 */
export type OpenPoolCancelInsteadOfReleaseReason =
	| "retention_expired"
	| "schedule_past"
	| "too_many_declines"

export function openPoolCancelInsteadOfReleaseReason(input: {
	createdAt: string | Date | null | undefined
	proposedSlots?: readonly unknown[] | null
	sessionSignerSlots?: readonly unknown[] | null
	/** Distinct ENP declines already recorded for this upload (including the current one). */
	enpDeclineCount: number
	nowMs: number
}): OpenPoolCancelInsteadOfReleaseReason | null {
	if (!isOpenPoolUploadWithinRetention(input.createdAt, input.nowMs)) {
		return "retention_expired"
	}
	if (
		isOpenPoolClientSchedulePast(
			{
				proposedSlots: input.proposedSlots,
				sessionSignerSlots: input.sessionSignerSlots,
			},
			input.nowMs
		)
	) {
		return "schedule_past"
	}
	if (input.enpDeclineCount >= DOCUMENT_REVIEW_OPEN_POOL_MAX_ENP_DECLINES) {
		return "too_many_declines"
	}
	return null
}

export function openPoolCancelInsteadOfReleaseNotice(
	reason: OpenPoolCancelInsteadOfReleaseReason
): string {
	switch (reason) {
		case "retention_expired":
			return "This upload was removed from Available Documents because it was not claimed within 24 hours. Please upload a new document."
		case "schedule_past":
			return "This upload was removed from Available Documents because the proposed meeting time has passed. Please upload a new document with a new time."
		case "too_many_declines":
			return "This upload was removed from Available Documents after several notaries declined it. Please upload a new document (check IEN vs REN and your meeting time)."
	}
}

/** Max concurrent exclusive open-pool approvals an ENP may hold at once. */
export const DOCUMENT_REVIEW_ENP_MAX_ACTIVE_EXCLUSIVE_UPLOADS = 3

/**
 * After the client denies an ENP who approved their upload, that ENP may approve
 * the same upload again once this cooldown has elapsed.
 */
export const DOCUMENT_REVIEW_ENP_DENIAL_COOLDOWN_MS = 30 * 60 * 1000

export const DocumentReviewOfferStatusEnum = z.enum(["active", "accepted", "withdrawn"])

export const DocumentReviewOfferSchema = z.object({
	id: z.string(),
	reviewRequestId: z.string(),
	enpId: z.string(),
	enpName: z.string(),
	status: DocumentReviewOfferStatusEnum,
	quoteNotes: z.string().nullable(),
	/** Secretary the client contacts after uploading proof of payment. */
	quoteSecretaryName: z.string().nullable().default(null),
	quoteSecretaryPhone: z.string().nullable().default(null),
	quoteProposedSlots: z.array(z.string()).default([]),
	quoteDurationMinutes: z.number().int().positive().nullable(),
	quoteTotalPhp: z.number().int().nonnegative(),
	/** Fee already paid outside QLegal when this offer's platform total is ₱0. */
	quoteExternalPaidFeePhp: z.number().int().positive().nullable().default(null),
	enpRecordingRequested: z.boolean().default(false),
	createdAt: z.string(),
	updatedAt: z.string(),
})

export type DocumentReviewOffer = z.infer<typeof DocumentReviewOfferSchema>

export const DocumentReviewRequestStatusEnum = z.enum([
	"open",
	"pending",
	"quote_sent",
	/** Certified True Copy: paid, waiting for the ENP to approve or deny (RON-125). */
	"awaiting_enp_approval",
	"approved",
	"rejected",
	"declined",
	"cancelled",
])

export const DocumentReviewApprovalPathEnum = z.enum(["meeting", "quicksign"])

export const DocumentReviewInitiatedByEnum = z.enum(["client", "enp"])

export type DocumentReviewApprovalPath = z.infer<typeof DocumentReviewApprovalPathEnum>

/** DMS correlation metadata, never authorization to modify a DMS record. */
export const DmsDocumentReferenceSchema = z
	.object({
		recordId: z.string().trim().min(1).max(200),
		documentId: z.string().trim().min(1).max(200),
		requestId: z.string().uuid(),
	})
	.strict()

/** DMS-selected hints only; the ENP determines the final instrument and notarial act. */
export const DmsDocumentMetadataSchema = z
	.object({
		category: z.string().trim().min(1).max(180),
		subtype: z.string().trim().min(1).max(180),
		notarialAct: z.string().trim().min(1).max(80),
	})
	.strict()

export const DmsNotarizedResultSchema = z
	.object({
		status: z.enum(["pending", "completed"]),
		completedAt: z.string().nullable(),
		fileId: z.string().nullable(),
		appointmentId: z.string().nullable(),
		/**
		 * QuickSign/appointment document file id used by `/sessions/meetings/.../notarized-pdf`.
		 * Differs from the review upload file when IEN copied the PDF into the signing project.
		 */
		signingDocumentFileId: z.string().nullable().optional(),
		checksumSha256: z
			.string()
			.regex(/^[a-f0-9]{64}$/)
			.nullable(),
		sizeBytes: z.number().int().positive().nullable(),
	})
	.superRefine((value, ctx) => {
		if (
			value.status === "completed" &&
			(!value.completedAt ||
				!value.fileId ||
				!value.appointmentId ||
				!value.checksumSha256 ||
				!value.sizeBytes)
		)
			ctx.addIssue({ code: "custom", message: "Completed results require all artifact fields" })
	})

export const DocumentReviewFileVersionSchema = z.object({
	version: z.number().int().positive(),
	fileObjectId: z.string(),
	displayName: z.string().nullable(),
	uploadedByRole: z.enum(["client", "enp"]),
	createdAt: z.string(),
})

const witnessEmailSchema = z.string().trim().toLowerCase().email()

/** At least two letters. Rejects a single initial such as "J". */
const SIGNING_PARTY_NAME_PART = /^[A-Za-zÑñ][A-Za-zÑñ'\-. ]{1,}$/
/** One token of a full name. The first and last tokens must be at least two letters. */
const SIGNING_PARTY_NAME_TOKEN = /^[A-Za-zÑñ][A-Za-zÑñ'\-.]*$/
const SIGNING_PARTY_SUFFIX = /^(jr|sr|ii|iii|iv|v|vi|vii|viii|ix|x)\.?$/i

export const SIGNING_PARTY_LEGAL_NAME_MESSAGE = "Enter the full legal name as it appears on the ID."

/** Role a client can assign to an added signing party. Legacy `enp` is not a choice. */
export const SigningPartyRoleSchema = z.enum(["client", "witness"])
export type SigningPartyRole = z.infer<typeof SigningPartyRoleSchema>

export const ENP_SIGNING_PARTY_ROLE_MESSAGE = "Party role must be client or witness."

/** Message when a create or update payload still names the removed ENP party role. */
export function enpSigningPartyRoleMessage(
	details: { parties?: ReadonlyArray<unknown> | null } | null | undefined
): string | null {
	const parties = details?.parties ?? []
	for (const party of parties) {
		if (!party || typeof party !== "object" || !("role" in party)) continue
		if ((party as { role?: unknown }).role === "enp") return ENP_SIGNING_PARTY_ROLE_MESSAGE
	}
	return null
}

/** Stored and displayed role. A missing role and legacy `enp` are witnesses. */
export function storedSigningPartyRole(role: unknown): SigningPartyRole {
	return role === "client" ? "client" : "witness"
}

function cleanSigningNamePart(value: string | null | undefined): string {
	return value?.trim().replace(/\s+/g, " ") ?? ""
}

/**
 * Strip leading/trailing non-letter junk KYC/OCR sometimes leaves on a name part
 * (e.g. `.Quitalig`). Keeps apostrophes and hyphens inside the remaining text.
 */
export function sanitizeSigningNamePart(value: string | null | undefined): string {
	return cleanSigningNamePart(value)
		.replace(/^[^A-Za-zÑñ]+/, "")
		.replace(/[^A-Za-zÑñ]+$/, "")
}

/** Scrub every whitespace-separated token in a display name. */
export function sanitizeSigningDisplayName(value: string | null | undefined): string {
	return cleanSigningNamePart(value)
		.split(" ")
		.filter(Boolean)
		.map(token => sanitizeSigningNamePart(token))
		.filter(Boolean)
		.join(" ")
}

type SigningPartyNameParts = {
	name?: string | null
	firstName?: string | null
	middleName?: string | null
	lastName?: string | null
	suffix?: string | null
}

/** Composed display name from legacy split parts, or null when first or last name is missing. */
export function composedSigningPartyName(party: SigningPartyNameParts): string | null {
	const firstName = cleanSigningNamePart(party.firstName)
	const lastName = cleanSigningNamePart(party.lastName)
	if (!firstName || !lastName) return null
	return composeCanonicalDisplayName({
		firstName,
		middleName: cleanSigningNamePart(party.middleName),
		lastName,
		suffix: cleanSigningNamePart(party.suffix) || null,
	})
}

/** Full name for display. Legacy rows with split parts compose; newer rows use `name`. */
export function signingPartyDisplayName(party: SigningPartyNameParts): string {
	return composedSigningPartyName(party) ?? cleanSigningNamePart(party.name)
}

/** A single full-name field: given name and surname, with an optional suffix. */
export function signingPartyFullNameError(name: string | null | undefined): string | null {
	const tokens = cleanSigningNamePart(name).split(" ").filter(Boolean)
	let end = tokens.length
	if (end > 1 && SIGNING_PARTY_SUFFIX.test(tokens[end - 1] ?? "")) end -= 1
	const core = tokens.slice(0, end)
	if (core.length < 2) return SIGNING_PARTY_LEGAL_NAME_MESSAGE
	const first = core[0] ?? ""
	const last = core[core.length - 1] ?? ""
	if (!SIGNING_PARTY_NAME_PART.test(first) || !SIGNING_PARTY_NAME_PART.test(last)) {
		return SIGNING_PARTY_LEGAL_NAME_MESSAGE
	}
	if (core.slice(1, -1).some(token => !SIGNING_PARTY_NAME_TOKEN.test(token))) {
		return SIGNING_PARTY_LEGAL_NAME_MESSAGE
	}
	return null
}

/**
 * Locked principal label for ENP upload-for-client.
 * Prefer scrubbed client_profiles first+last when they form a valid legal name;
 * otherwise fall back to the account display name so a stale `.Lastname` cannot
 * block a read-only principal row.
 */
export function resolveEnpClientDisplayName(input: {
	accountName?: string | null
	firstName?: string | null
	lastName?: string | null
	email: string
}): string {
	const first = sanitizeSigningNamePart(input.firstName)
	const last = sanitizeSigningNamePart(input.lastName)
	const profileName = [first, last].filter(Boolean).join(" ").trim()
	const accountName = sanitizeSigningDisplayName(input.accountName)
	if (profileName && !signingPartyFullNameError(profileName)) return profileName
	if (accountName && !signingPartyFullNameError(accountName)) return accountName
	return profileName || accountName || input.email
}

/**
 * Additional parties need a full legal name. Legacy rows are checked on first and last.
 * Newer rows are checked on the single full-name field. The principal uses the verified profile.
 */
export function signingPartyLegalNameError(party: SigningPartyNameParts): string | null {
	const firstName = cleanSigningNamePart(party.firstName)
	const lastName = cleanSigningNamePart(party.lastName)
	if (firstName || lastName) {
		if (
			!firstName ||
			!lastName ||
			!SIGNING_PARTY_NAME_PART.test(firstName) ||
			!SIGNING_PARTY_NAME_PART.test(lastName)
		) {
			return SIGNING_PARTY_LEGAL_NAME_MESSAGE
		}
		return null
	}
	return signingPartyFullNameError(party.name)
}

/** Form label for an added party's email. Legacy `enp` uses the witness label. */
export function signingPartyEmailLabel(role: string | null | undefined): string {
	return storedSigningPartyRole(role) === "client" ? "Client email" : "Witness email"
}

function signingPartyEmailPhrase(role: string | null | undefined): string {
	return storedSigningPartyRole(role) === "client" ? "client email" : "witness email"
}

/** Quote and register label. The booking client is always the principal. Legacy `enp` is Witness. */
export function signingPartyRoleLabel(role: string | null | undefined, index: number): string {
	if (index === 0) return "Principal"
	return storedSigningPartyRole(role) === "client" ? "Client" : "Witness"
}

/** Per-party status for a pre-signed document with multiple parties. */
export const PartySigningStatusSchema = z.enum(
	["pre_signed", "to_sign"],
	"Signing status must be pre_signed or to_sign."
)

export type PartySigningStatus = z.infer<typeof PartySigningStatusSchema>

/** The dropdown exists only for an already pre-signed document with multiple parties. */
export function partySigningStatusApplies(details: {
	mode: string
	partyStructure: string
}): boolean {
	return details.mode === "pre_signed" && details.partyStructure === "multiple"
}

/** Short label for one party's status. Null when the row has no status. */
export function partySigningStatusLabel(status: string | null | undefined): string | null {
	if (status === "pre_signed") return "Pre-signed"
	if (status === "to_sign") return "Unsigned"
	return null
}

/** How one document is notarized: IEN, REN, or hybrid with a mode per signer. */
export const DocumentNotarizationModeSchema = z.enum(["in_person", "remote", "hybrid"])
export type DocumentNotarizationMode = z.infer<typeof DocumentNotarizationModeSchema>

/** How one signer appears on a hybrid document. */
export const PartyAppearanceModeSchema = z.enum(["in_person", "remote"])
export type PartyAppearanceMode = z.infer<typeof PartyAppearanceModeSchema>

/** IEN, REN, or Hybrid. Null when the value is missing or unknown. */
export function documentNotarizationModeLabel(mode: string | null | undefined): string | null {
	if (mode === "in_person") return "IEN"
	if (mode === "remote") return "REN"
	if (mode === "hybrid") return "Hybrid"
	return null
}

export const HYBRID_PARTY_MODE_REQUIRED = "Choose IEN or REN for this signer."

export const DocumentSigningPartyDetailSchema = z.object({
	partyIndex: z.number().int().min(0),
	/** Full legal name. Legacy rows may still store this as a composed display name. */
	name: z.string().trim().min(1).max(255),
	/**
	 * Added parties only. Missing on older rows, which are witnesses.
	 * The booking client (party 0) does not set this.
	 */
	role: SigningPartyRoleSchema.optional(),
	/**
	 * Split name. The principal upload (FEAT-033) writes these again next to the
	 * composed `name`; older rows may have only `name`.
	 */
	firstName: z.string().trim().max(100).optional(),
	middleName: z.string().trim().max(100).nullable().optional(),
	lastName: z.string().trim().max(100).optional(),
	suffix: z.string().trim().max(100).nullable().optional(),
	/** Address for parties after the booking client. Omitted on older rows. */
	email: z.string().trim().max(255).nullable().optional(),
	/**
	 * Pre-signed + multiple parties only.
	 * `pre_signed` already signed; `to_sign` signs during the session.
	 * Null on older rows and on every other flow.
	 */
	signingStatus: PartySigningStatusSchema.nullable().optional(),
	/** Hybrid documents only: this signer's mode. Null on every other flow and older rows. */
	appearanceMode: PartyAppearanceModeSchema.nullable().optional(),
	/**
	 * This signer's capacity (FEAT-033): set for the uploader and for each Client.
	 * Witnesses and older rows leave it out; readers fall back to the document's
	 * `principalCapacity`.
	 */
	principalCapacity: AttestationPrincipalCapacityEnum.nullable().optional(),
	signedAt: z.string().trim().nullable(),
	signedLocation: z.string().trim().nullable(),
	/**
	 * QUA-762: an added signer whose email had no QLegal account when the uploader added
	 * them ("No account found, add as new signer"). They are invited at this email with
	 * the normal signing invitation, which is bound to the invited address. Missing on
	 * older rows and on signers picked from a registered account.
	 */
	pendingInvite: z.boolean().optional(),
	/**
	 * Party 0 only: the uploader is the requester and is not a signer of this document.
	 * They are not seated, invited or registered as a signer; at least one other party
	 * must sign. Missing or false means the uploader signs as before.
	 */
	requesterOnly: z.boolean().optional(),
})

export const REQUESTER_ONLY_PARTY_ZERO_MESSAGE = "Only the uploader can be tagged as not a signer."
export const REQUESTER_ONLY_NEEDS_SIGNER_MESSAGE =
	"Add at least one other signer when you are not a signer of this document."

const DocumentSigningDetailsObjectSchema = z.object({
	mode: SigningModeEnum,
	partyStructure: z.enum(["individual", "multiple"]),
	principalCapacity: AttestationPrincipalCapacityEnum.default("individual"),
	parties: z.array(DocumentSigningPartyDetailSchema).min(1),
	/**
	 * This document's own notarization mode. Missing on older rows and single-document
	 * uploads, which follow the request's session mode.
	 */
	notarizationMode: DocumentNotarizationModeSchema.nullable().optional(),
	/**
	 * How many signers the client listed at upload, kept once the ENP changes the signers on
	 * the quote so the client can see the difference. Missing until the ENP edits them.
	 *
	 * A client upload where the notary collects the signers saves only the uploader (party 0,
	 * requester-only when they do not sign) and sets this to the number of signers the client
	 * gave; the ENP adds each signer's name and email on the quote.
	 */
	clientPartyCount: z.number().int().min(0).optional(),
	/**
	 * Client upload where the notary collects the signers: set with `clientPartyCount` until
	 * the ENP's quote names every signer (the quote's signer list drops it).
	 */
	signersPendingNotary: z.boolean().optional(),
})

type SigningDetailsDraft = z.infer<typeof DocumentSigningDetailsObjectSchema>

const PARTY_SIGNING_STATUS_REQUIRED =
	"Choose whether this party already signed or will sign during the session."

function refineDocumentSigningDetails(
	value: SigningDetailsDraft,
	ctx: z.RefinementCtx,
	options: { requireSigningStatus: boolean; rejectFutureSignedAt?: boolean }
) {
	if (value.partyStructure === "individual" && value.parties.length !== 1) {
		ctx.addIssue({
			code: "custom",
			path: ["parties"],
			message: "Individual signing requires one party",
		})
	}
	value.parties.forEach((party, index) => {
		if (index > 0 && party.requesterOnly) {
			ctx.addIssue({
				code: "custom",
				path: ["parties", index, "requesterOnly"],
				message: REQUESTER_ONLY_PARTY_ZERO_MESSAGE,
			})
		}
	})
	if (
		value.parties[0]?.requesterOnly &&
		value.parties.length < 2 &&
		!signingDetailsAwaitNotarySigners(value)
	) {
		ctx.addIssue({
			code: "custom",
			path: ["parties"],
			message: REQUESTER_ONLY_NEEDS_SIGNER_MESSAGE,
		})
	}
	const applies = partySigningStatusApplies(value)
	value.parties.forEach((party, index) => {
		if (index > 0) {
			const legalName = signingPartyLegalNameError(party)
			if (legalName) {
				ctx.addIssue({
					code: "custom",
					path: ["parties", index, party.firstName || party.lastName ? "firstName" : "name"],
					message: legalName,
				})
			}
		} else if (!party.name) {
			ctx.addIssue({
				code: "custom",
				path: ["parties", index, "name"],
				message: "Party name is required",
			})
		}
		// A requester-only uploader does not sign, so no signing status or facts are needed.
		if (index === 0 && party.requesterOnly) return
		if (
			options.requireSigningStatus &&
			value.notarizationMode === "hybrid" &&
			party.appearanceMode !== "in_person" &&
			party.appearanceMode !== "remote"
		) {
			ctx.addIssue({
				code: "custom",
				path: ["parties", index, "appearanceMode"],
				message: HYBRID_PARTY_MODE_REQUIRED,
			})
		}
		const status = party.signingStatus ?? null
		if (
			applies &&
			options.requireSigningStatus &&
			status !== "pre_signed" &&
			status !== "to_sign"
		) {
			ctx.addIssue({
				code: "custom",
				path: ["parties", index, "signingStatus"],
				message: PARTY_SIGNING_STATUS_REQUIRED,
			})
		}
		// Date and place are required for a pre-signed upload, and for each party
		// marked pre-signed. To sign saves both as null. Older multi-party rows
		// have no status, so a read still expects the facts they already stored.
		const needsSignedFacts =
			value.mode === "pre_signed" &&
			status !== "to_sign" &&
			(!applies || status === "pre_signed" || (!options.requireSigningStatus && status === null))
		if (needsSignedFacts && !party.signedLocation) {
			ctx.addIssue({
				code: "custom",
				path: ["parties", index, "signedLocation"],
				message: "Place of signing is required.",
			})
		}
		if (needsSignedFacts && !party.signedAt) {
			ctx.addIssue({
				code: "custom",
				path: ["parties", index, "signedAt"],
				message: "Signing date is required",
			})
		} else if (
			needsSignedFacts &&
			party.signedAt &&
			options.rejectFutureSignedAt &&
			isFutureManilaCalendarYmd(party.signedAt)
		) {
			ctx.addIssue({
				code: "custom",
				path: ["parties", index, "signedAt"],
				message: FUTURE_MANILA_CALENDAR_DATE_ERROR,
			})
		}
	})
}

/** Stored shape. Older rows may omit signing status; a missing status stays null. */
export const DocumentSigningDetailsSchema = DocumentSigningDetailsObjectSchema.superRefine(
	(value, ctx) => refineDocumentSigningDetails(value, ctx, { requireSigningStatus: false })
)

/** Upload input. Pre-signed with multiple parties must choose a status for every party. */
export const DocumentSigningDetailsInputSchema = DocumentSigningDetailsObjectSchema.superRefine(
	(value, ctx) =>
		refineDocumentSigningDetails(value, ctx, {
			requireSigningStatus: true,
			rejectFutureSignedAt: true,
		})
)

export type DocumentSigningPartyDetail = z.infer<typeof DocumentSigningPartyDetailSchema>
export type DocumentSigningDetails = z.infer<typeof DocumentSigningDetailsSchema>

/** Trimmed lowercase email, or null when the field is empty or not a valid address. */
export function normalizeWitnessEmail(value: string | null | undefined): string | null {
	const email = value?.trim().toLowerCase() ?? ""
	if (!email) return null
	const parsed = witnessEmailSchema.safeParse(email)
	return parsed.success ? parsed.data : null
}

/**
 * Guest invite role for an added party.
 * A missing role, and a legacy `enp` role, is a witness.
 */
export function guestInviteRoleForSigningParty(
	role: string | null | undefined
): "principal" | "witness" | null {
	if (storedSigningPartyRole(role) === "client") return "principal"
	return "witness"
}

type SigningPartyEmailRow = { email?: string | null; role?: string | null }

/**
 * Each added party needs a unique email that is not the booking client's.
 * The principal row is skipped. The message names the selected role.
 */
export function witnessPartyEmailErrors(
	details: { parties: ReadonlyArray<SigningPartyEmailRow> },
	clientEmail?: string | null
): string[] {
	const reserved = clientEmail?.trim().toLowerCase() ?? ""
	const seen = new Set<string>()
	const errors: string[] = []
	details.parties.forEach((party, index) => {
		if (index === 0) return
		const phrase = signingPartyEmailPhrase(party.role)
		const raw = party.email?.trim().toLowerCase() ?? ""
		if (!raw) {
			errors.push(`Party ${index + 1}: enter the ${phrase}.`)
			return
		}
		const email = normalizeWitnessEmail(raw)
		if (!email) {
			errors.push(`Party ${index + 1}: enter a valid ${phrase}.`)
			return
		}
		if (reserved && email === reserved) {
			errors.push(`Party ${index + 1}: use an email that is not yours.`)
			return
		}
		if (seen.has(email)) {
			errors.push(`Party ${index + 1}: that email is already used for another party.`)
			return
		}
		seen.add(email)
	})
	return errors
}

/**
 * Whether an added upload party still needs to attend the hybrid session.
 * Pre-signed parties do not attend. `to_sign` parties do.
 * Legacy pre-signed documents without a per-party status keep the quoted rule:
 * added principals already signed; witnesses still attend.
 */
export function partyAttendsHybridSession(
	detailsMode: string | null | undefined,
	party: { role?: string | null; signingStatus?: string | null }
): boolean {
	if (party.signingStatus === "pre_signed") return false
	if (party.signingStatus === "to_sign") return true
	if (detailsMode === "pre_signed") {
		return guestInviteRoleForSigningParty(party.role) === "witness"
	}
	return true
}

export type AdditionalPartyInvite = {
	email: string
	intendedRole: "principal" | "witness"
}

type SigningPartyGuestRow = SigningPartyEmailRow & {
	name?: string | null
	firstName?: string | null
	middleName?: string | null
	lastName?: string | null
	suffix?: string | null
	principalCapacity?: "individual" | "representative" | null
	appearanceMode?: "in_person" | "remote" | null
	signingStatus?: "pre_signed" | "to_sign" | null
}

export type HybridSigningPartyGuest = {
	email: string | null
	intendedRole: "principal" | "witness"
	name: string | null
	principalCapacity: "individual" | "representative" | null
	appearanceMode: "in_person" | "remote" | null
	signingStatus: "pre_signed" | "to_sign" | null
	attendsSession: boolean
}

function hybridPartyDedupeKey(
	email: string | null,
	intendedRole: "principal" | "witness",
	name: string | null,
	fileIndex: number,
	partyIndex: number
): string {
	if (email) return `email:${email}`
	const named = name?.trim().toLowerCase() ?? ""
	if (named) return `noemail:${intendedRole}:${named}`
	return `anon:${fileIndex}:${partyIndex}`
}

/**
 * Additional upload parties for hybrid signer setup: email, role, legal name, capacity, IEN/REN,
 * and whether they still attend. Unique across files, omitting the booking client.
 * Legacy ENP parties are witnesses. Parties without an email are still included.
 */
export function hybridSigningPartyGuestsFromSigningDetails(
	files: ReadonlyArray<{
		clientSigningDetails?: {
			mode?: string | null
			parties?: ReadonlyArray<SigningPartyGuestRow>
		} | null
	}>,
	clientEmail?: string | null
): HybridSigningPartyGuest[] {
	const reserved = clientEmail?.trim().toLowerCase() ?? ""
	const seen = new Set<string>()
	const guests: HybridSigningPartyGuest[] = []
	files.forEach((file, fileIndex) => {
		const details = file.clientSigningDetails
		const detailsMode = details?.mode ?? null
		const parties = details?.parties ?? []
		parties.forEach((party, index) => {
			if (index === 0) return
			const intendedRole = guestInviteRoleForSigningParty(party.role)
			if (!intendedRole) return
			const email = normalizeWitnessEmail(party.email)
			if (email && (email === reserved || seen.has(`email:${email}`))) return
			const name = signingPartyDisplayName(party) || null
			const key = hybridPartyDedupeKey(email, intendedRole, name, fileIndex, index)
			if (seen.has(key)) return
			seen.add(key)
			const principalCapacity =
				party.principalCapacity === "individual" || party.principalCapacity === "representative"
					? party.principalCapacity
					: null
			const appearanceMode =
				party.appearanceMode === "in_person" || party.appearanceMode === "remote"
					? party.appearanceMode
					: null
			const signingStatus =
				party.signingStatus === "pre_signed" || party.signingStatus === "to_sign"
					? party.signingStatus
					: null
			guests.push({
				email,
				intendedRole,
				name,
				principalCapacity,
				appearanceMode,
				signingStatus,
				attendsSession: partyAttendsHybridSession(detailsMode, party),
			})
		})
	})
	return guests
}

/** Unique client and witness invites across a review's files. Legacy ENP parties are witnesses. */
export function additionalPartyInvitesFromSigningDetails(
	files: ReadonlyArray<{
		clientSigningDetails?: { parties?: ReadonlyArray<SigningPartyEmailRow> } | null
	}>,
	clientEmail?: string | null
): AdditionalPartyInvite[] {
	return hybridSigningPartyGuestsFromSigningDetails(files, clientEmail).flatMap(guest =>
		guest.email ? [{ email: guest.email, intendedRole: guest.intendedRole }] : []
	)
}

/** Unique witness emails across a review's files, omitting the booking client. */
export function witnessEmailsFromSigningDetails(
	files: ReadonlyArray<{
		clientSigningDetails?: { parties?: ReadonlyArray<SigningPartyEmailRow> } | null
	}>,
	clientEmail?: string | null
): string[] {
	return additionalPartyInvitesFromSigningDetails(files, clientEmail)
		.filter(invite => invite.intendedRole === "witness")
		.map(invite => invite.email)
}

export type CreatedFileSigning = {
	signingMode: "live" | "pre_signed"
	clientSigningMode: "live" | "pre_signed"
	expectedSessionSignerCount: number
	clientSigningDetails: DocumentSigningDetails | null
}

/**
 * A valid status is kept in every flow; an unknown one is stored as null.
 * A party who signs during the session stores a null date and place even if
 * the client sent them.
 */
export function withPersistedPartySigningStatus(
	details: DocumentSigningDetails
): DocumentSigningDetails {
	let changed = false
	const parties = details.parties.map(party => {
		const status =
			party.signingStatus === "pre_signed" || party.signingStatus === "to_sign"
				? party.signingStatus
				: null
		// FEAT-033 saves a status for every signer, so a valid one is kept in every flow.
		// It is still required only where partySigningStatusApplies says so.
		const signingStatus = status
		const signedAt = status === "to_sign" ? null : party.signedAt
		const signedLocation = status === "to_sign" ? null : party.signedLocation
		const currentStatus = party.signingStatus ?? null
		if (
			signingStatus === currentStatus &&
			signedAt === party.signedAt &&
			signedLocation === party.signedLocation
		) {
			return party
		}
		changed = true
		return { ...party, signingStatus, signedAt, signedLocation }
	})
	return changed ? { ...details, parties } : details
}

export type QuotePartySigningStatusUpdate = {
	/**
	 * Null keeps a length-aligned slot for a requester-only uploader without
	 * inventing Pre-signed / Unsigned on that non-signer.
	 */
	signingStatus: PartySigningStatus | null
	signedAt?: string | null
	signedLocation?: string | null
}

/**
 * When the ENP flips a file to/from pre-signed without per-party overrides, keep
 * `clientSigningDetails.mode` in sync with the file.
 *
 * Flipping to `pre_signed` does **not** invent Pre-signed date/place. Parties may
 * stay `to_sign` until the ENP sends partySigningStatuses. Plot/assign must treat
 * “all Unsigned under pre_signed mode” as Viewers via
 * {@link isStaleAllUnsignedUnderPreSignedMode} so they are not DocOnChain Signers.
 *
 * Flipping back to `live` clears Pre-signed facts and marks parties Unsigned.
 */
export function reconcileSigningDetailsForMode(
	details: DocumentSigningDetails,
	nextMode: "live" | "pre_signed"
): DocumentSigningDetails {
	const mode = nextMode === "pre_signed" ? "pre_signed" : "live"
	if (mode === "pre_signed") {
		return withPersistedPartySigningStatus({ ...details, mode })
	}
	const parties = details.parties.map(party => {
		if (party.signingStatus === "pre_signed") {
			return {
				...party,
				signingStatus: "to_sign" as const,
				signedAt: null,
				signedLocation: null,
			}
		}
		return party
	})
	return withPersistedPartySigningStatus({ ...details, mode, parties })
}

/**
 * True when details look like a stale unsigned→pre_signed flip: mode is already
 * pre_signed but every party is still Unsigned. Mixed statuses are not stale.
 */
export function isStaleAllUnsignedUnderPreSignedMode(details: unknown): boolean {
	if (!details || typeof details !== "object" || Array.isArray(details)) return false
	const record = details as { mode?: unknown; parties?: unknown }
	if (
		record.mode !== "pre_signed" ||
		!Array.isArray(record.parties) ||
		record.parties.length === 0
	) {
		return false
	}
	return record.parties.every(party => {
		if (!party || typeof party !== "object" || Array.isArray(party)) return false
		const status = (party as { signingStatus?: unknown }).signingStatus
		return status === "to_sign" || status === null || status === undefined
	})
}

/**
 * Apply ENP quote overrides onto stored client signing parties (by index).
 * To-sign clears date/place. Pre-signed keeps the override facts when provided,
 * otherwise the party's existing date/place.
 */
export function applyQuotePartySigningStatuses(
	details: DocumentSigningDetails,
	updates: ReadonlyArray<QuotePartySigningStatusUpdate>
): DocumentSigningDetails {
	if (updates.length === 0) return details
	const parties = details.parties.map((party, index) => {
		const update = updates[index]
		if (!update) return party
		// Requester-only uploader does not sign; never invent or rewrite status.
		if (party.requesterOnly) return party
		if (update.signingStatus === null) return party
		if (update.signingStatus === "to_sign") {
			return {
				...party,
				signingStatus: "to_sign" as const,
				signedAt: null,
				signedLocation: null,
			}
		}
		const signedAt = (update.signedAt ?? party.signedAt)?.trim() || null
		const signedLocation = (update.signedLocation ?? party.signedLocation)?.trim() || null
		return {
			...party,
			signingStatus: "pre_signed" as const,
			signedAt,
			signedLocation,
		}
	})
	return withPersistedPartySigningStatus({ ...details, parties })
}

/**
 * Client upload where the notary collects the signers: only the uploader is stored, with the
 * number of signers the client gave. The ENP must add each signer's name and email on the
 * quote before it can be sent.
 */
export function signingDetailsAwaitNotarySigners(
	details:
		| {
				clientPartyCount?: number | null
				signersPendingNotary?: boolean | null
				parties?: ReadonlyArray<{ requesterOnly?: boolean | null }> | null
		  }
		| null
		| undefined
): boolean {
	if (
		details?.signersPendingNotary !== true ||
		typeof details.clientPartyCount !== "number" ||
		details.clientPartyCount < 1
	) {
		return false
	}
	// The uploader is already the only signer the client counted (or every counted signer is
	// listed): there is nobody left for the notary to collect, so the quote can go out as is.
	if (details.parties && signingPartyCount(details.parties) >= details.clientPartyCount) {
		return false
	}
	return true
}

/** Signers on a document: every party except a requester-only uploader. */
export function signingPartyCount(
	parties: ReadonlyArray<{ requesterOnly?: boolean | null }> | null | undefined
): number {
	return (parties ?? []).filter((party, index) => !(index === 0 && party.requesterOnly)).length
}

/**
 * The client's signer count against the quoted one, when the ENP changed the signers.
 * Null when the ENP kept the client's list (or the count is the same).
 */
export function quoteSignerCountChange(
	details:
		| {
				clientPartyCount?: number | null
				signersPendingNotary?: boolean | null
				parties?: ReadonlyArray<{ requesterOnly?: boolean | null }> | null
		  }
		| null
		| undefined
): { clientCount: number; quotedCount: number } | null {
	if (!details || typeof details.clientPartyCount !== "number") return null
	// The notary has not named the signers yet, so there is no quoted list to compare.
	if (signingDetailsAwaitNotarySigners(details)) return null
	const quotedCount = signingPartyCount(details.parties)
	if (quotedCount === details.clientPartyCount) return null
	return { clientCount: details.clientPartyCount, quotedCount }
}

export const QUOTE_SIGNING_PARTIES_HYBRID_MESSAGE =
	"Signers on a hybrid document are set in the hybrid signing setup."
export const QUOTE_SIGNING_PARTIES_UPLOADER_FIRST_MESSAGE =
	"The uploader must stay the first party on the document."
export const QUOTE_SIGNING_PARTIES_NEED_SIGNER_MESSAGE =
	"Add at least one signer for this document."

function cleanQuotePartyName(value: string): string {
	return value.trim().replace(/\s+/g, " ")
}

/**
 * Send quote: replace a document's signers with the list the ENP confirmed.
 *
 * Party 0 is always the uploader. When the client listed signers, the first row must be
 * that uploader (`sourcePartyIndex` 0); its name, email and the "I'm not a signer" choice
 * stay as the client set them. Every other row keeps the stored details of the client
 * party it came from (signing facts, capacity, name parts when the name is unchanged).
 * Signers the ENP added sign during the session. The result is validated with the same
 * rules as an upload (legal names, unique added-party emails, at least one signer).
 */
export function applyQuoteSigningParties(
	existing: DocumentSigningDetails | null,
	inputs: ReadonlyArray<QuoteSigningPartyInput>,
	options: {
		signingMode: "live" | "pre_signed"
		/** Booking client's email; an added party may not reuse it. */
		clientEmail?: string | null
		/** Hybrid sessions keep their own signer setup. */
		sessionMode?: string | null
	}
): { ok: true; details: DocumentSigningDetails } | { ok: false; message: string } {
	if (inputs.length === 0) return { ok: false, message: QUOTE_SIGNING_PARTIES_NEED_SIGNER_MESSAGE }
	if (inputs.length > QUOTE_SIGNING_PARTIES_MAX) {
		return { ok: false, message: `List at most ${QUOTE_SIGNING_PARTIES_MAX} signers.` }
	}
	if (options.sessionMode === "hybrid" || existing?.notarizationMode === "hybrid") {
		return { ok: false, message: QUOTE_SIGNING_PARTIES_HYBRID_MESSAGE }
	}
	if (existing && inputs[0]?.sourcePartyIndex !== 0) {
		return { ok: false, message: QUOTE_SIGNING_PARTIES_UPLOADER_FIRST_MESSAGE }
	}
	const usedSources = new Set<number>()
	for (const [index, input] of inputs.entries()) {
		const source = input.sourcePartyIndex
		if (source === null || source === undefined) continue
		if (!existing || source >= existing.parties.length) {
			return { ok: false, message: `Signer ${index + 1}: unknown client party.` }
		}
		if ((source === 0) !== (index === 0) || usedSources.has(source)) {
			return { ok: false, message: QUOTE_SIGNING_PARTIES_UPLOADER_FIRST_MESSAGE }
		}
		usedSources.add(source)
	}

	const parties: DocumentSigningPartyDetail[] = inputs.map((input, index) => {
		const source =
			input.sourcePartyIndex === null || input.sourcePartyIndex === undefined
				? undefined
				: existing?.parties[input.sourcePartyIndex]
		if (index === 0 && source) {
			// The uploader's name comes from their verified profile and "I'm not a signer" is
			// theirs to choose; the ENP cannot change either.
			return { ...source, partyIndex: 0 }
		}
		const name = cleanQuotePartyName(input.name)
		const email = index === 0 ? null : input.email?.trim().toLowerCase() || null
		const base: DocumentSigningPartyDetail = source ?? {
			partyIndex: index,
			name,
			signedAt: null,
			signedLocation: null,
			signingStatus: "to_sign",
		}
		const { firstName, middleName, lastName, suffix, pendingInvite, ...rest } = base
		const keepNameParts = Boolean(source) && signingPartyDisplayName(base) === name
		const keepPendingInvite =
			Boolean(pendingInvite) && (source?.email?.trim().toLowerCase() || null) === email
		const party: DocumentSigningPartyDetail = {
			...rest,
			partyIndex: index,
			name,
			email,
			...(keepNameParts ? { firstName, middleName, lastName, suffix } : {}),
			...(keepPendingInvite ? { pendingInvite: true } : {}),
		}
		if (index > 0) {
			party.role = input.role ?? storedSigningPartyRole(source?.role)
			delete party.requesterOnly
		} else {
			delete party.role
			// Never strip "I'm not a signer" from the uploader seat.
		}
		return party
	})

	const offset = parties[0]?.requesterOnly ? 1 : 0
	const draft: DocumentSigningDetails = withPersistedPartySigningStatus({
		mode: options.signingMode === "pre_signed" ? "pre_signed" : "live",
		partyStructure: parties.length > 1 ? "multiple" : "individual",
		principalCapacity: existing?.principalCapacity ?? "individual",
		parties,
		notarizationMode: existing?.notarizationMode ?? null,
		...(existing
			? { clientPartyCount: existing.clientPartyCount ?? signingPartyCount(existing.parties) }
			: {}),
	})

	if (signingPartyCount(draft.parties) < 1) {
		return { ok: false, message: QUOTE_SIGNING_PARTIES_NEED_SIGNER_MESSAGE }
	}
	const parsed = DocumentSigningDetailsSchema.safeParse(draft)
	if (!parsed.success) {
		const issue = parsed.error.issues[0]
		const partyIndex = issue?.path?.[0] === "parties" ? Number(issue.path[1]) : Number.NaN
		const label = Number.isFinite(partyIndex) ? `Signer ${partyIndex + 1 - offset}: ` : ""
		return { ok: false, message: `${label}${issue?.message ?? "Invalid signers."}`.trim() }
	}
	const emailError = witnessPartyEmailErrors(parsed.data, options.clientEmail)[0]
	if (emailError) {
		// A requester-only uploader is not a signer, so the first listed signer is Signer 1.
		return {
			ok: false,
			message: emailError.replace(/^Party (\d+)/, (_, n: string) => `Signer ${Number(n) - offset}`),
		}
	}
	return { ok: true, details: parsed.data }
}

/**
 * QUA-266: one signer's confirmed status for a replaced document. Pre-signed needs the
 * date and place on the new file; Unsigned stores neither.
 */
export const ReplacementSignerStatusSchema = z.object({
	partyIndex: z.number().int().min(0),
	signingStatus: PartySigningStatusSchema,
	signedAt: z.string().trim().max(32).nullable().optional(),
	signedLocation: z.string().trim().max(255).nullable().optional(),
})
export type ReplacementSignerStatus = z.infer<typeof ReplacementSignerStatusSchema>

/** QUA-266: after payment a new version cannot change the quoted signing mode. */
export const REPLACEMENT_CHANGES_SESSION_SIGNERS_CODE = "REPLACEMENT_CHANGES_SESSION_SIGNERS"
export const REPLACEMENT_CHANGES_SESSION_SIGNERS =
	"This change affects who signs during the session. Ask your notary to send an updated quote."
export const REPLACEMENT_CHANGES_SESSION_SIGNERS_ENP =
	"This change affects who signs during the session. Update the quote first, then replace the document."

export function replacementChangesSessionSignersMessage(viewer: "client" | "assigned-enp"): string {
	return viewer === "assigned-enp"
		? REPLACEMENT_CHANGES_SESSION_SIGNERS_ENP
		: REPLACEMENT_CHANGES_SESSION_SIGNERS
}

export const REPLACEMENT_SIGNER_STATUS_REQUIRED =
	"Confirm whether each signer has already signed the new document."

/**
 * Whether a stored party must be asked for a signing status on replace. False only for a
 * requester-only party 0 ("I'm not a signer"): that staff member never signs, so they are
 * neither listed in the dialog nor required in the confirmed statuses.
 */
export function replacementPartyNeedsStatus(party: unknown, index: number): boolean {
	return !(index === 0 && isRequesterOnlyParty(party))
}

/**
 * QUA-266: the statuses confirmed for a replaced document. Nothing carries over from the old
 * version: every stored signer needs its own answer, and a pre-signed answer brings its own
 * date and place. Returns the new details (null when the document has no stored signers).
 */
export function applyReplacementSignerStatuses(
	details: DocumentSigningDetails | null | undefined,
	statuses: ReadonlyArray<ReplacementSignerStatus>,
	options: { requireUnsigned?: boolean } = {}
): { ok: true; details: DocumentSigningDetails | null } | { ok: false; message: string } {
	const parties = details?.parties ?? []
	if (!details || parties.length === 0) {
		return statuses.length === 0
			? { ok: true, details: null }
			: { ok: false, message: "This document has no signers to confirm." }
	}
	const byIndex = new Map<number, ReplacementSignerStatus>()
	for (const status of statuses) {
		if (byIndex.has(status.partyIndex)) {
			return { ok: false, message: "Each signer can only be confirmed once." }
		}
		byIndex.set(status.partyIndex, status)
	}
	// A requester-only party 0 is not asked and keeps its entry unchanged.
	const askedParties = parties.filter((party, index) => replacementPartyNeedsStatus(party, index))
	if (
		statuses.length !== askedParties.length ||
		askedParties.some(p => !byIndex.has(p.partyIndex))
	) {
		return { ok: false, message: REPLACEMENT_SIGNER_STATUS_REQUIRED }
	}
	const nextParties = []
	for (const [index, party] of parties.entries()) {
		if (!replacementPartyNeedsStatus(party, index)) {
			nextParties.push(party)
			continue
		}
		const status = byIndex.get(party.partyIndex)!
		if (status.signingStatus === "to_sign") {
			nextParties.push({
				...party,
				signingStatus: "to_sign" as const,
				signedAt: null,
				signedLocation: null,
			})
			continue
		}
		if (options.requireUnsigned) {
			return {
				ok: false,
				message:
					"This document type is signed during the session, so every signer must be Unsigned.",
			}
		}
		const signedAt = status.signedAt?.trim() || null
		const signedLocation = status.signedLocation?.trim() || null
		if (!signedAt || !/^\d{4}-\d{2}-\d{2}/.test(signedAt) || Number.isNaN(Date.parse(signedAt))) {
			return { ok: false, message: `Enter the date ${party.name} signed the new document.` }
		}
		if (isFutureManilaCalendarYmd(signedAt)) {
			return {
				ok: false,
				message: `The date ${party.name} signed the new document can't be in the future.`,
			}
		}
		if (!signedLocation) {
			return { ok: false, message: `Enter the place ${party.name} signed the new document.` }
		}
		nextParties.push({ ...party, signingStatus: "pre_signed" as const, signedAt, signedLocation })
	}
	// The mode follows the confirmed signers only; a requester-only party's own entry never sets it.
	const mode = nextParties.some(
		(p, index) => replacementPartyNeedsStatus(p, index) && p.signingStatus === "pre_signed"
	)
		? "pre_signed"
		: "live"
	return {
		ok: true,
		details: withPersistedPartySigningStatus({ ...details, mode, parties: nextParties }),
	}
}

/** Per-signer modes are kept only on a hybrid document. */
export function withPersistedAppearanceModes(
	details: DocumentSigningDetails
): DocumentSigningDetails {
	const hybrid = details.notarizationMode === "hybrid"
	let changed = false
	const parties = details.parties.map(party => {
		const current = party.appearanceMode ?? null
		const next = hybrid && (current === "in_person" || current === "remote") ? current : null
		if (next === current) return party
		changed = true
		return { ...party, appearanceMode: next }
	})
	return changed ? { ...details, parties } : details
}

function withComposedAdditionalPartyNames(details: DocumentSigningDetails): DocumentSigningDetails {
	let changed = false
	const parties = details.parties.map((party, index) => {
		if (index === 0) return party
		const composed = composedSigningPartyName(party)
		const name = composed ?? party.name
		const role = party.role ?? "witness"
		if (name === party.name && party.role === role) return party
		changed = true
		return { ...party, name, role }
	})
	return changed ? { ...details, parties } : details
}

/**
 * Per-file signing choices win. A request-level answer is copied onto every file
 * only when no document carries its own details.
 * The request summary is pre-signed when any file is, and the signer count is the max.
 */
/**
 * The ENP's quote records the client's signer count. An upload keeps it only when the client
 * gave the number of signers without their names (the notary adds them on the quote).
 */
function withoutClientPartyCount(details: DocumentSigningDetails): DocumentSigningDetails {
	if (signingDetailsAwaitNotarySigners(details)) return details
	if (details.clientPartyCount === undefined && details.signersPendingNotary === undefined)
		return details
	const { clientPartyCount: _ignored, signersPendingNotary: _pending, ...rest } = details
	void _ignored
	void _pending
	return rest
}

export function resolveCreateFileSigning(input: {
	signingMode?: "live" | "pre_signed"
	documentSigningDetails?: DocumentSigningDetails
	expectedSessionSignerCount?: number
	documents: readonly { signingDetails?: DocumentSigningDetails }[]
}): {
	requestSigningMode: "live" | "pre_signed"
	requestExpectedSessionSignerCount: number
	files: CreatedFileSigning[]
} {
	const fallbackDetails = input.documentSigningDetails
		? withPersistedAppearanceModes(
				withPersistedPartySigningStatus(
					withComposedAdditionalPartyNames(withoutClientPartyCount(input.documentSigningDetails))
				)
			)
		: input.documentSigningDetails
	const fallbackMode = input.signingMode === "pre_signed" ? "pre_signed" : "live"
	const fallbackCount =
		input.expectedSessionSignerCount ??
		(fallbackDetails ? quotedSessionSignerCountForDocumentSigning(fallbackDetails) : 2)
	const hasPerDocument = input.documents.some(doc => doc.signingDetails)
	if (!hasPerDocument) {
		const files: CreatedFileSigning[] = input.documents.map(() => ({
			signingMode: fallbackMode,
			clientSigningMode: fallbackMode,
			expectedSessionSignerCount: fallbackCount,
			clientSigningDetails: fallbackDetails ?? null,
		}))
		return {
			requestSigningMode: fallbackMode,
			requestExpectedSessionSignerCount: fallbackCount,
			files,
		}
	}

	const files: CreatedFileSigning[] = input.documents.map(doc => {
		const rawDetails = doc.signingDetails
			? withoutClientPartyCount(doc.signingDetails)
			: fallbackDetails
		const details = rawDetails
			? withPersistedAppearanceModes(
					withPersistedPartySigningStatus(withComposedAdditionalPartyNames(rawDetails))
				)
			: rawDetails
		if (!details) {
			return {
				signingMode: fallbackMode,
				clientSigningMode: fallbackMode,
				expectedSessionSignerCount: fallbackCount,
				clientSigningDetails: null,
			}
		}
		const signingMode = details.mode === "pre_signed" ? "pre_signed" : "live"
		return {
			signingMode,
			clientSigningMode: signingMode,
			expectedSessionSignerCount: quotedSessionSignerCountForDocumentSigning(details),
			clientSigningDetails: details,
		}
	})
	return {
		requestSigningMode: files.some(file => file.signingMode === "pre_signed")
			? "pre_signed"
			: "live",
		requestExpectedSessionSignerCount: Math.max(
			...files.map(file => file.expectedSessionSignerCount)
		),
		files,
	}
}

export const DocumentReviewRequestFileSchema = z.object({
	/** Stable id of the document across versions (falls back to the first file id). */
	documentKey: z.string().nullable().optional().default(null),
	/** Newest version number; `fileObjectId` is always this version. */
	version: z.number().int().positive().optional().default(1),
	/** True once the latest version is with the signing provider, so it can no longer be replaced. */
	signingLocked: z.boolean().optional().default(false),
	/** Every uploaded version, newest first. Empty until the document is re-uploaded. */
	versions: z.array(DocumentReviewFileVersionSchema).optional().default([]),
	notarizedResult: DmsNotarizedResultSchema.optional(),
	dmsReference: DmsDocumentReferenceSchema.nullable().optional(),
	dmsMetadata: DmsDocumentMetadataSchema.nullable().optional(),
	/**
	 * Certified True Copy (RON-127): the signed Copy Request letter, without the signature
	 * image (open the PDF for that). Null for every other act.
	 */
	ctcRequestLetter: CtcRequestLetterSchema.omit({ signature: true })
		.extend({ signatureType: CtcRequestLetterInputSchema.shape.signature.shape.signatureType })
		.nullable()
		.optional()
		.default(null),
	fileObjectId: z.string(),
	displayName: z.string().nullable(),
	/** Principal-selected instrument name; files sharing this value form one Document Type group. */
	documentType: z.string().nullable(),
	/** Standard PH notarial category. Null on uploads created before the category list. */
	phDocumentType: PhNotarialDocumentTypeEnum.nullable().optional(),
	/** Free-text name when `phDocumentType` is `other`. */
	documentTypeOther: z.string().nullable().optional(),
	mimeType: z.string(),
	sizeBytes: z.number().int().nonnegative(),
	sortOrder: z.number().int().nonnegative(),
	notarizationType: AppointmentNotarizationTypeEnum.nullable(),
	feePhp: z.number().int().nonnegative().nullable(),
	/** ENP note copied onto the notarial book row. */
	feeRemarks: z.string().nullable().optional().default(null),
	/** How many BIR eDST stamps the ENP attached for this instrument. */
	edstCount: EdstCountSchema.default(0),
	/** Per-stamp amounts and ATC codes. Empty for legacy rows. */
	edstStamps: z
		.array(
			z.object({
				amountPhp: z.number().int().positive(),
				atcCode: z.string(),
			})
		)
		.optional()
		.default([]),
	/** Sum of stamp amounts (whole pesos). Null until typed. */
	edstAmountPhp: z.number().nonnegative().nullable().optional(),
	/** First stamp ATC (compat). Null until typed. */
	edstAtcCode: z.string().nullable().optional(),
	/** ENP sets when sending a quote: live = unsigned, pre_signed = signed. */
	signingMode: SigningModeEnum.default("live"),
	/** ENP sets per document when sending a quote. */
	expectedSessionSignerCount: ExpectedSessionSignerCountSchema.default(
		EXPECTED_SESSION_SIGNER_COUNT_DEFAULT
	),
	/** ENP sets the role for each expected session signer. */
	sessionSignerRoles: SessionSignerRolesSchema.default(["enp", "principal"]),
	/** Per-signer role + schedule set when sending the quote. */
	sessionSignerSlots: SessionSignerSlotsSchema.optional().default([]),
	enpDocumentTypeId: z.string().nullable(),
	/** Original client proposal, retained when the reviewer changes the quote value. */
	clientDocumentType: z.string().nullable().optional().default(null),
	/** Why the client needs this file notarized. */
	purposeOfNotarization: z.string().nullable().optional().default(null),
	/** Original client signing status, retained when the reviewer changes the quote value. */
	clientSigningMode: SigningModeEnum.nullable().optional().default(null),
	/** Client's per-document status, parties, and pre-signed facts. */
	clientSigningDetails: DocumentSigningDetailsSchema.nullable().optional().default(null),
	documentTypeConfirmedAt: z.string().nullable().optional().default(null),
	signingStatusConfirmedAt: z.string().nullable().optional().default(null),
	quicksignProjectId: z.string().nullable(),
	/** Set when the ENP soft-removed this document from the quote. The file is kept. */
	removedAt: z.string().nullable().optional(),
	/** Reason shown to the client: "Removed — {reason}". */
	removedReason: z.string().nullable().optional(),
	createdAt: z.string(),
})

export const DocumentReviewQuicksignQueueSchema = z.object({
	reviewRequestId: z.string(),
	totalDocuments: z.number().int().nonnegative(),
	/** 1-based index of the document currently in QuickSign */
	currentIndex: z.number().int().positive(),
	completedCount: z.number().int().nonnegative(),
	hasMore: z.boolean(),
})

export const ParticipantsTimelineDocumentSchema = z.object({
	fileObjectId: z.string(),
	displayName: z.string().nullable(),
	/** ISO datetime for a live session signature. Null when that file was only pre-signed or unsigned. */
	signedAt: z.string().nullable(),
	/** Calendar date (YYYY-MM-DD) when this party pre-signed this file. */
	preSignedOn: z.string().nullable().optional(),
})
export type ParticipantsTimelineDocument = z.infer<typeof ParticipantsTimelineDocumentSchema>

export const ParticipantsTimelineEntrySchema = z.object({
	userId: z.string().nullable(),
	email: z.string().nullable(),
	partyIndex: z.number().int().nullable(),
	name: z.string(),
	role: z.enum(["principal", "witness", "notary"]),
	mode: z.enum(["in_person", "remote"]).nullable(),
	joinedAt: z.string().nullable(),
	geolocationAt: z.string().nullable(),
	/** Earliest live session signature ISO across documents. Null when none was recorded. */
	signedAt: z.string().nullable(),
	/** Calendar date (YYYY-MM-DD) when this party pre-signed at least one document. */
	preSignedOn: z.string().nullable().optional(),
	documents: z.array(ParticipantsTimelineDocumentSchema).optional().default([]),
})
export type ParticipantsTimelineEntry = z.infer<typeof ParticipantsTimelineEntrySchema>

export const DocumentReviewRequestSchema = z.object({
	id: z.string(),
	clientId: z.string(),
	clientName: z.string(),
	/** Registered client email — used when QuickSign has no principal signatory (pre-signed IEN). */
	clientEmail: z.string().email().optional(),
	/** Client mobile copied from their profile when they uploaded the document. */
	clientPhone: z.string().nullable().optional(),
	enpId: z.string().nullable(),
	enpName: z.string().nullable(),
	/** ENP-authored payment and cancellation policy. Null when they have not written one. */
	paymentCancellationPolicy: z.string().nullable().optional(),
	title: z.string(),
	note: z.string().nullable(),
	/**
	 * Optional company name the client noted at upload (direct / firm bookings).
	 * Display-only hint for the ENP; does not select billing arrangement.
	 */
	companyRetainerName: z.string().nullable().optional().default(null),
	notarizationType: AppointmentNotarizationTypeEnum.nullable(),
	sessionMode: AppointmentSessionModeEnum,
	signingMode: SigningModeEnum,
	appointmentPurpose: AppointmentPurposeEnum.default("notarization"),
	/**
	 * Hybrid only: how the booking principal plans to appear (in person vs on video).
	 * Null for remote / in-person sessions.
	 */
	clientAppearanceMode: SignerAppearanceModeEnum.nullable().optional().default(null),
	/** Hybrid only: additional principals/witnesses and how each appears. */
	hybridParticipants: HybridParticipantsSchema.default([]),
	hybridSetupConfirmedAt: z.string().nullable().default(null),
	hybridSetupLockedAt: z.string().nullable().default(null),
	/** Assigned ENP saved View Details (eDST receipts); gates Open IEN session. */
	detailsReviewedAt: z.string().nullable().default(null),
	clientRecordingRequested: z.boolean().default(false),
	enpRecordingRequested: z.boolean().default(false),
	status: DocumentReviewRequestStatusEnum,
	/** ISO timestamps the client suggested (may be empty) */
	proposedSlots: z.array(z.string()),
	/**
	 * Consultation only — the fields of law the client says their concern falls under.
	 *
	 * The same vocabulary a lawyer lists on their profile, so a lawyer reading the open pool
	 * can tell at a glance whether a request is theirs to take.
	 */
	legalSpecializations: z.array(z.string()).default([]),
	/** When the client accepted the Online Consultation Disclaimer (consultations only). */
	clientDisclaimerAcceptedAt: z.string().nullable().default(null),
	/** When the lawyer accepted the Professional Acknowledgment, sending the quote. */
	lawyerAcknowledgmentAcceptedAt: z.string().nullable().default(null),
	clientTimeDecision: z
		.enum(["accept_client_time", "propose_another_time", "no_client_time"])
		.default("no_client_time"),
	reviewerProposedSlot: z.string().nullable().default(null),
	rejectionReason: z.string().nullable(),
	/** True when any document is a Certified True Copy: payment is followed by an ENP decision. */
	requiresCtcDecision: z.boolean().default(false),
	/** The ENP's Certified True Copy decision; null until decided (RON-125). */
	ctcDecision: CtcDecisionSchema.nullable().default(null),
	/**
	 * Certified True Copy request (RON-124). Null for every non-CTC review. Routed only to the ENP
	 * who notarized `registryActId`; never offered to the ENP pool.
	 */
	ctc: z
		.object({
			stage: CtcStageEnum,
			referenceNo: z.string(),
			registryActId: z.string().nullable(),
			supportingFiles: CtcSupportingFilesSchema.nullable(),
		})
		.nullable()
		.default(null),
	declineReason: z.string().nullable(),
	quoteSentAt: z.string().nullable(),
	/** Absolute payment deadline. Null until the ENP starts one. */
	quoteExpiresAt: z.string().nullable().default(null),
	/** True when the ENP was VAT-registered at quote send; client total includes 12% VAT. */
	quoteVatApplied: z.boolean().default(false),
	quoteNotes: z.string().nullable(),
	/** Secretary the client contacts after uploading proof of payment. */
	quoteSecretaryName: z.string().nullable().default(null),
	quoteSecretaryPhone: z.string().nullable().default(null),
	/** ENP availability times offered with the quote (empty for marketplace instant booking). */
	quoteProposedSlots: z.array(z.string()).default([]),
	/** Firm / sub-org notarization quotes require five ENP availability times. */
	requiresQuoteAvailabilitySlots: z.boolean().default(false),
	quoteScheduledAt: z.string().nullable(),
	/** In-person (IEN) quotes: where the ENP and client meet. */
	quoteMeetingAddress: z.string().nullable().default(null),
	quoteDurationMinutes: z.number().int().positive().nullable(),
	/** Consultation-only fee quoted on the review row; file-fee quotes use per-file fees instead. */
	quoteFeePhp: z.number().int().nonnegative().nullable(),
	/** Consultation-only remarks. Required when that fee is ₱0. */
	quoteFeeRemarks: z.string().nullable().optional().default(null),
	/** Fee already paid outside QLegal when the platform quote total is ₱0. */
	quoteExternalPaidFeePhp: z.number().int().positive().nullable().optional(),
	/** Company billing account for a billing-arrangement quote. */
	quoteBillingCompanyId: z.string().nullable().optional(),
	/** How a sent quote is collected. Null until a quote is sent. */
	quotePaymentChannel: QuotePaymentChannelEnum.nullable().optional(),
	quoteTotalPhp: z.number().int().nonnegative().nullable(),
	/** Staging appointment for Pay now / TLPE checkout while quote is open. */
	quoteAppointmentId: z.string().nullable().optional(),
	approvedAppointmentId: z.string().nullable(),
	/** Split-REN child meetings under the approved parent appointment (ENP + one signer each). */
	childAppointmentIds: z.array(z.string()).optional().default([]),
	approvedPath: DocumentReviewApprovalPathEnum.nullable(),
	activeQuicksignProjectId: z.string().nullable(),
	quicksignQueue: DocumentReviewQuicksignQueueSchema.nullable(),
	/** IEN QuickSign: active document's signing session once the ENP sent sign links. */
	activeIenSigning: z
		.object({
			appointmentId: z.string(),
			documentFileId: z.string(),
			linksSentAt: z.string(),
		})
		.nullable()
		.optional()
		.default(null),
	/** Pre-signed IEN document that still needs this principal's attestation. */
	pendingIenAttestation: z
		.object({
			appointmentId: z.string(),
			documentFileId: z.string(),
		})
		.nullable()
		.optional(),
	/**
	 * IEN QuickSign: appointment whose electronic notarial book (ENB) still needs this
	 * viewer's confirmation. Drives the in-app Confirm notarial book CTA (not only QChat).
	 */
	pendingEnbSignAppointmentId: z.string().nullable().optional().default(null),
	/** True when all documents in this request have finished notarization (QuickSign + ENB for IEN, or REN session ended). */
	notarizationComplete: z.boolean().default(false),
	/**
	 * Per-party session record for a completed notarization (join, IEN geolocation, live sign).
	 * Empty until notarizationComplete; never populated for consultations.
	 */
	participantsTimeline: z.array(ParticipantsTimelineEntrySchema).optional().default([]),
	/** Total signers expected in session (ENP + principal + co-signers). */
	expectedSessionSignerCount: ExpectedSessionSignerCountSchema.default(
		EXPECTED_SESSION_SIGNER_COUNT_DEFAULT
	),
	/** Role for each expected session signer across the quoted session. */
	sessionSignerRoles: SessionSignerRolesSchema.default(["enp", "principal"]),
	/** Per-signer role + schedule across the quoted session. */
	sessionSignerSlots: SessionSignerSlotsSchema.optional().default([]),
	/** Aggregate upload cap for this request (25MB default; 50MB adds a fee to the quote). */
	uploadLimitMb: DocumentUploadLimitMbSchema.default(DOCUMENT_UPLOAD_LIMIT_BASE_MB),
	/**
	 * Legacy marketplace window end (ISO). Null for directed ENP uploads and for the
	 * restored approve → send-quote exclusivity flow (open pool no longer uses a timer).
	 */
	offersOpenUntil: z.string().nullable().default(null),
	/** Legacy competing ENP quotes (unused by the approve → send-quote flow). */
	offers: z.array(DocumentReviewOfferSchema).default([]),
	/**
	 * When the ENP approval became final.
	 * Stamped when the ENP claims the upload, and lazily for rows left on the removed
	 * client accept/deny step. Null only before an ENP is assigned. Quotes do not wait on it.
	 */
	clientAcceptedEnpAt: z.string().nullable().optional().default(null),
	/**
	 * True when the current ENP cannot approve this upload right now.
	 * A permanent lock (they approved and were not denied by the client) stays true.
	 * A client denial stays true only until `reclaimAvailableAt`.
	 */
	alreadyApprovedByViewer: z.boolean().optional().default(false),
	/**
	 * True when this ENP declined the upload after claiming it from the open pool.
	 * The shared request may still be `open` for other notaries; Declined history uses this flag.
	 */
	declinedByViewer: z.boolean().optional().default(false),
	/**
	 * Reason this ENP gave when declining an open-pool claim. Null when they did not decline.
	 */
	viewerDeclineReason: z.string().nullable().optional().default(null),
	/**
	 * ISO time the viewing ENP may approve this upload again after the client denied them.
	 * Null when they were not denied, or the 30-minute cooldown has elapsed.
	 */
	reclaimAvailableAt: z.string().nullable().optional().default(null),
	/**
	 * True when the current ENP already holds the max concurrent exclusive uploads
	 * (pending, quoted, or approved notarization still in progress).
	 * Finishing or releasing one frees a slot to approve another open upload.
	 */
	viewerBusyWithExclusiveUpload: z.boolean().optional().default(false),
	/**
	 * Share-link secret, present only when the viewer is the upload's client.
	 * Embedded in the QR / claim link so a notary can open the upload and approve it.
	 */
	claimToken: z.string().nullable().optional().default(null),
	/** `queued_1to1` admits signers one at a time; default is a shared LiveKit room. */
	signerAdmissionMode: SignerAdmissionModeEnum.default("shared_room"),
	/** `enp` when the ENP uploaded the document for the client and sent the quote in one step. */
	initiatedBy: DocumentReviewInitiatedByEnum.default("client"),
	/**
	 * True when the document was uploaded for the client by someone else: a secretary
	 * (secretary console upload) or the ENP (`initiatedBy: "enp"`). The quote's signer list
	 * then labels the client "Client" instead of "Uploader".
	 */
	uploadedOnBehalfOfClient: z.boolean().optional(),
	/**
	 * Send quote: the assigned ENP's saved GCash / Maya / bank details, so a secretary acting
	 * for that ENP sees the ENP's details instead of their own profile. Only present for the
	 * assigned ENP or a secretary who may act for them.
	 */
	quoteEnpExternalPaymentDetails: ExternalPaymentDetailsSchema.nullable().optional(),
	/**
	 * Send quote: the assigned ENP has an active, verified PayMongo link. Only present for the
	 * assigned ENP or a secretary who may act for them.
	 */
	quoteEnpPaymongoEnabled: z.boolean().optional(),
	/**
	 * ENP the client targeted at creation. Null for open-pool uploads.
	 * Read-only; a direct booking is cancelled instead of returning to the pool.
	 */
	directEnpUserId: z.string().nullable().optional(),
	respondedAt: z.string().nullable(),
	files: z.array(DocumentReviewRequestFileSchema),
	/** ISO strings — avoid Zod transforms (break oRPC output encode). */
	createdAt: z.string(),
	updatedAt: z.string(),
})

/**
 * Per-file metadata collected on Upload a Document (client, ENP-on-behalf, secretary).
 * DMS correlation fields stay on the client create path only.
 */
export const CreateDocumentReviewUploadFileBaseSchema = z.object({
	fileObjectId: z.string().min(1),
	displayName: z.string().min(1).max(255).optional(),
	/** Instrument name for this file. Falls back to the request-level documentType. */
	documentType: z.string().min(1).max(255).optional(),
	/** Standard PH notarial category for this file. */
	phDocumentType: PhNotarialDocumentTypeEnum.optional(),
	/** Required when this file's category is `other`. */
	documentTypeOther: z.string().trim().max(PH_DOCUMENT_TYPE_OTHER_MAX_LENGTH).optional(),
	/** Why the client needs this file notarized. */
	purposeOfNotarization: z.string().trim().min(1).max(255).optional(),
	/** Client-selected notarial act or request for this file. */
	notarizationType: AppointmentNotarizationTypeEnum.optional(),
	/** Status and parties for this file. Omitted callers keep the request-level answer. */
	signingDetails: DocumentSigningDetailsInputSchema.optional(),
})

export const CreateDocumentReviewRequestSchema = z
	.object({
		dmsBatchId: z.string().uuid().optional(),
		/** When omitted, the upload is posted to the open pool for any certified ENP to claim. */
		enpId: z.string().min(1).optional(),
		/** Present only when the client entered through that ENP's direct upload invite. */
		enpClientInviteToken: z.string().min(8).max(200).optional(),
		/**
		 * Present only when the upload came from an RMS handoff link. The server validates it itself
		 * (real, unexpired, unused, claimed by the signed-in user, bound to one of `documents`) before
		 * it skips the upload location check. An invalid token is ignored: the upload stays gated.
		 */
		rmsHandoffToken: z.string().min(8).max(200).optional(),
		/**
		 * The client picked this ENP from the directory or their firm.
		 * Do not ask them to accept the same notary twice.
		 */
		enpSelectedByClient: z.boolean().optional(),
		title: z.string().min(1).max(255),
		note: z.string().max(2000).optional(),
		/**
		 * Optional free-text company name for direct / firm uploads.
		 * Rejected on open-pool creates (no `enpId`).
		 */
		companyRetainerName: z.string().trim().max(200).optional(),
		notarizationType: AppointmentNotarizationTypeEnum.optional(),
		sessionMode: AppointmentSessionModeEnum.default("remote"),
		/** IEN uploads: principal confirms signatures were affixed before the notary session. */
		signingMode: SigningModeEnum.default("live").optional(),
		documentSigningDetails: DocumentSigningDetailsInputSchema.optional(),
		purposeOfNotarization: z.string().trim().min(1).max(255).optional(),
		documentType: z.string().trim().min(1).max(255).optional(),
		/** Standard PH notarial category. Invalid values fail input validation (BAD_REQUEST). */
		phDocumentType: PhNotarialDocumentTypeEnum.optional(),
		/** Required when `phDocumentType` is `other`. Trimmed, at most 120 characters. */
		documentTypeOther: z.string().trim().max(PH_DOCUMENT_TYPE_OTHER_MAX_LENGTH).optional(),
		scheduledNotarizationAt: z.string().datetime().optional(),
		/** Notarization (signing) vs consultation (same quote flow; REN meeting is view-only). */
		appointmentPurpose: AppointmentPurposeEnum.default("notarization"),
		/**
		 * Hybrid only: booking principal appearance preference (in person vs on video).
		 * Ignored for remote / in-person; server defaults hybrid to in_person when omitted.
		 */
		clientAppearanceMode: SignerAppearanceModeEnum.optional(),
		/** Hybrid only: additional principals/witnesses with their IEN/REN setup. */
		hybridParticipants: HybridParticipantsSchema.optional().default([]),
		/** Client opt-in for REN room recording (ignored for in-person). */
		clientRecordingRequested: z.boolean().default(false).optional(),
		/** Optional ENP catalog IDs pre-selected by the client (legacy). ENP sets services at quote time. */
		documentTypeIds: z.array(z.string().min(1)).max(10).optional().default([]),
		/** Files already uploaded as `appointment_attachment` in `qlegal-documents` */
		documents: z
			.array(
				CreateDocumentReviewUploadFileBaseSchema.extend({
					dmsReference: DmsDocumentReferenceSchema.optional(),
					dmsMetadata: DmsDocumentMetadataSchema.optional(),
				})
			)
			.default([]),
		/** Optional ISO timestamps the client suggests (0–3 allowed) */
		proposedSlots: z.array(z.string()).max(3).optional().default([]),
		/** Optional legacy override; when omitted the server derives it from documentSigningDetails. */
		expectedSessionSignerCount: ExpectedSessionSignerCountSchema.optional(),
		/** Aggregate upload cap; 50MB adds the upload-limit fee to the ENP's quote. */
		uploadLimitMb: DocumentUploadLimitMbSchema.optional(),
		/**
		 * Client-chosen session length.
		 * Consultation: 30-minute steps (₱50 per step) → `quoteDurationMinutes` + `quoteFeePhp`.
		 * Notarization (REN): 30 / 60 / 120 minutes → `quoteDurationMinutes` (ENP may adjust on quote).
		 */
		durationMinutes: z.number().int().positive().optional(),
		/** Consultation only — fields of law the concern falls under; see `LEGAL_EXPERTISE_FIELDS`. */
		legalSpecializations: LegalSpecializationsSchema.optional(),
		/**
		 * @deprecated The Book Consultation form no longer shows the Online Consultation
		 * Disclaimer, so nothing is required or checked here. Older clients may still send it;
		 * it is accepted and ignored.
		 */
		disclaimerAccepted: z.boolean().optional(),
		/** New bookings are a shared room. Queued one-at-a-time is rejected. */
		signerAdmissionMode: NewBookingSignerAdmissionModeSchema.optional(),
	})
	.superRefine((value, ctx) => {
		refinePhDocumentTypeSelection(value, ctx)
		value.documents.forEach((doc, index) => {
			refinePhDocumentTypeSelection(doc, ctx, ["documents", index])
		})
		if (value.dmsBatchId) {
			const refs = value.documents.map(doc => doc.dmsReference)
			const documentIds = refs.map(ref => ref?.documentId)
			const requestIds = refs.map(ref => ref?.requestId)
			if (
				refs.some(ref => !ref) ||
				new Set(refs.map(ref => ref?.recordId)).size !== 1 ||
				new Set(documentIds).size !== refs.length ||
				new Set(requestIds).size !== refs.length ||
				new Set(value.documents.map(doc => doc.fileObjectId)).size !== refs.length
			)
				ctx.addIssue({
					code: "custom",
					path: ["documents"],
					message:
						"A DMS batch requires distinct documents, request IDs and uploads from one record",
				})
		}
		const purpose = value.appointmentPurpose ?? "notarization"
		if (purpose === "notarization" && value.documents.length < 1) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				path: ["documents"],
				message: "Attach at least one document for notarization.",
			})
		}
		if (purpose === "consultation") {
			for (const [index, field] of (value.legalSpecializations ?? []).entries()) {
				if (!isRetiredLegalExpertiseField(field)) continue
				ctx.addIssue({
					code: z.ZodIssueCode.custom,
					path: ["legalSpecializations", index],
					message: "This area of practice can no longer be selected.",
				})
			}
			const slots = value.proposedSlots ?? []
			const slotTime = slots.length === 1 ? Date.parse(slots[0] ?? "") : Number.NaN
			if (slots.length !== 1 || Number.isNaN(slotTime) || slotTime <= Date.now()) {
				ctx.addIssue({
					code: z.ZodIssueCode.custom,
					path: ["proposedSlots"],
					message: "Choose a date and time for your consultation.",
				})
			}
			if (typeof value.durationMinutes !== "number") {
				ctx.addIssue({
					code: z.ZodIssueCode.custom,
					path: ["durationMinutes"],
					message: "Choose how long the consultation should be.",
				})
			} else if (!isConsultationDurationMinutes(value.durationMinutes)) {
				ctx.addIssue({
					code: z.ZodIssueCode.custom,
					path: ["durationMinutes"],
					message: `Consultation length must be one of: ${CONSULTATION_DURATION_OPTIONS_MINUTES.join(", ")} minutes.`,
				})
			}
		} else if (typeof value.durationMinutes === "number") {
			if (!isRenSessionDurationMinutes(value.durationMinutes)) {
				ctx.addIssue({
					code: z.ZodIssueCode.custom,
					path: ["durationMinutes"],
					message: `Session length must be one of: ${REN_SESSION_DURATION_OPTIONS_MINUTES.join(", ")} minutes.`,
				})
			}
		}
		value.documents.forEach((doc, index) => {
			const requiresUnsigned = notarialActRequiresUnsigned(
				doc.notarizationType ?? value.notarizationType
			)
			if (!requiresUnsigned) return
			const details = doc.signingDetails ?? value.documentSigningDetails
			const preSigned =
				details?.mode === "pre_signed" ||
				details?.parties.some(party => party.signingStatus === "pre_signed")
			if (!preSigned) return
			ctx.addIssue({
				code: "custom",
				path: ["documents", index, "signingDetails"],
				message: "Jurat must be unsigned. The principal signs it during the session.",
			})
		})
		const requireWitnessEmail =
			(value.sessionMode ?? "remote") !== "hybrid" &&
			(value.appointmentPurpose ?? "notarization") !== "consultation"
		if (requireWitnessEmail) {
			const details = [
				value.documentSigningDetails,
				...value.documents.map(doc => doc.signingDetails),
			].filter((detail): detail is NonNullable<typeof detail> => Boolean(detail))
			for (const detail of details) {
				const message = witnessPartyEmailErrors(detail)[0]
				if (!message) continue
				ctx.addIssue({
					code: z.ZodIssueCode.custom,
					path: ["documents"],
					message,
				})
				break
			}
		}
	})

export const DocumentReviewRequestIdSchema = z.object({
	id: z.coerce.string(),
})

/** Client KYC for ENP in-app document review — scoped to the opened file. */
export const DocumentReviewClientKycIdInputSchema = DocumentReviewRequestIdSchema.extend({
	fileObjectId: z.string().min(1),
})

export const CancelDocumentReviewRequestSchema = DocumentReviewRequestIdSchema.extend({
	/** Pool uploads can be returned to the marketplace or withdrawn permanently. */
	poolAction: z.enum(["return_to_pool", "cancel_completely"]).optional(),
})

/** Claim an open upload. `claimToken` is optional and comes from the client's QR / share link. */
export const ClaimDocumentReviewRequestSchema = DocumentReviewRequestIdSchema.extend({
	claimToken: z.string().trim().min(1).optional(),
})

export const ApproveDocumentReviewRequestSchema = z
	.object({
		id: z.coerce.string(),
		approvalPath: DocumentReviewApprovalPathEnum,
		/** Required for `meeting` (REN) */
		scheduledAt: z.string().optional(),
		durationMinutes: z.number().int().positive().default(60).optional(),
		notarizationType: AppointmentNotarizationTypeEnum,
		sessionMode: AppointmentSessionModeEnum.optional(),
		location: z.string().optional(),
		meetingUrl: z.string().url().optional(),
		notes: z.string().optional(),
	})
	.superRefine((val, ctx) => {
		if (val.approvalPath === "meeting") {
			if (!val.scheduledAt?.trim()) {
				ctx.addIssue({
					code: "custom",
					message: "scheduledAt is required for meeting approval",
					path: ["scheduledAt"],
				})
			}
		}
	})

export const RejectDocumentReviewRequestSchema = z.object({
	id: z.coerce.string(),
	rejectionReason: z.string().min(1).max(2000),
})

const SendDocumentReviewQuoteBaseSchema = DocumentReviewRequestIdSchema.extend({
	/**
	 * Firm / sub-org quotes: up to 5 ENP availability times. Empty keeps marketplace instant booking.
	 */
	quoteProposedSlots: z.array(z.string()).max(5).optional().default([]),
	/** How the reviewer handled the client's suggested appointment time. */
	clientTimeDecision: z
		.enum(["accept_client_time", "propose_another_time", "no_client_time"])
		.optional()
		.default("no_client_time"),
	/** Required when the reviewer rejects a client-proposed time. */
	reviewerProposedSlot: z.string().datetime().optional(),
	durationMinutes: z.number().int().positive().optional(),
	notarizationType: AppointmentNotarizationTypeEnum.optional(),
	/** ENP sets live vs pre-signed when sending the quote (no longer chosen by the client at upload). */
	signingMode: SigningModeEnum.optional(),
	notes: z.string().max(2000).optional(),
	/** Optional. Shown in the client notice when the quoted fee is above ₱0. */
	secretaryName: z.string().trim().max(120).default(""),
	/** Optional. Shown in the client notice when the quoted fee is above ₱0. */
	secretaryPhone: z.string().trim().max(40).default(""),
	/** Required for in-person notarization quotes — where the ENP and client meet. */
	meetingAddress: MeetingAddressSchema.optional(),
	/** ENP opt-in for REN room recording (requires their tab/screen share). */
	enpRecordingRequested: z.boolean().default(false).optional(),
	/**
	 * New quotes are a shared room. Omitted keeps the review's existing mode so a
	 * legacy queued session can still be quoted without flipping it. Sending
	 * `queued_1to1` is rejected.
	 */
	signerAdmissionMode: NewBookingSignerAdmissionModeSchema.optional(),
	/** One line per uploaded document. Empty allowed for consultation with no attached files. */
	lineItems: z.array(ConsultationQuoteLineItemSchema).default([]),
	/** Required when consultation has no documents — stored on the review as quoteFeePhp.
	 *  Optional when the client already set a consultation fee at upload time (backend fallback). */
	consultationFeePhp: z.number().int().nonnegative().optional(),
	/** Optional consultation remarks. Not required for ₱0 consultation quotes. */
	quoteFeeRemarks: z.string().trim().max(500).optional(),
	/** Consultation only — meeting time (ISO). Defaults to the client's requested time when omitted. */
	consultationScheduledAt: z.string().optional(),
	/**
	 * Consultation only — the lawyer ticked the Professional Acknowledgment.
	 *
	 * Required for a consultation quote, and recorded with the time it was received. This is
	 * the undertaking about independent judgment, confidentiality and not recording the
	 * session, so whether it was given has to survive the click.
	 */
	professionalAcknowledgmentAccepted: z.boolean().optional(),
	/**
	 * Optional. Omit so the client picks among the ENP's available methods.
	 * ₱0 quotes are stored as `waived` by the server when omitted.
	 */
	paymentChannel: QuotePaymentChannelEnum.optional(),
	/** Required when `paymentChannel` is `external`. */
	externalPayment: ExternalPaymentDetailsSchema.optional(),
	/**
	 * Required when the platform fee is ₱0. The amount the client already paid
	 * outside QLegal. It is not added to the platform total.
	 * Not allowed with `billing_arrangement` (company monthly retainer only).
	 */
	externalPaidFeePhp: z.number().int().positive().optional(),
	/** Required when `paymentChannel` is `billing_arrangement`. */
	billingCompanyId: z.string().trim().min(1).optional(),
})

function refineSendDocumentReviewQuote(
	value: z.infer<typeof SendDocumentReviewQuoteBaseSchema>,
	ctx: z.RefinementCtx
) {
	value.lineItems.forEach((lineItem, index) => {
		if (lineItem.documentTypeConfirmed !== true) {
			ctx.addIssue({
				code: "custom",
				path: ["lineItems", index, "documentTypeConfirmed"],
				message: "Confirm the document type before sending the quote.",
			})
		}
		// Consultations omit signingMode: there is no live vs pre-signed choice to confirm.
		if (lineItem.signingMode && lineItem.signingStatusConfirmed !== true) {
			ctx.addIssue({
				code: "custom",
				path: ["lineItems", index, "signingStatusConfirmed"],
				message: "Confirm the signing status before sending the quote.",
			})
		}
		if (
			lineItem.signingMode === "pre_signed" &&
			notarialActRequiresUnsigned(lineItem.notarizationType)
		) {
			ctx.addIssue({
				code: "custom",
				path: ["lineItems", index, "signingMode"],
				message: "Jurat must be unsigned. The principal signs it during the session.",
			})
		}
	})
	if (value.clientTimeDecision === "propose_another_time" && !value.reviewerProposedSlot) {
		ctx.addIssue({
			code: "custom",
			path: ["reviewerProposedSlot"],
			message: "Provide another time when rejecting the client's suggested time.",
		})
	}
}

export const SendDocumentReviewQuoteSchema = SendDocumentReviewQuoteBaseSchema.superRefine(
	refineSendDocumentReviewQuote
)
	.superRefine(refineQuotePaymentChannel)
	.superRefine(refineExternalPaidFeeForQuote)
	.superRefine(refineBillingArrangementPlatformFee)
	.superRefine(refineWaivedNotarialFee)

/** A client the ENP may upload documents for (past requests/appointments, or same firm). */
export const EnpClientSchema = z.object({
	id: z.string(),
	name: z.string(),
	email: z.string(),
	/** Structured legal-name parts from the client profile when present. */
	firstName: z.string().optional(),
	middleName: z.string().optional(),
	lastName: z.string().optional(),
	suffix: z.string().optional(),
})

export const ListEnpClientsInputSchema = z.object({
	q: z.string().trim().max(120).optional(),
	limit: z.coerce.number().int().min(1).max(100).default(50),
})

/** Directed (QR / directory) upload that failed before a review was created. */
export const EnpFailedUploadAttemptSchema = z.object({
	id: z.string().min(1),
	clientUserId: z.string().min(1).nullable(),
	clientName: z.string().nullable(),
	clientEmail: z.string().nullable(),
	title: z.string().nullable(),
	proposedSlots: z.array(z.string()),
	failureCode: z.string().min(1),
	failureMessage: z.string().min(1),
	viaQrInvite: z.boolean(),
	sessionMode: z.string().nullable(),
	createdAt: z.string().datetime(),
})

export const ListEnpFailedUploadAttemptsInputSchema = z.object({
	limit: z.coerce.number().int().min(1).max(100).default(50),
})

/**
 * ENP uploads already-prepared documents for a client and sends the quote in the same step.
 * The request lands on the client as `quote_sent`, ready to pay.
 */
export const CreateEnpInitiatedDocumentReviewSchema = SendDocumentReviewQuoteBaseSchema.omit({
	id: true,
	consultationFeePhp: true,
	consultationScheduledAt: true,
})
	.extend({
		clientUserId: z.string().min(1),
		/** Required for a new client with no prior ENP transaction; must match the selected account. */
		clientEmail: z.string().email().optional(),
		title: z.string().min(1).max(255),
		note: z.string().max(2000).optional(),
		sessionMode: AppointmentSessionModeEnum.default("remote"),
		clientAppearanceMode: SignerAppearanceModeEnum.optional(),
		/** Files uploaded via `/v1/files/for-client` (owned by the client). */
		documents: z
			.array(CreateDocumentReviewUploadFileBaseSchema)
			.min(1, "Attach at least one document for notarization."),
		uploadLimitMb: DocumentUploadLimitMbSchema.optional(),
		lineItems: z.array(BookingQuoteLineItemSchema).min(1),
	})
	.superRefine((val, ctx) => {
		val.documents.forEach((doc, index) => {
			refinePhDocumentTypeSelection(doc, ctx, ["documents", index])
		})
		refineQuotePaymentChannel(val, ctx)
		refineExternalPaidFeeForQuote(val, ctx)
		refineBillingArrangementPlatformFee(val, ctx)
		refineWaivedNotarialFee(val, ctx)
		const docIds = new Set(val.documents.map(d => d.fileObjectId))
		const lineIds = new Set(val.lineItems.map(li => li.fileObjectId))
		if (docIds.size !== lineIds.size || [...docIds].some(id => !lineIds.has(id))) {
			ctx.addIssue({
				code: "custom",
				message: "Quote must include exactly one line item per uploaded document",
				path: ["lineItems"],
			})
		}
	})

export const AcceptDocumentReviewQuoteSchema = DocumentReviewRequestIdSchema.extend({
	/** Required when accepting one of several open-pool marketplace offers. */
	offerId: z.string().min(1).optional(),
	/** Required when the quote offered ENP availability times. */
	selectedSlot: z.string().optional(),
	paymentMethod: z.enum(["cash", "online"]).optional(),
	/** Hybrid: client confirms the signing setup before accepting or paying. */
	confirmHybridSetup: z.boolean().optional(),
})

/** ENP / secretary only: the client reviews the setup and confirms on accept or pay. */
export const SaveHybridParticipantsSchema = DocumentReviewRequestIdSchema.extend({
	/** Booking client's own mode; participants without `modeEdited` follow it. */
	clientAppearanceMode: SignerAppearanceModeEnum.optional(),
	participants: HybridParticipantsSchema,
})
export type SaveHybridParticipants = z.infer<typeof SaveHybridParticipantsSchema>

/** Client picks one marketplace offer → assigns ENP and materializes quote_sent for pay/accept. */
export const SelectDocumentReviewOfferSchema = DocumentReviewRequestIdSchema.extend({
	offerId: z.string().min(1),
})

export const DeclineDocumentReviewQuoteSchema = DocumentReviewRequestIdSchema.extend({
	declineReason: z.string().min(1).max(2000),
})

/** Client accepts the ENP who approved their upload, which unlocks that ENP's quote. */
export const AcceptAssignedEnpSchema = DocumentReviewRequestIdSchema

/** Client denies the ENP who approved their upload and returns it to the open pool. */
export const DenyAssignedEnpSchema = DocumentReviewRequestIdSchema.extend({
	reason: z.string().trim().min(1).max(500).optional(),
})

/** Client swaps one uploaded file before the ENP sends a quote (open or pending). */
export const ReplaceDocumentReviewFileSchema = DocumentReviewRequestIdSchema.extend({
	previousFileObjectId: z.string().min(1),
	fileObjectId: z.string().min(1),
	displayName: z.string().max(255).optional(),
	/** QUA-266: Pre-signed or Unsigned for every signer of the new file. */
	signerStatuses: z.array(ReplacementSignerStatusSchema).optional(),
})

/** Client or assigned ENP uploads a new version of one document; the newest version is what gets signed. */
export const UploadDocumentReviewFileVersionSchema = DocumentReviewRequestIdSchema.extend({
	/** Any file id of the document being versioned (its current id, or the key). */
	documentKey: z.string().min(1),
	fileObjectId: z.string().min(1),
	displayName: z.string().max(255).optional(),
	/** QUA-266: Pre-signed or Unsigned for every signer of the new version. */
	signerStatuses: z.array(ReplacementSignerStatusSchema).optional(),
})

/** Assigned ENP soft-removes one document. The stored file is kept. */
export const RemoveDocumentReviewFileSchema = DocumentReviewRequestIdSchema.extend({
	fileObjectId: z.string().min(1),
	reason: z.string().trim().min(5).max(500),
})

export const EnsureDocumentReviewQuoteAppointmentSchema = DocumentReviewRequestIdSchema.extend({
	/** Required when the quote offered ENP availability times. */
	selectedSlot: z.string().optional(),
	/** Hybrid: client confirms the signing setup before paying. */
	confirmHybridSetup: z.boolean().optional(),
})

export const EnsureDocumentReviewQuoteAppointmentResponseSchema = z.object({
	appointmentId: z.string(),
	reviewRequest: DocumentReviewRequestSchema,
})

export const ApproveDocumentReviewQuicksignBootstrapSchema = z.object({
	quicksignProjectId: z.string(),
	documentFileId: z.string(),
	documentTitle: z.string(),
	queue: DocumentReviewQuicksignQueueSchema,
	clientEmail: z.string().email(),
	clientFirstName: z.string(),
	clientLastName: z.string(),
	notarizationType: AppointmentNotarizationTypeEnum,
	signingMode: SigningModeEnum.optional(),
})

export const AcceptDocumentReviewQuoteResponseSchema = z.object({
	reviewRequest: DocumentReviewRequestSchema,
	appointment: AppointmentSchema.nullable(),
	quicksign: ApproveDocumentReviewQuicksignBootstrapSchema.nullable().optional(),
})

export const ApproveDocumentReviewRequestResponseSchema = z.object({
	reviewRequest: DocumentReviewRequestSchema,
	appointment: AppointmentSchema.nullable(),
	quicksign: ApproveDocumentReviewQuicksignBootstrapSchema.nullable(),
})

export const AdvanceDocumentReviewQuicksignResponseSchema = z.object({
	quicksign: ApproveDocumentReviewQuicksignBootstrapSchema.nullable(),
	reviewRequest: DocumentReviewRequestSchema,
})

export const PrepareDocumentReviewQuicksignSigningSchema = z.object({
	id: z.string(),
	scope: z.enum(["current", "all"]),
	projectId: z.string().optional(),
})

export const PrepareDocumentReviewQuicksignSigningResponseSchema = z.object({
	bootstrappedCount: z.number().int().nonnegative(),
	initiatedCount: z.number().int().nonnegative(),
	totalDocuments: z.number().int().nonnegative(),
	allReady: z.boolean(),
})

export type DocumentReviewRequest = z.infer<typeof DocumentReviewRequestSchema>
export type DocumentReviewRequestFile = z.infer<typeof DocumentReviewRequestFileSchema>
export type CancelDocumentReviewRequest = z.infer<typeof CancelDocumentReviewRequestSchema>
export type DocumentReviewQuicksignQueue = z.infer<typeof DocumentReviewQuicksignQueueSchema>
export type CreateDocumentReviewRequest = z.infer<typeof CreateDocumentReviewRequestSchema>
export type ApproveDocumentReviewRequest = z.infer<typeof ApproveDocumentReviewRequestSchema>
export type RejectDocumentReviewRequest = z.infer<typeof RejectDocumentReviewRequestSchema>
export type SendDocumentReviewQuote = z.infer<typeof SendDocumentReviewQuoteSchema>
export type EnpClient = z.infer<typeof EnpClientSchema>
export type ListEnpClientsInput = z.infer<typeof ListEnpClientsInputSchema>
export type EnpFailedUploadAttempt = z.infer<typeof EnpFailedUploadAttemptSchema>
export type ListEnpFailedUploadAttemptsInput = z.infer<
	typeof ListEnpFailedUploadAttemptsInputSchema
>
export type CreateEnpInitiatedDocumentReview = z.infer<
	typeof CreateEnpInitiatedDocumentReviewSchema
>
export type DocumentReviewInitiatedBy = z.infer<typeof DocumentReviewInitiatedByEnum>
export type AcceptDocumentReviewQuote = z.infer<typeof AcceptDocumentReviewQuoteSchema>
export type SelectDocumentReviewOffer = z.infer<typeof SelectDocumentReviewOfferSchema>
export type DeclineDocumentReviewQuote = z.infer<typeof DeclineDocumentReviewQuoteSchema>
export type AcceptAssignedEnp = z.infer<typeof AcceptAssignedEnpSchema>
export type DenyAssignedEnp = z.infer<typeof DenyAssignedEnpSchema>
export type ReplaceDocumentReviewFile = z.infer<typeof ReplaceDocumentReviewFileSchema>
export type UploadDocumentReviewFileVersion = z.infer<typeof UploadDocumentReviewFileVersionSchema>
export type RemoveDocumentReviewFile = z.infer<typeof RemoveDocumentReviewFileSchema>
export type AcceptDocumentReviewQuoteResponse = z.infer<
	typeof AcceptDocumentReviewQuoteResponseSchema
>
export type ApproveDocumentReviewRequestResponse = z.infer<
	typeof ApproveDocumentReviewRequestResponseSchema
>
export type ApproveDocumentReviewQuicksignBootstrap = z.infer<
	typeof ApproveDocumentReviewQuicksignBootstrapSchema
>
export type AdvanceDocumentReviewQuicksignResponse = z.infer<
	typeof AdvanceDocumentReviewQuicksignResponseSchema
>
export type PrepareDocumentReviewQuicksignSigning = z.infer<
	typeof PrepareDocumentReviewQuicksignSigningSchema
>
export type PrepareDocumentReviewQuicksignSigningResponse = z.infer<
	typeof PrepareDocumentReviewQuicksignSigningResponseSchema
>

/** Short-lived signed download for a client KYC ID scan (ENP review dialog). */
export const DocumentReviewClientKycImageSchema = z.object({
	fileObjectId: z.string(),
	contentType: z.string(),
	url: z.string().min(1),
	expiresInSeconds: z.number().int().positive(),
})

export const DocumentReviewClientKycIdSchema = z.object({
	clientName: z.string(),
	governmentIdType: z.string().nullable(),
	front: DocumentReviewClientKycImageSchema.nullable(),
	back: DocumentReviewClientKycImageSchema.nullable(),
})

export type DocumentReviewClientKycImage = z.infer<typeof DocumentReviewClientKycImageSchema>
export type DocumentReviewClientKycId = z.infer<typeof DocumentReviewClientKycIdSchema>
