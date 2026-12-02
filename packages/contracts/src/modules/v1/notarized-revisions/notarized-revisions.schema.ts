import { z } from "zod"

import {
	CertificateEditorStateSchema,
	CertificateOverridesSchema,
	RevisionCertificateDiffEntrySchema,
} from "./certificate-fields.js"

/**
 * T-015: Super Admin corrected copies of sealed QSign packages ("Notarized Documents").
 *
 * Coordinates are PDF points in the displayed page space (CropBox + /Rotate applied), with a
 * top-left origin. The server sends each page's `visualWidth` / `visualHeight`; the client never
 * guesses them. Signer ink is never part of any input here.
 */

export const REVISION_REASON_MIN = 10
export const REVISION_REASON_MAX = 1000
export const REVISION_TEXT_OVERLAY_MAX = 50
export const REVISION_TEXT_OVERLAY_CHARS_MAX = 500
export const REVISION_FONT_SIZE_MIN = 6
export const REVISION_FONT_SIZE_MAX = 24
export const REVISION_FONT_SIZE_DEFAULT = 10

/** One certificate affiant row's corrections (existing rows only; the count is fixed). */
export const RevisionAffiantOverrideSchema = z.object({
	/** Row in the snapshot's `render_input.affiants`. */
	index: z.number().int().min(0),
	fullName: z.string().trim().min(2).max(160).optional(),
	idType: z.string().trim().max(80).optional(),
	idNumber: z.string().trim().max(60).optional(),
	issuedOn: z.string().trim().max(40).optional(),
	issuedPlace: z.string().trim().max(120).optional(),
})

/** Top-left of a seal card in displayed page space, PDF pt. The size never changes. */
export const SealCardPositionSchema = z.object({
	x: z.number().finite(),
	y: z.number().finite(),
})

export const RevisionTextOverlaySchema = z.object({
	id: z.string().uuid(),
	/** 1-based content page. Certificate pages are refused. */
	page: z.number().int().min(1),
	x: z.number().finite(),
	y: z.number().finite(),
	width: z.number().finite().positive().max(2000),
	height: z.number().finite().positive().max(2000),
	text: z.string().trim().min(1).max(REVISION_TEXT_OVERLAY_CHARS_MAX),
	fontSize: z
		.number()
		.finite()
		.min(REVISION_FONT_SIZE_MIN)
		.max(REVISION_FONT_SIZE_MAX)
		.default(REVISION_FONT_SIZE_DEFAULT),
})

export const RevisionOverridesSchema = z.object({
	affiants: z.array(RevisionAffiantOverrideSchema).max(20).default([]),
	/** Key: 1-based content page number. */
	sealCards: z.record(z.string().regex(/^[1-9]\d*$/), SealCardPositionSchema).default({}),
	textOverlays: z.array(RevisionTextOverlaySchema).max(REVISION_TEXT_OVERLAY_MAX).default([]),
	/** "Also print the text/date fields the signers filled" (only when the base did not). */
	includeTextFields: z.boolean().optional(),
	/** T-015b certificate details. Absent on every T-015 draft. */
	certificate: CertificateOverridesSchema.optional(),
})

const RevisionDiffOverlayStateSchema = z.object({
	page: z.number().int(),
	x: z.number(),
	y: z.number(),
	width: z.number(),
	height: z.number(),
	text: z.string(),
	fontSize: z.number(),
})

export const RevisionDiffOverlayItemSchema = z.object({
	id: z.string(),
	change: z.enum(["added", "removed", "changed"]),
	before: RevisionDiffOverlayStateSchema.nullable(),
	after: RevisionDiffOverlayStateSchema.nullable(),
})

export const RevisionDiffSchema = z.object({
	affiants: z.array(
		z.object({
			index: z.number().int(),
			field: z.string(),
			before: z.string(),
			after: z.string(),
		})
	),
	sealCards: z.array(
		z.object({
			page: z.number().int(),
			before: SealCardPositionSchema.nullable(),
			after: SealCardPositionSchema.nullable(),
		})
	),
	textOverlays: z.object({
		added: z.number().int(),
		removed: z.number().int(),
		changed: z.number().int(),
		/**
		 * Per-overlay detail (text, font size, box), sorted by id, so the reviewed hash and the
		 * `revision_published` audit diff cover what the overlays say, not only how many.
		 */
		items: z.array(RevisionDiffOverlayItemSchema).optional(),
	}),
	/**
	 * T-015b certificate details, sorted by spec order then stamp index. Omitted when empty so
	 * existing diff hashes are unchanged (`canonicalRevisionDiffJson` drops undefined keys).
	 */
	certificate: z.array(RevisionCertificateDiffEntrySchema).optional(),
	/** e.g. a refreshed NRID or the include-text-fields switch. Not counted as an admin edit. */
	system: z.array(
		z.object({
			field: z.string(),
			before: z.string().nullable(),
			after: z.string().nullable(),
		})
	),
})

