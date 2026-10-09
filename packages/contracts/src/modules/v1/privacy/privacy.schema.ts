import { z } from "zod"

/**
 * Data-subject rights and per-purpose consent (BEN-3, SEC-12, FR-SET-04, RA 10173).
 *
 * The client already models all of this and has been refusing for want of routes — see
 * `WN-058`. `DataRightReceipt.fromJson` returns null for a blank reference, so a receipt
 * without one cannot be displayed; the schema therefore makes `reference` non-empty rather
 * than optional.
 */

export const LawfulBasisEnum = z.enum([
	"consent",
	"contract",
	"legal_obligation",
	"legitimate_interest",
])

export const ConsentRecordSchema = z.object({
	purpose: z.string().min(1),
	/** The wording agreed to. A consent to a notice nobody can identify is not auditable. */
	noticeVersion: z.string().min(1),
	lawfulBasis: LawfulBasisEnum,
	agreedAt: z.string().datetime(),
	withdrawnAt: z.string().datetime().nullable(),
	/**
	 * Whether it may lawfully be withdrawn **right now**.
	 *
	 * Server-decided, always. Whether a consent can be withdrawn depends on whether a
	 * notarization is in progress and on the lawful basis, neither of which the client
	 * knows — and a client that guessed would offer a control that fails.
	 */
	isWithdrawable: z.boolean(),
	/** Why not, when it is not. Present only when `isWithdrawable` is false. */
	blockedReason: z.string().nullable().optional(),
})

export const WithdrawConsentInputSchema = z.object({
	purpose: z.string().min(1),
	idempotencyKey: z.string().min(1).max(128).optional(),
})

export const DataSubjectRequestInputSchema = z.object({
	idempotencyKey: z.string().min(1).max(128).optional(),
})

/**
 * A receipt.
 *
 * `reference` is `.min(1)` on purpose: "we got it" with nothing to quote is an animation,
 * not a receipt, and the client refuses to render one without it.
 */
export const DataSubjectReceiptSchema = z.object({
	reference: z.string().min(1),
	submittedAt: z.string().datetime(),
	/**
	 * What is kept regardless, in plain words.
	 *
	 * A deletion request that implies everything disappears is a promise the platform
	 * cannot keep: notarized documents already issued stay valid, and the notarial record
	 * is retained because the law requires it.
	 */
	retentionNotice: z.string().nullable().optional(),
})

export type ConsentRecord = z.infer<typeof ConsentRecordSchema>
export type DataSubjectReceipt = z.infer<typeof DataSubjectReceiptSchema>
