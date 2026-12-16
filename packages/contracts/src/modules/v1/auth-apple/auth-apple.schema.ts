import { z } from "zod"

/**
 * Sign in with Apple, second leg. The iOS app signs in with an identity token, which gives the
 * server no Apple refresh token. Apple's one-time `authorizationCode` (single use, 5 minutes) is
 * sent right afterwards so the server can obtain and keep that token, which account deletion
 * must revoke (App Store Guideline 5.1.1(v)).
 */
export const AppleAuthorizationInputSchema = z.object({
	/** Never logged, echoed or stored by the server. */
	authorizationCode: z.string().trim().min(1).max(2048),
})

export type AppleAuthorizationInput = z.infer<typeof AppleAuthorizationInputSchema>