/**
 * The canonical JSON the publish dialog hashes (`confirmDiffHash` = SHA-256 hex of this
 * string). Object keys are sorted at every depth; arrays keep their order. The server computes
 * the same string, so a mismatch means the diff changed after it was reviewed.
 */
export function canonicalRevisionDiffJson(value: unknown): string {
	if (value === null || typeof value !== "object") return JSON.stringify(value ?? null)
	if (Array.isArray(value)) return `[${value.map(canonicalRevisionDiffJson).join(",")}]`
	const entries = Object.entries(value as Record<string, unknown>)
		.filter(([, entry]) => entry !== undefined)
		.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
	return `{${entries.map(([key, entry]) => `${JSON.stringify(key)}:${canonicalRevisionDiffJson(entry)}`).join(",")}}`
}

export const NotarizedDocumentScUploadStatusSchema = z
	.enum(["pending", "uploaded", "failed", "missing_pdf", "reupload_pending", "reupload_failed"])
	.nullable()

export const NotarizedDocumentsListQuerySchema = z.object({
	/** QS code, title or ENP name. */
	q: z.string().trim().max(200).optional(),
	enpUserId: z.string().trim().max(120).optional(),
	/** Manila calendar day bounds, `YYYY-MM-DD`. */
	from: z
		.string()
		.regex(/^\d{4}-\d{2}-\d{2}$/)
		.optional(),
	to: z
		.string()
		.regex(/^\d{4}-\d{2}-\d{2}$/)
		.optional(),
	page: z.coerce.number().int().min(1).default(1),
	limit: z.coerce.number().int().min(1).max(100).default(25),
})

export const NotarizedDocumentRowSchema = z.object({
	projectId: z.string(),
	title: z.string(),
	actType: z.string().nullable(),
	/** Display form `QS-XXXXX-XXXXX`. */
	currentCode: z.string(),
	originalCode: z.string(),
	enpName: z.string(),
	sealedAt: z.string(),
	revisedAt: z.string().nullable(),
	currentRevisionNumber: z.number().int(),
	enbEntryNumber: z.string().nullable(),
	scStatus: z.string().nullable(),
	scUploadStatus: NotarizedDocumentScUploadStatusSchema,
	/**
	 * T-015b: the current copy's act type or wording differs from the Supreme Court record of a
	 * synced act. The UI applies the badge precedence (failed > pending > differs > synced).
	 */
	scRecordDiffers: z.boolean().optional(),
})

export const NotarizedDocumentsListResultSchema = z.object({
	items: z.array(NotarizedDocumentRowSchema),
	total: z.number().int(),
	page: z.number().int(),
	limit: z.number().int(),
})

export const NotarizedDocumentVersionSchema = z.object({
	accessId: z.string(),
	code: z.string(),
	revisionNumber: z.number().int(),
	sha256: z.string(),
	sealedAt: z.string(),
	supersededAt: z.string().nullable(),
	supersededByCode: z.string().nullable(),
	/** Revisions only. Admin view. */
	reason: z.string().nullable(),
	/** Staff publisher (admin view only; parties see "Platform administrator"). */
	publishedBy: z.object({ name: z.string() }).nullable(),
	/** Original: ENP + platform seal. Revisions: whether the platform seal was applied. */
	platformSealed: z.boolean().nullable(),
	padesLevel: z.string().nullable(),
	verifyUrl: z.string(),
})

export const NotarizedRevisionDraftSummarySchema = z.object({
	revisionId: z.string(),
	revisionNumber: z.number().int(),
	draftVersion: z.number().int(),
	createdAt: z.string(),
	updatedAt: z.string(),
})

