import { enforceEmailOtpVerificationRateLimit } from "./email-otp-rate-limit"

describe("enforceEmailOtpVerificationRateLimit", () => {
	it("limits both the authenticated session and source IP", async () => {
		const check = jest.fn().mockResolvedValue(undefined)

		await enforceEmailOtpVerificationRateLimit(
			{ check },
			{ userId: "user-1", sessionId: "session-1", ip: "203.0.113.10" }
		)

		expect(check).toHaveBeenNthCalledWith(1, "auth-otp:user:user-1:session:session-1", {
			limit: 5,
			windowMs: 15 * 60 * 1000,
			message: "Too many verification attempts. Try again later.",
			failClosed: true,
		})
		expect(check).toHaveBeenNthCalledWith(2, "auth-otp:ip:203.0.113.10", {
			limit: 30,
			windowMs: 15 * 60 * 1000,
			message: "Too many verification attempts. Try again later.",
			failClosed: true,
		})
	})

	it("stops before the IP check when the session limit is exceeded", async () => {
		const check = jest.fn().mockRejectedValue(new Error("limited"))

		await expect(
			enforceEmailOtpVerificationRateLimit(
				{ check },
				{ userId: "user-1", sessionId: "session-1", ip: "203.0.113.10" }
			)
		).rejects.toThrow("limited")
		expect(check).toHaveBeenCalledTimes(1)
	})
})
