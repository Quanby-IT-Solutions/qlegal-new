import { z } from "zod"

/**
 * Tier 1 public verification for qsign-sealed documents, aligned with the Supreme Court
 * "Uniform Verification - Electronically Notarized Document" proposal (QR Verification
 * V3). `GET /api/v1/document-verification/{code}` needs no password or code: scanning the
 * QR (or typing the code) shows VERIFIED plus the public notarial metadata below. Every
 * call is logged as one verification session (`V-YYYYMMDD-XXXXX`).
 *
 * Opening the full document is a separate, gated step (today: the parties' password
 * gate under `/document-access`; later the Tier 2 email one-time code).
 */

/** How the verifier reached the page; `qr_link` is the QR / printed link default. */
export const DocumentVerificationChannelEnum = z.enum(["qr_link", "manual_entry", "enb"])

export const DocumentVerificationPartySchema = z.object({
	name: z.string(),
	/** Lowercase role on the document, e.g. `principal`, `witness`. */
	role: z.string(),
})

/**
 * The principal's consent for verifiers to open the full document from Tier 1:
 * `always` (default), `24h` / `1w` (a window from when it was chosen) or `off`.
 * It governs only the public verifier path; the document password (and a party's
 * sign-in) always opens the document, whatever the setting.
 */
export const VerifierViewModeEnum = z.enum(["always", "24h", "1w", "off"])

/** Effective state of the setting, as the verify page needs it. */
export const VerifierViewStateSchema = z.object({
	mode: VerifierViewModeEnum,
	/** End of a `24h` / `1w` window; null for `always` and `off`. */
	expiresAt: z.string().nullable(),
	/** True while verifiers are offered "View document" (`always`, or a window not yet over). */
	allowed: z.boolean(),
})

export const DocumentVerificationVerifiedSchema = z.object({
	status: z.literal("verified"),
	/** `V-YYYYMMDD-XXXXX` (PHT date); quote it when contacting the ENP or the SC. */
	verificationSessionId: z.string(),
	checkedAt: z.string(),
	/** Display form, `QS-XXXXX-XXXXX`. */
	verificationCode: z.string(),
	document: z.object({
		title: z.string(),
		/** Notarial act type label (e.g. "Acknowledgment"); null when no ENB entry is linked. */
		documentType: z.string().nullable(),
		/** Notarial act date from the ENB entry, else the seal time. */
		notarizedAt: z.string(),
		sealedAt: z.string(),
	}),
	parties: z.array(DocumentVerificationPartySchema),
	notary: z.object({
		name: z.string(),
		rollNumber: z.string().nullable(),
	}),
	/** Electronic Notarial Book entry number (doc-page-month-year). */
	enbEntryNumber: z.string().nullable(),
	/** Notarial Registry ID from the SC sync; null until synced ("Pending SC sync"). */
	notarialRegistryId: z.string().nullable(),
	scSyncStatus: z.enum(["synced", "pending"]),
	/** The ENP marked the notarial book entry void. */
	entryVoided: z.boolean(),
	/** Whether "View document" is offered (principal's consent setting). */
	fullDocumentView: VerifierViewStateSchema.extend({
		/** The signed-in visitor is a party or the ENP (never locked out by it). */
		viewerIsParty: z.boolean(),
	}),
})

export const DocumentVerificationNotFoundSchema = z.object({
	status: z.literal("not_found"),
	verificationSessionId: z.string(),
	checkedAt: z.string(),
	/** The code as received, for display. */
	scannedCode: z.string(),
})

export const DocumentVerificationResultSchema = z.discriminatedUnion("status", [
	DocumentVerificationVerifiedSchema,
	DocumentVerificationNotFoundSchema,
])

export type DocumentVerificationChannel = z.infer<typeof DocumentVerificationChannelEnum>
export type DocumentVerificationParty = z.infer<typeof DocumentVerificationPartySchema>
export type DocumentVerificationVerified = z.infer<typeof DocumentVerificationVerifiedSchema>
export type DocumentVerificationNotFound = z.infer<typeof DocumentVerificationNotFoundSchema>
export type DocumentVerificationResult = z.infer<typeof DocumentVerificationResultSchema>

/**
 * Upload verification: `GET /api/v1/document-verification/by-hash/{sha256}` (the browser
 * hashes the PDF locally) and `POST /api/v1/verify/document/upload` (the server hashes the
 * uploaded bytes and discards them). The lookup is the SHA-256 of the exact file bytes, so
 * a password-protected PDF needs no password and is never parsed. Only an unmodified copy
 * of the original sealed download matches; a re-saved, printed or decrypted copy does not.
 */