export const NotarizedDocumentDetailSchema = z.object({
	projectId: z.string(),
	title: z.string(),
	actType: z.string().nullable(),
	enpName: z.string(),
	enbEntryNumber: z.string().nullable(),
	notarialRegistryId: z.string().nullable(),
	notarizedAt: z.string(),
	currentCode: z.string(),
	originalCode: z.string(),
	currentRevisionNumber: z.number().int(),
	currentAccessId: z.string(),
	entryVoided: z.boolean(),
	/** Other projects sharing the package (pre-signed IEN); all are repointed on publish. */
	linkedProjectCount: z.number().int(),
	scStatus: z.string().nullable(),
	scUploadStatus: NotarizedDocumentScUploadStatusSchema,
	scUploadError: z.string().nullable(),
	/** T-015b: what differs from the Supreme Court record (act type / wording), or null. */
	scRecordDiffers: z
		.object({
			recordActType: z.string(),
			copyActType: z.string(),
			actTypeDiffers: z.boolean(),
			clauseCustom: z.boolean(),
		})
		.nullable()
		.optional(),
	versions: z.array(NotarizedDocumentVersionSchema),
	draft: NotarizedRevisionDraftSummarySchema.nullable(),
})

export const NotarizedRevisionPageSchema = z.object({
	page: z.number().int().min(1),
	visualWidth: z.number(),
	visualHeight: z.number(),
	rotation: z.number().int(),
	isCertificate: z.boolean(),
	/** Default card rectangle (top-left origin), null when the page has no seal card. */
	sealCardDefault: z
		.object({ x: z.number(), y: z.number(), width: z.number(), height: z.number() })
		.nullable(),
	sealCardMovable: z.boolean(),
})

export const RevisionAffiantSchema = z.object({
	index: z.number().int(),
	fullName: z.string(),
	idType: z.string(),
	idNumber: z.string(),
	issuedOn: z.string(),
	issuedPlace: z.string(),
})

export const RevisionWarningSchema = z.object({
	code: z.enum([
		"TEXT_OVERFLOW",
		"ENB_NAME_MISMATCH",
		"RECORD_MISMATCH",
		"CERTIFICATE_UNRENDERABLE",
		"CLAUSE_ACT_MISMATCH",
	]),
	message: z.string(),
	page: z.number().int().optional(),
	overlayId: z.string().optional(),
	affiantIndex: z.number().int().optional(),
	/** T-015b certificate field the warning is about. */
	fieldKey: z.string().optional(),
	record: z.string().optional(),
	recordValue: z.string().optional(),
	/**
	 * T-015b fit findings: true when publish refuses until the value changes (can't be printed);
	 * false for advisory findings (e.g. prints small). Absent on other warnings.
	 */
	blocking: z.boolean().optional(),
})

export const RevisionEditorStateSchema = z.object({
	revisionId: z.string(),
	projectId: z.string(),
	title: z.string(),
	revisionNumber: z.number().int(),
	draftVersion: z.number().int(),
	baseAccessId: z.string(),
	baseCode: z.string(),
	notarizedAt: z.string(),
	/** Snapshot values (the version being corrected). */
	affiants: z.array(RevisionAffiantSchema),
	/** Signer rows on the original sealed copy ("Restore original"); absent on older servers. */
	originalAffiants: z.array(RevisionAffiantSchema).optional(),
	/** Party names on the ENB entry, read-only (Q3: never edited automatically). */
	enbPartyNames: z.array(z.string()),
	pages: z.array(NotarizedRevisionPageSchema),
	overrides: RevisionOverridesSchema,
	/** The base version's effective seal-card positions and overlays (cumulative). */
	baseSealCards: z.record(z.string(), SealCardPositionSchema),
	baseTextOverlays: z.array(RevisionTextOverlaySchema),
	snapshotSource: z.enum(["seal", "backfill", "revision"]),
	snapshotCreatedAt: z.string(),
	fieldTextRendered: z.boolean(),
	/** True when ORG_SEAL_SOURCE is configured: the copy gets the platform seal. */
	platformSealConfigured: z.boolean(),
	/** The act is already at the Supreme Court; publish triggers a re-upload. */
	scReuploadExpected: z.boolean(),
	diff: RevisionDiffSchema,
	warnings: z.array(RevisionWarningSchema),
	originalVersionAccessId: z.string(),
	/** T-015b certificate details panel (null when the snapshot can't be read). */
	certificate: CertificateEditorStateSchema.nullable().optional(),
})

export const NotarizedRevisionSchema = z.object({
	revisionId: z.string(),
	projectId: z.string(),
	revisionNumber: z.number().int(),
	status: z.enum(["draft", "published", "discarded"]),
	draftVersion: z.number().int(),
})

export const SaveRevisionDraftInputSchema = z.object({
	revisionId: z.string().min(1),
	draftVersion: z.number().int().min(0),
	overrides: RevisionOverridesSchema,
})

