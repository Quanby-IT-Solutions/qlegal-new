import { z } from "zod"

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

export type RequestEmailMfaOtpResult = z.infer<typeof RequestEmailMfaOtpResultSchema>
export type EmailMfaStatus = z.infer<typeof EmailMfaStatusSchema>
export type VerifyEmailMfaOtpInput = z.infer<typeof VerifyEmailMfaOtpInputSchema>
export type VerifyEmailMfaOtpResult = z.infer<typeof VerifyEmailMfaOtpResultSchema>
export type EmailMfaPreference = z.infer<typeof EmailMfaPreferenceSchema>
export type SetEmailMfaPreferenceInput = z.infer<typeof SetEmailMfaPreferenceSchema>
