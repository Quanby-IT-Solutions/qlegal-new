import { z } from "zod"

/**
 * Payload for requesting an MFA OTP.
 *
 * `resend` marks an explicit, user-initiated resend. Without it a request that finds an active
 * unconsumed code reuses that code's window and sends no new email (so repeated logins do not
 * spam the user). With it, a fresh code is generated and sent once the cooldown has elapsed.
 */
export const RequestEmailMfaOtpInputSchema = z
	.object({
		resend: z.boolean().optional(),
	})
	.optional()

export const RequestEmailMfaOtpResultSchema = z.object({
	expiresAt: z.string(),
	resendAvailableAt: z.string(),
})

export const EmailMfaStatusSchema = z.object({
	/**
	 * Whether the user has MFA enabled in Settings → Security.
	 * When `false`, clients must not challenge — treat the session as MFA-clear.
	 */
	enabled: z.boolean(),
	/** When `enabled` is true: `true` means this session already passed MFA for this login. */
	mfaVerified: z.boolean(),
	expiresAt: z.string().nullable(),
	resendAvailableAt: z.string().nullable(),
	/**
	 * T-008 review M4: `true` when this account (by its DB role, never the client) may open only
	 * the Operations Admin allow-list of `/admin` pages. The web proxy enforces it per request.
	 */
	adminAllowList: z.boolean().optional(),
})

export const VerifyEmailMfaOtpInputSchema = z.object({
	otp: z.string().regex(/^\d{6}$/),
})

export const VerifyEmailMfaOtpResultSchema = z.object({
	ok: z.literal(true),
})

/** Current user's email MFA preference. */
export const EmailMfaPreferenceSchema = z.object({
	enabled: z.boolean(),
})

/** Payload to toggle the current user's email MFA preference. */
export const SetEmailMfaPreferenceSchema = z.object({
	enabled: z.boolean(),
})

export type RequestEmailMfaOtpInput = z.infer<typeof RequestEmailMfaOtpInputSchema>
export type RequestEmailMfaOtpResult = z.infer<typeof RequestEmailMfaOtpResultSchema>
export type EmailMfaStatus = z.infer<typeof EmailMfaStatusSchema>
export type VerifyEmailMfaOtpInput = z.infer<typeof VerifyEmailMfaOtpInputSchema>
export type VerifyEmailMfaOtpResult = z.infer<typeof VerifyEmailMfaOtpResultSchema>
export type EmailMfaPreference = z.infer<typeof EmailMfaPreferenceSchema>
export type SetEmailMfaPreferenceInput = z.infer<typeof SetEmailMfaPreferenceSchema>
