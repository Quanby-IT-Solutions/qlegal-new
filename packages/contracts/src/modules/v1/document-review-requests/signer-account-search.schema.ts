import { z } from "zod"

/**
 * QUA-762: signer email lookup on the client and ENP upload forms.
 *
 * Returns only what the form needs to autofill a signer card: the account email and
 * its structured legal-name parts. Empty parts are left out, and a display name is
 * never split to invent parts.
 */
export const SIGNER_ACCOUNT_SEARCH_MIN_LENGTH = 3
export const SIGNER_ACCOUNT_SEARCH_MAX_RESULTS = 8

export const SearchSignerAccountsSchema = z.object({
	query: z.string().trim().min(SIGNER_ACCOUNT_SEARCH_MIN_LENGTH).max(254),
})

export const SignerAccountMatchSchema = z.object({
	email: z.string(),
	firstName: z.string().optional(),
	middleName: z.string().optional(),
	lastName: z.string().optional(),
	suffix: z.string().optional(),
})

export const SearchSignerAccountsResponseSchema = z.object({
	accounts: z.array(SignerAccountMatchSchema).max(SIGNER_ACCOUNT_SEARCH_MAX_RESULTS),
})

export type SearchSignerAccounts = z.infer<typeof SearchSignerAccountsSchema>
export type SignerAccountMatch = z.infer<typeof SignerAccountMatchSchema>
export type SearchSignerAccountsResponse = z.infer<typeof SearchSignerAccountsResponseSchema>
