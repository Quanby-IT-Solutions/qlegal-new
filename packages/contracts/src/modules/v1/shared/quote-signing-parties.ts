import { z } from "zod"

/** Most signers the ENP can list on one document when sending a quote. */
export const QUOTE_SIGNING_PARTIES_MAX = 20

/**
 * One signer the ENP lists on a document when sending a quote.
 *
 * The client enters signers at upload; the ENP can correct, add or remove them on the
 * Send quote page. `sourcePartyIndex` points at the client's party this row came from
 * so its stored details (name parts, signing facts, capacity) are kept. A new signer
 * the ENP added has no source.
 */
export const QuoteSigningPartyInputSchema = z.object({
	sourcePartyIndex: z.number().int().min(0).nullable().optional(),
	name: z.string().trim().min(1, "Enter the signer's full name.").max(255),
	email: z.string().trim().max(255).nullable().optional(),
	/** Added signers only. The uploader (first row) is always the principal. */
	role: z.enum(["client", "witness"]).optional(),
})

export type QuoteSigningPartyInput = z.infer<typeof QuoteSigningPartyInputSchema>

export const QuoteSigningPartiesSchema = z
	.array(QuoteSigningPartyInputSchema)
	.min(1, "Add at least one signer.")
	.max(QUOTE_SIGNING_PARTIES_MAX)
