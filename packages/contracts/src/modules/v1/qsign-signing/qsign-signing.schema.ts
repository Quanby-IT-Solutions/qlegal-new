import { z } from "zod"

import type { FieldRotation } from "@repo/qsign-contracts/field-geometry"

/** Same rotation union `@repo/qsign-contracts/field-geometry` places on a layout field. */
const FIELD_ROTATIONS = [0, 90, 180, 270] as const satisfies readonly FieldRotation[]

export const SigningFieldRoleSchema = z.enum(["principal", "witness", "notary"])
export const SigningFieldTypeSchema = z.enum(["signature", "initials", "date", "text"])
/** Server-owned field roles. Placement cannot move, resize, or delete these. */
export const SigningFieldPurposeSchema = z.enum(["notary_certificate_signature"])

export const QuicksignSigningScopeSchema = z.object({
	kind: z.literal("quicksign"),
	quicksignProjectId: z.string().trim().min(1),
})

export const MeetingSigningScopeSchema = z.object({
	kind: z.literal("meeting"),
	appointmentId: z.string().trim().min(1),
	documentFileObjectId: z.string().trim().min(1),
})

/** A placement target is one QuickSign project or one meeting document. */
export const SigningScopeSchema = z.discriminatedUnion("kind", [
	QuicksignSigningScopeSchema,
	MeetingSigningScopeSchema,
])

/**
 * Coordinates are PDF points. Page size is known only after the PDF is read, so
 * this schema checks shape. The placement service rejects off-page geometry
 * against that page.
 */
export const SigningFieldInputSchema = z.object({
	role: SigningFieldRoleSchema,
	type: SigningFieldTypeSchema,
	quicksignSignerId: z.string().trim().min(1).nullable().optional(),
	signerUserId: z.string().trim().min(1).nullable().optional(),
	label: z.string().trim().max(200).nullable().optional(),
	page: z.number().int().positive(),
	x: z.number().finite(),
	y: z.number().finite(),
	width: z.number().finite().positive(),
	height: z.number().finite().positive(),
	rotation: z.union([
		z.literal(FIELD_ROTATIONS[0]),
		z.literal(FIELD_ROTATIONS[1]),
		z.literal(FIELD_ROTATIONS[2]),
		z.literal(FIELD_ROTATIONS[3]),
	]),
})

export const ReplaceSigningFieldsSchema = z.object({
	scope: SigningScopeSchema,
	fields: z.array(SigningFieldInputSchema),
})

export const SigningFieldSchema = z.object({
	id: z.string(),
	role: SigningFieldRoleSchema,
	type: SigningFieldTypeSchema,
	quicksignSignerId: z.string().nullable(),
	signerUserId: z.string().nullable(),
	label: z.string().nullable(),
	page: z.number().int().positive(),
	x: z.number(),
	y: z.number(),
	width: z.number().positive(),
	height: z.number().positive(),
	rotation: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]),
	signed: z.boolean(),
	/** Ink of a signed field, for the ceremony overlay. Null until signed. */
	signatureValue: z.string().nullable().optional(),
	/**
	 * Null for hand-placed fields. `notary_certificate_signature` is the locked
	 * ink slot on the composed certificate page.
	 */
	purpose: SigningFieldPurposeSchema.nullable().optional(),
})

export const SigningDocumentSchema = z.object({
	scope: SigningScopeSchema,
	fileObjectId: z.string(),
	url: z.string().url(),
	expiresInSeconds: z.number().int().positive(),
})

export const ReplaceSigningFieldsResultSchema = z.object({
	fields: z.array(SigningFieldSchema),
	plotCompletedAt: z.string().datetime().nullable(),
	/** Meeting documents: true when the ENP must confirm these fields before signing opens. */
	fieldsConfirmationRequired: z.boolean().optional(),
})

/** Who is placing fields: the document's ENP, or that ENP's assigned secretary. */
export const FieldPlacementActorSchema = z.enum(["enp", "secretary"])

const PlacementPersonSchema = z.object({
	userId: z.string(),
	name: z.string().nullable(),
})

/**
 * Field placement state for one signing document, for the placement editor, the
 * pre-session Plot entry points and the signer gate.
 */
export const FieldPlacementStatusSchema = z.object({
	/** True when the caller may place or change signer fields right now. */
	canPlace: z.boolean(),
	/** The caller's placement role, or null for a signer (read-only). */
	actor: FieldPlacementActorSchema.nullable(),
	/** Why `canPlace` is false, in words for the user. */
	blockedReason: z.string().nullable(),
	/** A field is signed: placement is locked for everyone. */
	locked: z.boolean(),
	/** Appointment status for a meeting document; null for a QuickSign project. */
	appointmentStatus: z.string().nullable(),
	/** Hand-placed signer fields (the locked notary certificate field is not counted). */
	fieldCount: z.number().int().nonnegative(),
	/** The ENP must confirm secretary-placed fields before signing opens. */
	confirmationRequired: z.boolean(),
	secretaryEditedAt: z.string().datetime().nullable(),
	secretaryEditedBy: PlacementPersonSchema.nullable(),
	confirmedAt: z.string().datetime().nullable(),
	confirmedBy: PlacementPersonSchema.nullable(),
})

