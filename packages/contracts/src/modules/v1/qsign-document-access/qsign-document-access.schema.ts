import { z } from "zod"

/**
 * Shapes for the in-house document access gate and verification page
 * (`/verify/document/{code}`), served by plain HTTP routes under
 * `/api/v1/document-access/{code}`. Every read below needs the bearer token
 * from {@link DocumentAccessUnlockResultSchema}, or an authorized session.
 */

/** `POST /document-access/{code}/unlock` body. */
export const DocumentAccessUnlockInputSchema = z.object({
	password: z.string().trim().min(1).max(128),
})

export const DocumentAccessUnlockResultSchema = z.object({
	/** Send as `Authorization: Bearer {token}` on every read. */
	token: z.string(),
	expiresAt: z.string(),
	/** Display form, `QS-XXXXX-XXXXX`. */
	verificationCode: z.string(),
})

/** `GET /document-access/{code}`: public, reveals only that the code exists. */
export const DocumentAccessLookupResultSchema = z.object({
	verificationCode: z.string(),
	exists: z.literal(true),
	passwordRequired: z.literal(true),
})

export const DocumentAccessSignerRoleEnum = z.enum(["principal", "witness", "enp"])

export const DocumentAccessUserSchema = z.object({
	name: z.string(),
	email: z.string().nullable(),
	role: DocumentAccessSignerRoleEnum,
	signed: z.boolean(),
	signedAt: z.string().nullable(),
	/** ENP only: roll and commission, when on file. */
	rollNumber: z.string().nullable().optional(),
	commissionNumber: z.string().nullable().optional(),
})

/** `GET /document-access/{code}/summary`. */
export const DocumentAccessSummarySchema = z.object({
	verificationCode: z.string(),
	title: z.string(),
	status: z.literal("sealed"),
	sealedAt: z.string(),
	/** SHA-256 hex of the sealed package as published at seal time. */
	sha256: z.string(),
	notary: z.object({
		name: z.string(),
		rollNumber: z.string().nullable(),
		commissionNumber: z.string().nullable(),
	}),
	enbEntryNumber: z.string().nullable(),
	verifyUrl: z.string(),
	signerCount: z.number().int().nonnegative(),
	accessExpiresAt: z.string().nullable(),
})

/** `GET /document-access/{code}/integrity`: server re-hash of the stored file. */
export const DocumentAccessIntegritySchema = z.object({
	sha256: z.string(),
	storedSha256: z.string(),
	matches: z.boolean(),
	checkedAt: z.string(),
	byteLength: z.number().int().nonnegative(),
})

export const DocumentAccessHistoryKindEnum = z.enum(["signing", "access"])

export const DocumentAccessHistoryEntrySchema = z.object({
	id: z.string(),
	kind: DocumentAccessHistoryKindEnum,
	/** Machine action, e.g. `field_signed`, `sealed`, `opened`, `password_failed`. */
	action: z.string(),
	/** Human label for the action. */
	label: z.string(),
	actor: z.object({
		kind: z.enum(["user", "guest", "system"]),
		name: z.string().nullable(),
		email: z.string().nullable(),
		role: z.string().nullable(),
	}),
	channel: z.string().nullable(),
	ipAddress: z.string().nullable(),
	userAgent: z.string().nullable(),
	location: z.string().nullable(),
	at: z.string(),
})

/** `GET /document-access/{code}/history`: signing ceremony plus every access, newest first. */
export const DocumentAccessHistorySchema = z.object({
	entries: z.array(DocumentAccessHistoryEntrySchema),
})

/** `GET /document-access/{code}/users`. */
export const DocumentAccessUsersSchema = z.object({
	users: z.array(DocumentAccessUserSchema),
})

export type DocumentAccessUnlockInput = z.infer<typeof DocumentAccessUnlockInputSchema>
export type DocumentAccessUnlockResult = z.infer<typeof DocumentAccessUnlockResultSchema>
export type DocumentAccessLookupResult = z.infer<typeof DocumentAccessLookupResultSchema>
export type DocumentAccessUser = z.infer<typeof DocumentAccessUserSchema>
export type DocumentAccessSummary = z.infer<typeof DocumentAccessSummarySchema>
export type DocumentAccessIntegrity = z.infer<typeof DocumentAccessIntegritySchema>
export type DocumentAccessHistoryEntry = z.infer<typeof DocumentAccessHistoryEntrySchema>
export type DocumentAccessHistory = z.infer<typeof DocumentAccessHistorySchema>
export type DocumentAccessUsers = z.infer<typeof DocumentAccessUsersSchema>
