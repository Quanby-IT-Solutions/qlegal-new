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
