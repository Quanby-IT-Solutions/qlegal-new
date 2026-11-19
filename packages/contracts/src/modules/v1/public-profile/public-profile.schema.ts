import { z } from "zod"

/**
 * The public page of one ENP or lawyer (`/u/{userId}`), readable without an account.
 *
 * **An allow-list, not a view of a row.** Every key below was chosen on purpose and the output
 * object is `.strict()`, so a field added to the service without being added here is rejected
 * instead of being served to the whole internet. What is deliberately absent:
 *
 * - email, phone, home or office address, TIN, bank or GCash details, file ids, KYC state;
 * - the commission number (the validity date and status are public; the number lives on the
 *   verify page);
 * - any fee (`directoryBaseFeePhp` is not read for this page);
 * - ratings (nothing is stored);
 * - invite tokens, sub-org ids, firm membership.
 */
export const PUBLIC_PROFILE_ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/

/**
 * The single message every "no page" outcome carries: unknown id, malformed id, deleted account,
 * firm ENP, course not completed, offers nothing. Nothing about the reason is ever stated.
 */
export const PUBLIC_PROFILE_NOT_FOUND_MESSAGE = "This page isn't available."

/**
 * Deliberately loose: a malformed id must answer exactly like an unknown one (not found), not with
 * a 400 that tells a prober which ids are well-formed. The handler validates the pattern.
 */
export const GetPublicProfileInputSchema = z.object({
	id: z.string(),
})

export const PublicProfileSchema = z
	.object({
		id: z.string(),
		/** `Atty. {first} {last}`: never `users.name`, never an email. */
		displayName: z.string(),
		/** Decided on the server. Anything that is not explicitly `enp` is a lawyer. */
		kind: z.enum(["enp", "lawyer"]),
		/** The public photo route or an `https://` URL only; null when there is none. */
		photoUrl: z.string().nullable(),
		city: z.string().nullable(),
		bionote: z.string().nullable(),
		/** A lawyer never offers notarization. */
		offers: z
			.object({
				notarization: z.boolean(),
				consultation: z.boolean(),
			})
			.strict(),
		/** ENP only: the validity date. Status is implied `active`; the number is never sent. */
		commission: z.object({ validUntil: z.string() }).strict().nullable(),
		/** Boolean only: no last-seen time. */
		isOnline: z.boolean(),
	})
	.strict()

/**
 * The "Online now" badge, read on its own so a page left open can poll one boolean instead of the
 * whole profile. The same key discipline: nothing but `isOnline`, no last-seen time.
 */
export const PublicProfileOnlineSchema = z.object({ isOnline: z.boolean() }).strict()

export type GetPublicProfileInput = z.infer<typeof GetPublicProfileInputSchema>
export type PublicProfile = z.infer<typeof PublicProfileSchema>
export type PublicProfileOnline = z.infer<typeof PublicProfileOnlineSchema>
