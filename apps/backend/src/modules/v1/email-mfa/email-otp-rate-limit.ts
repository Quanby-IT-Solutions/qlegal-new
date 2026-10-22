type EmailOtpRateLimiter = {
	check: (
		key: string,
		params: {
			limit: number
			windowMs: number
			message: string
			failClosed: boolean
		}
	) => Promise<void>
}

const EMAIL_OTP_LIMIT = {
	windowMs: 15 * 60 * 1000,
	message: "Too many verification attempts. Try again later.",
} as const

export async function enforceEmailOtpVerificationRateLimit(
	rateLimit: EmailOtpRateLimiter,
	input: { userId: string; sessionId: string; ip: string }
): Promise<void> {
	await rateLimit.check(`auth-otp:user:${input.userId}:session:${input.sessionId}`, {
		limit: 5,
		...EMAIL_OTP_LIMIT,
		failClosed: true,
	})

	await rateLimit.check(`auth-otp:ip:${input.ip}`, {
		limit: 30,
		...EMAIL_OTP_LIMIT,
		failClosed: true,
	})
}
