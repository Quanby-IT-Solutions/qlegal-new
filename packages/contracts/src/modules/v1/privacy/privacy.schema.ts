import { z } from "zod"

/**
 * Data-subject requests the mobile app files for the signed-in user (RA 10173).
 *
 * Only account deletion is exposed: it is the one request the app makes. Every request acts
 * on the caller's own data, so no input names a user.
 */

export const DataSubjectRequestInputSchema = z.object({
	/** A resubmission under the same key returns the original receipt. */
	idempotencyKey: z.string().min(1).max(128).optional(),
})

export const DataSubjectReceiptSchema = z.object({
	/** A short, opaque reference the user can quote to support. */
	reference: z.string().min(1),
	submittedAt: z.string().datetime(),
	/**
	 * What is kept regardless, in plain words: notarized documents already issued stay valid,
	 * and the notarial record is retained because the law requires it.
	 */
	retentionNotice: z.string().nullable().optional(),
})

export type DataSubjectRequestInput = z.infer<typeof DataSubjectRequestInputSchema>
export type DataSubjectReceipt = z.infer<typeof DataSubjectReceiptSchema>