/**
 * QUA-630. A part of the notarial frame (header, seal card, "Page X of N") that was left
 * off an uploaded page, and why. The frame always stamps over whatever the page drew, so the
 * only reason left is a page too small to hold it (the QUA-567 rule), reported here to the
 * ENP in the preview, at plot, and at Complete.
 */
export const FrameSkipSchema = z.object({
	/** 1-based page number in the package, as the backdrop shows it. */
	pageNumber: z.number().int().positive(),
	/** `ctcStamp`: the RON-236 "CERTIFIED TRUE COPY" stamp on a Certified True Copy's copied page. */
	part: z.enum(["header", "footer", "page", "ctcStamp"]),
	code: z.enum(["PAGE_TOO_SMALL"]),
	/** Short machine-oriented reason, for logs and audit. */
	reason: z.string(),
	/** One sentence the ENP can read, e.g. "Page 3: The seal card was left off because ...". */
	message: z.string(),
})

/**
 * Placement backdrop: the original pages with the notarial certificate page
 * appended, exactly as sealing will append it. Source pages are copied without
 * scaling or translation, so field coordinates need no conversion. Only the
 * first `contentPageCount` pages may carry fields, unless `certificateFieldable`.
 */
export const NotarialBackdropSchema = z.object({
	scope: SigningScopeSchema,
	pdfBase64: z.string().min(1),
	pageCount: z.number().int().positive(),
	contentPageCount: z.number().int().positive(),
	/**
	 * Contract Affecting Land: the certificate pages take fields too, plotted by
	 * the ENP like any page. Absent for every other act.
	 */
	certificateFieldable: z.boolean().optional(),
	/**
	 * Text fields the ENP needs on the certificate page (the clause's empty pages
	 * and parcels blanks), placed for them, and filled before the seal.
	 */
	certificateTextFieldsRequired: z.number().int().nonnegative().optional(),
	/**
	 * Contract Affecting Land: this open placed the certificate's blank text fields or the
	 * principals' and witnesses' margin signatures for the ENP, so a field list read before it is stale.
	 */
	certificateFieldsPlaced: z.boolean().optional(),
	/** Frame parts left off a page in this preview. Empty when every page got its frame. */
	frameSkips: z.array(FrameSkipSchema).default([]),
})

/**
 * QUA-492. SignerFlow submits `assentVersionId` (the id the assent slot
 * accepted). Upstream qsign names that same value `assentPresentationId` on
 * `CompleteDocumentSignatureRequestSchema`. Zod would strip `assentVersionId`
 * there, so this QLegal contract keeps `assentVersionId` and handlers store
 * it on `signing_audit_events.assent_version_id` for `assent_accepted`.
 * `assentPresentationId` is not a field here and is stripped.
 */
export const CompleteQsignSignatureRequestSchema = z.object({
	assentVersionId: z.string().trim().min(1).optional(),
	mfaCode: z.string().trim().min(1).optional(),
	p12Base64: z.string().min(1).optional(),
	passphrase: z.string().min(1).optional(),
})

export const CompleteSigningSchema = CompleteQsignSignatureRequestSchema.extend({
	scope: SigningScopeSchema,
	clientTimezone: z.string().trim().min(1).max(120).optional(),
})

/**
 * QUA-666. The ceremony records consent when the signer accepts it, before any
 * field is signed. A second accept returns the original row and does not write again.
 */
export const AcceptSigningAssentSchema = z.object({
	scope: SigningScopeSchema,
	assentVersionId: z.string().trim().min(1),
	clientTimezone: z.string().trim().min(1).max(120).optional(),
})

export const AcceptSigningAssentResultSchema = z.object({
	acceptedAt: z.string().datetime(),
	assentVersionId: z.string().min(1),
	role: SigningFieldRoleSchema,
	alreadyRecorded: z.boolean(),
})

/** Same cap `@repo/qsign-contracts/signature-value` uses for a drawn image. */
const MAX_SIGNATURE_VALUE_LENGTH = 200_000

export const SignSigningFieldSchema = z.object({
	scope: SigningScopeSchema,
	fieldId: z.string().trim().min(1),
	signatureType: z.enum(["drawn", "typed", "uploaded", "default"]),
	signatureValue: z.string().min(1).max(MAX_SIGNATURE_VALUE_LENGTH),
	clientTimezone: z.string().trim().min(1).max(120).optional(),
	/**
	 * The mark came from the signer's saved signature ("Save for next time"). Only
	 * recorded on the audit as `fromSaved: true`; signatureType "default" implies it.
	 */
	fromSaved: z.boolean().optional(),
})