/** A sealed package with a QS code: open `/verify/document/{code}?via=upload` for Tier 1. */
export const DocumentHashMatchedSchema = z.object({
	status: z.literal("matched"),
	/** Display form, `QS-XXXXX-XXXXX`. */
	verificationCode: z.string(),
})

/**
 * Sealed on this platform before code-based verification existed, so there is no QS code
 * and no Tier 2 path. A subset of the Tier 1 record: no parties, no document view.
 */
export const DocumentHashLegacyVerifiedSchema = z.object({
	status: z.literal("legacy_verified"),
	verificationSessionId: z.string(),
	checkedAt: z.string(),
	document: z.object({
		title: z.string(),
		documentType: z.string().nullable(),
		/** Notarial act date from the ENB entry, else the seal time. */
		notarizedAt: z.string(),
		sealedAt: z.string(),
	}),
	notary: z.object({
		name: z.string(),
		rollNumber: z.string().nullable(),
	}),
	enbEntryNumber: z.string().nullable(),
	notarialRegistryId: z.string().nullable(),
	scSyncStatus: z.enum(["synced", "pending"]),
	entryVoided: z.boolean(),
})

/** No sealed package has these bytes (altered, re-saved, printed, or not sealed here). */
export const DocumentHashNotFoundSchema = z.object({
	status: z.literal("not_found"),
	verificationSessionId: z.string(),
	checkedAt: z.string(),
})

export const DocumentHashLookupResultSchema = z.discriminatedUnion("status", [
	DocumentHashMatchedSchema,
	DocumentHashLegacyVerifiedSchema,
	DocumentHashNotFoundSchema,
])

export type DocumentHashMatched = z.infer<typeof DocumentHashMatchedSchema>
export type DocumentHashLegacyVerified = z.infer<typeof DocumentHashLegacyVerifiedSchema>
export type DocumentHashNotFound = z.infer<typeof DocumentHashNotFoundSchema>
export type DocumentHashLookupResult = z.infer<typeof DocumentHashLookupResultSchema>

/**
 * `GET|PUT /api/v1/document-verification/{code}/view-setting`: signed-in principal or the
 * document's ENP only.
 */
export const VerifierViewSettingSchema = VerifierViewStateSchema.extend({
	/** Display form, `QS-XXXXX-XXXXX`. */
	verificationCode: z.string(),
	changedAt: z.string().nullable(),
	/** Who is asking: both may change it; the latest change wins. */
	viewerRole: z.enum(["principal", "enp"]),
})

export const UpdateVerifierViewSettingInputSchema = z.object({
	mode: VerifierViewModeEnum,
})

export type VerifierViewMode = z.infer<typeof VerifierViewModeEnum>
export type VerifierViewState = z.infer<typeof VerifierViewStateSchema>
export type VerifierViewSetting = z.infer<typeof VerifierViewSettingSchema>
export type UpdateVerifierViewSettingInput = z.infer<typeof UpdateVerifierViewSettingInputSchema>

/**
 * Tier 2 (email one-time code): who is asking to view the full document. The SC proposal's
 * three verifier categories.
 */
export const VerifierTypeEnum = z.enum(["private_individual", "company", "government_agency"])

/** `POST /api/v1/document-verification/{code}/view-code` (anonymous). */
export const RequestVerifierCodeInputSchema = z.object({
	/** The Tier 1 `verificationSessionId`, so the code steps join the same trail session. */
	verificationSessionId: z.string().max(40).optional(),
	verifierType: VerifierTypeEnum,
	fullName: z.string().trim().min(2).max(120),
	email: z.string().trim().email().max(254),
	/** "The information I provided is true and accurate" (required). */
	attest: z.literal(true),
})

/** Answer to a send or resend: the code itself is only ever in the email. */
export const VerifierCodeRequestResultSchema = z.object({
	requestId: z.string(),
	verificationSessionId: z.string(),
	/** `j***@example.com`. */
	maskedEmail: z.string(),
	/** End of the 72-hour validity. */
	expiresAt: z.string(),
	/** Earliest time the Resend button may send again. */
	resendAvailableAt: z.string(),
})

/** `POST /api/v1/document-verification/{code}/view-code/{requestId}/verify`. */
export const VerifyVerifierCodeInputSchema = z.object({
	code: z
		.string()
		.trim()
		.regex(/^\d{6}$/, "Enter the 6-digit code."),
})