export const SaveRevisionDraftResultSchema = z.object({
	draftVersion: z.number().int(),
	warnings: z.array(RevisionWarningSchema),
	diff: RevisionDiffSchema,
})

export const DiscardRevisionDraftInputSchema = z.object({
	revisionId: z.string().min(1),
	draftVersion: z.number().int().min(0),
})

export const PublishRevisionInputSchema = z.object({
	revisionId: z.string().min(1),
	draftVersion: z.number().int().min(0),
	reason: z.string().trim().min(REVISION_REASON_MIN).max(REVISION_REASON_MAX),
	expectedBaseAccessId: z.string().min(1),
	/** SHA-256 hex of `canonicalRevisionDiffJson(diff)` as shown in the confirm dialog. */
	confirmDiffHash: z.string().regex(/^[0-9a-f]{64}$/),
})

export const PublishRevisionResultSchema = z.object({
	accessId: z.string(),
	/** Display form `QS-XXXXX-XXXXX`. */
	verificationCode: z.string(),
	sha256: z.string(),
	revisionNumber: z.number().int(),
	platformSealed: z.boolean(),
	scReupload: z.boolean(),
	/** No stored verify-page password could be reused, so a new one was issued. */
	passwordRotated: z.boolean(),
})

export const RetryScReuploadResultSchema = z.object({
	started: z.boolean(),
	message: z.string(),
})

/** Error `data.code` values the editor maps to copy. */
export const NOTARIZED_REVISION_ERROR_CODES = [
	"DRAFT_STALE",
	"REVISION_BASE_STALE",
	"DIFF_CHANGED",
	"ENTRY_VOIDED",
	"TEXT_OVERFLOW",
	"UNSUPPORTED_CHARACTERS",
	"INVALID_VALUE",
	"ORIGINAL_UNAVAILABLE",
	"ORIGINAL_INTEGRITY",
	"REVISION_BUSY",
	"NOT_REVISABLE",
	"CERTIFICATE_UNRENDERABLE",
	"FIELD_LOCKED",
	"ACK_REQUIRED",
	"ENP_IDENTITY_CHANGE",
	"ACT_TYPE_NOT_ALLOWED",
	"CLAUSE_ACT_MISMATCH",
	"CLAUSE_TOKEN_MISSING",
	"CLAUSE_TOKEN_UNKNOWN",
] as const

export type NotarizedRevisionErrorCode = (typeof NOTARIZED_REVISION_ERROR_CODES)[number]
export type RevisionAffiantOverride = z.infer<typeof RevisionAffiantOverrideSchema>
export type SealCardPosition = z.infer<typeof SealCardPositionSchema>
export type RevisionTextOverlay = z.infer<typeof RevisionTextOverlaySchema>
export type RevisionOverrides = z.infer<typeof RevisionOverridesSchema>
export type RevisionOverridesInput = z.input<typeof RevisionOverridesSchema>
export type RevisionDiff = z.infer<typeof RevisionDiffSchema>
export type NotarizedDocumentsListQuery = z.infer<typeof NotarizedDocumentsListQuerySchema>
export type NotarizedDocumentRow = z.infer<typeof NotarizedDocumentRowSchema>
export type NotarizedDocumentsListResult = z.infer<typeof NotarizedDocumentsListResultSchema>
export type NotarizedDocumentVersion = z.infer<typeof NotarizedDocumentVersionSchema>
export type NotarizedDocumentDetail = z.infer<typeof NotarizedDocumentDetailSchema>
export type NotarizedRevisionPage = z.infer<typeof NotarizedRevisionPageSchema>
export type RevisionAffiant = z.infer<typeof RevisionAffiantSchema>
export type RevisionWarning = z.infer<typeof RevisionWarningSchema>
export type RevisionEditorState = z.infer<typeof RevisionEditorStateSchema>
export type NotarizedRevision = z.infer<typeof NotarizedRevisionSchema>
export type SaveRevisionDraftInput = z.infer<typeof SaveRevisionDraftInputSchema>
export type SaveRevisionDraftResult = z.infer<typeof SaveRevisionDraftResultSchema>
export type DiscardRevisionDraftInput = z.infer<typeof DiscardRevisionDraftInputSchema>
export type PublishRevisionInput = z.infer<typeof PublishRevisionInputSchema>
export type PublishRevisionResult = z.infer<typeof PublishRevisionResultSchema>
export type RetryScReuploadResult = z.infer<typeof RetryScReuploadResultSchema>