/**
 * A signer turns their own placed mark during the ceremony, in 90° steps (AD4).
 *
 * The box stays where the initiator placed it; only what is drawn inside it
 * turns — in the ceremony preview and in the merged PDF alike. The notary's
 * locked certificate slot is not rotatable.
 */
export const RotateSigningFieldSchema = z.object({
	scope: SigningScopeSchema,
	fieldId: z.string().trim().min(1),
	rotation: z.union([
		z.literal(FIELD_ROTATIONS[0]),
		z.literal(FIELD_ROTATIONS[1]),
		z.literal(FIELD_ROTATIONS[2]),
		z.literal(FIELD_ROTATIONS[3]),
	]),
})

/**
 * Sign every unsigned field the caller owns on the document with one mark.
 * One assent and, when the account requires it, one email code cover the batch.
 */
export const SignAllSigningFieldsSchema = z.object({
	scope: SigningScopeSchema,
	signatureType: z.enum(["drawn", "typed", "uploaded", "default"]),
	signatureValue: z.string().min(1).max(MAX_SIGNATURE_VALUE_LENGTH),
	assentVersionId: z.string().trim().min(1),
	mfaCode: z.string().trim().min(1).optional(),
	clientTimezone: z.string().trim().min(1).max(120).optional(),
	/** Same as {@link SignSigningFieldSchema}'s `fromSaved`. */
	fromSaved: z.boolean().optional(),
})

export const SignAllSigningFieldsResultSchema = z.object({
	batchId: z.string().min(1).nullable(),
	signedFieldIds: z.array(z.string()),
	alreadySignedFieldIds: z.array(z.string()),
	fields: z.array(SigningFieldSchema),
})

/**
 * Sign one field. When it is the caller's first signature (or first initials),
 * the same mark also fills each of their other unsigned fields of that type.
 * The ENP's first signature also fills their notary certificate field.
 */
export const AutoFillSigningFieldsSchema = SignSigningFieldSchema

export const AutoFillSigningFieldsResultSchema = z.object({
	/** Shared by every field this one mark landed on. Null when only `fieldId` was signed. */
	batchId: z.string().min(1).nullable(),
	/** `fieldId` first, then each field the mark filled. */
	signedFieldIds: z.array(z.string()).min(1),
	fields: z.array(SigningFieldSchema),
})

/** Clear the caller's mark from one of their fields so they can sign it again. */
export const ClearSigningFieldSchema = z.object({
	scope: SigningScopeSchema,
	fieldId: z.string().trim().min(1),
})

export const DeclineSigningSchema = z.object({
	scope: SigningScopeSchema,
	reason: z.string().trim().min(1).max(2_000),
})

export const CompleteSigningResultSchema = z.object({
	signedAt: z.string().datetime(),
	role: SigningFieldRoleSchema,
	assentVersionId: z.string().min(1),
	/** Set for the ENP's seal: the frame parts the sealed package went out without. */
	frameSkips: z.array(FrameSkipSchema).default([]),
})

export const DeclineSigningResultSchema = z.object({
	declined: z.literal(true),
})

/** Error `data` the web detects with `isStepUp`. */
export const QsignStepUpErrorDataSchema = z.object({
	code: z.literal("STEP_UP_REQUIRED"),
	stepUp: z.literal(true),
})

/** Error `data` when the ENP completes before every other signer. */
export const NotarySignsLastErrorDataSchema = z.object({
	code: z.literal("NOTARY_SIGNS_LAST"),
	otherSignersPending: z.literal(true),
})

/** Error `data` when a signer acts before it is their turn in the signing order. */
export const NotYourTurnErrorDataSchema = z.object({
	code: z.literal("NOT_YOUR_TURN"),
	/** Display names of the signers whose turn it is. Never empty. */
	waitingFor: z.array(z.string().min(1)).min(1),
})

/** Shown to non-notary signers while the meeting's notary is not connected. */
export const NOTARY_NOT_PRESENT_MESSAGE = "Waiting for the notary to join before signing."

/**
 * Error `data` when a non-notary signer acts on a remote meeting document while the
 * meeting's ENP is not connected to the session.
 */
export const NotaryNotPresentErrorDataSchema = z.object({
	code: z.literal("NOTARY_NOT_PRESENT"),
})

/** Which saved mark: a full signature or initials. */
export const SavedSignatureKindSchema = z.enum(["signature", "initials"])

/** How the saved mark was made. "default" is not stored: it means "used the saved one". */
export const SavedSignatureTypeSchema = z.enum(["drawn", "typed", "uploaded"])

