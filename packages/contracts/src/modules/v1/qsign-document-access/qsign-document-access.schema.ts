import { z } from "zod"

import {
	DeclaredVerifierIdentitySchema,
	DocumentRevisionInfoSchema,
	DocumentVerificationChannelEnum,
	VerifierIdentityInputSchema,
} from "./qsign-document-verification.schema.js"

/**
 * Shapes for the in-house document access gate and verification page
 * (`/verify/document/{code}`), served by plain HTTP routes under
 * `/api/v1/document-access/{code}`. Every read below needs the bearer token
 * from {@link DocumentAccessUnlockResultSchema}, or an authorized session.
 */

/** `POST /document-access/{code}/unlock` body. */
export const DocumentAccessUnlockInputSchema = z.object({
	password: z.string().trim().min(1).max(128),
	/** The same "Verify Your Identity" form as the email-code route (email required here too). */
	identity: VerifierIdentityInputSchema,
	/** The Tier 1 session, so the password step joins the same verification trail session. */
	verificationSessionId: z.string().max(40).optional(),
	/** How the verifier reached the page (trail label). */
	verificationChannel: DocumentVerificationChannelEnum.optional(),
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
	/** T-015 corrected-copy chain (no reason; parties read it from History). */
	revision: DocumentRevisionInfoSchema.nullable().optional(),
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
	/** Identity declared on the verify page before the password or email code, when any. */
	identity: DeclaredVerifierIdentitySchema.nullable().optional(),
	/** Verification session (`V-YYYYMMDD-XXXXX`) the access belongs to, when known. */
	verificationSessionId: z.string().nullable().optional(),
	/** T-015: extra line for an entry, e.g. the reason a corrected copy was issued. */
	detail: z.string().nullable().optional(),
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