/** A correct code: a short-lived token that opens the sealed PDF only. */
export const VerifierCodeVerifyResultSchema = z.object({
	token: z.string(),
	expiresAt: z.string(),
	verificationCode: z.string(),
	verificationSessionId: z.string(),
	/** Shown on the viewer as a label / watermark. */
	verifierEmail: z.string(),
	verifierName: z.string(),
})

export type VerifierType = z.infer<typeof VerifierTypeEnum>
export type RequestVerifierCodeInput = z.infer<typeof RequestVerifierCodeInputSchema>
export type VerifierCodeRequestResult = z.infer<typeof VerifierCodeRequestResultSchema>
export type VerifyVerifierCodeInput = z.infer<typeof VerifyVerifierCodeInputSchema>
export type VerifierCodeVerifyResult = z.infer<typeof VerifierCodeVerifyResultSchema>

/**
 * Verification trail (PR4): one document's Tier 1 / Tier 2 activity for its principal(s)
 * and ENP. Not-found scans carry no document, so they never appear in a document's trail.
 */
export const VerificationTrailActivityEnum = z.enum([
	"scan_verified",
	"code_sent",
	"code_valid",
	"code_invalid",
	"access_denied",
	"view_setting_changed",
	"trail_exported",
])

export const VerificationTrailQuerySchema = z.object({
	activity: VerificationTrailActivityEnum.optional(),
	/** PHT calendar days, inclusive (`YYYY-MM-DD`). */
	from: z
		.string()
		.regex(/^\d{4}-\d{2}-\d{2}$/)
		.optional(),
	to: z
		.string()
		.regex(/^\d{4}-\d{2}-\d{2}$/)
		.optional(),
	page: z.coerce.number().int().min(1).max(200).optional(),
})

export const VerificationTrailEntrySchema = z.object({
	id: z.string(),
	at: z.string(),
	activity: VerificationTrailActivityEnum,
	/** Human label, e.g. "QR scanned", "Code entered". */
	activityLabel: z.string(),
	/** Outcome, e.g. "Verified", "Invalid code (3 tries left)", "Always → Off". */
	result: z.string(),
	verificationSessionId: z.string().nullable(),
	channel: z.string().nullable(),
	verifierType: z.string().nullable(),
	verifierName: z.string().nullable(),
	verifierEmail: z.string().nullable(),
	/** Signed-in actor for setting changes and exports ("Name (role)"). */
	actor: z.string().nullable(),
	ipAddress: z.string().nullable(),
	deviceType: z.string().nullable(),
	browser: z.string().nullable(),
	os: z.string().nullable(),
	location: z.string().nullable(),
})

export const VerificationTrailDocumentSchema = z.object({
	verificationCode: z.string(),
	title: z.string(),
	enbEntryNumber: z.string().nullable(),
	/** Null until synced ("Pending SC sync"). */
	notarialRegistryId: z.string().nullable(),
	scSyncStatus: z.enum(["synced", "pending"]),
	/** The ENP marked the Notarial Book entry void (shown as VOIDED). */
	entryVoided: z.boolean(),
})

/** `GET /api/v1/document-verification/{code}/trail`: principal(s) and ENP only. */
export const VerificationTrailPageSchema = z.object({
	document: VerificationTrailDocumentSchema,
	viewerRole: z.enum(["principal", "enp"]),
	/** Only the ENP exports (for the SC Electronic Notary Services). */
	canExport: z.boolean(),
	entries: z.array(VerificationTrailEntrySchema),
	page: z.number(),
	pageSize: z.number(),
	total: z.number(),
})

/** `GET .../trail/export?format=json` (print view); CSV uses the same rows. ENP only. */
export const VerificationTrailExportSchema = z.object({
	document: VerificationTrailDocumentSchema,
	exportedAt: z.string(),
	exportedBy: z.string(),
	filters: z.object({
		activity: VerificationTrailActivityEnum.nullable(),
		from: z.string().nullable(),
		to: z.string().nullable(),
	}),
	entries: z.array(VerificationTrailEntrySchema),
	/** More rows matched than one export holds (narrow the dates). */
	truncated: z.boolean(),
})

export type VerificationTrailActivity = z.infer<typeof VerificationTrailActivityEnum>
export type VerificationTrailQuery = z.infer<typeof VerificationTrailQuerySchema>
export type VerificationTrailEntry = z.infer<typeof VerificationTrailEntrySchema>
export type VerificationTrailDocument = z.infer<typeof VerificationTrailDocumentSchema>
export type VerificationTrailPage = z.infer<typeof VerificationTrailPageSchema>
export type VerificationTrailExport = z.infer<typeof VerificationTrailExportSchema>