/** The caller's saved mark, decrypted for them only. */
export const SavedSignatureSchema = z.object({
	kind: SavedSignatureKindSchema,
	signatureType: SavedSignatureTypeSchema,
	/** Image data URL (drawn/uploaded) or the typed text. */
	value: z.string().min(1),
	updatedAt: z.string(),
})

/**
 * Both of the caller's saved marks. Each is null when nothing is saved, or when the
 * stored value cannot be read (for example the encryption key changed).
 */
export const SavedSignaturesSchema = z.object({
	signature: SavedSignatureSchema.nullable(),
	initials: SavedSignatureSchema.nullable(),
})

export const SaveSavedSignatureSchema = z.object({
	kind: SavedSignatureKindSchema,
	signatureType: SavedSignatureTypeSchema,
	value: z.string().min(1).max(MAX_SIGNATURE_VALUE_LENGTH),
})

/** Omit `kind` to clear both the saved signature and the saved initials. */
export const DeleteSavedSignatureSchema = z.object({
	kind: SavedSignatureKindSchema.optional(),
})

export const DeleteSavedSignatureResultSchema = z.object({
	deleted: z.number().int().nonnegative(),
})

/**
 * Correcting a mistyped signer address (QUA-711). The slot is kept and the
 * previous recipient revoked; the HTTP procedure that takes this is FEAT-006.
 * The reply never carries the raw invite secret — only whether one was issued.
 */
export const ReassignSignerEmailSchema = z.object({
	quicksignProjectId: z.string().min(1),
	recipientId: z.string().min(1),
	newEmail: z.string().trim().toLowerCase().min(3).max(254),
	reason: z.string().trim().max(500).optional(),
})

export const ReassignSignerEmailResultSchema = z.object({
	recipientId: z.string(),
	oldEmail: z.string(),
	newEmail: z.string(),
	accessGeneration: z.number().int().positive(),
	/**
	 * The corrected signer's fresh invite link, returned once to the ENP (or their
	 * assigned secretary) who made the correction. It carries the new invite
	 * secret, so it is never logged and never sent to anyone else on the roster.
	 */
	inviteUrl: z.string(),
	/**
	 * Whether both notices reached the mail transport (QUA-715). False means the
	 * correction still stands — access is revoked either way — but the ENP should
	 * pass the link on themselves or retry.
	 */
	noticesSent: z.boolean(),
})

export type SigningScope = z.infer<typeof SigningScopeSchema>
export type SigningFieldInput = z.infer<typeof SigningFieldInputSchema>
export type SigningField = z.infer<typeof SigningFieldSchema>
export type CompleteQsignSignatureRequest = z.infer<typeof CompleteQsignSignatureRequestSchema>
export type CompleteSigningInput = z.infer<typeof CompleteSigningSchema>
export type AcceptSigningAssentInput = z.infer<typeof AcceptSigningAssentSchema>
export type AcceptSigningAssentResult = z.infer<typeof AcceptSigningAssentResultSchema>
export type SignAllSigningFieldsInput = z.infer<typeof SignAllSigningFieldsSchema>
export type SignAllSigningFieldsResult = z.infer<typeof SignAllSigningFieldsResultSchema>
export type SignSigningFieldInput = z.infer<typeof SignSigningFieldSchema>
export type AutoFillSigningFieldsInput = z.infer<typeof AutoFillSigningFieldsSchema>
export type AutoFillSigningFieldsResult = z.infer<typeof AutoFillSigningFieldsResultSchema>
export type ClearSigningFieldInput = z.infer<typeof ClearSigningFieldSchema>
export type RotateSigningFieldInput = z.infer<typeof RotateSigningFieldSchema>
export type DeclineSigningInput = z.infer<typeof DeclineSigningSchema>
export type FrameSkip = z.infer<typeof FrameSkipSchema>
export type NotarialBackdrop = z.infer<typeof NotarialBackdropSchema>

export type FieldPlacementActor = z.infer<typeof FieldPlacementActorSchema>
export type FieldPlacementStatus = z.infer<typeof FieldPlacementStatusSchema>
export type SavedSignatureKind = z.infer<typeof SavedSignatureKindSchema>
export type SavedSignatureType = z.infer<typeof SavedSignatureTypeSchema>
export type SavedSignature = z.infer<typeof SavedSignatureSchema>
export type SavedSignatures = z.infer<typeof SavedSignaturesSchema>
export type SaveSavedSignatureInput = z.infer<typeof SaveSavedSignatureSchema>
export type DeleteSavedSignatureInput = z.infer<typeof DeleteSavedSignatureSchema>
export type DeleteSavedSignatureResult = z.infer<typeof DeleteSavedSignatureResultSchema>
export type ReassignSignerEmailInput = z.infer<typeof ReassignSignerEmailSchema>
export type ReassignSignerEmailResult = z.infer<typeof ReassignSignerEmailResultSchema>
