import { readFileSync } from "node:fs"
import { join } from "node:path"

import { applyTokenCreditAgainstDebt, TOKEN_SIGNUP_BONUS } from "./lib/token-purchase"

describe("profile KYC and signup bonus invariants", () => {
	it("removes profile KYC charge APIs and exposes the idempotent signup bonus", () => {
		const source = readFileSync(join(__dirname, "tokens.service.ts"), "utf8")
		expect(source).not.toMatch(/async chargeKycToken\(/)
		expect(source).not.toMatch(/async chargeEnpBootstrapKycToken\(/)
		expect(source).not.toMatch(/async assertMinimumAvailableTokens\(/)
		expect(source).toMatch(/async ensurePersonalSignupBonus\(/)
	})

	it("does not charge KYC from onboarding or HyperVerge webhook completion", () => {
		const onboarding = readFileSync(join(__dirname, "../onboarding/onboarding.service.ts"), "utf8")
		const webhook = readFileSync(
			join(__dirname, "../onboarding/hyperverge-webhook.service.ts"),
			"utf8"
		)

		expect(onboarding).not.toMatch(/chargeKycToken/)
		expect(onboarding).not.toMatch(/assertMinimumAvailableTokens/)
		expect(webhook).not.toMatch(/chargeKycToken/)
	})

	it("grants three Qredits and repays debt before available balance", () => {
		expect(TOKEN_SIGNUP_BONUS).toBe(3)
		expect(
			applyTokenCreditAgainstDebt({
				availableTokens: 0,
				tokenDebt: 1,
				creditTokens: TOKEN_SIGNUP_BONUS,
			})
		).toEqual({
			tokenDebt: 0,
			availableTokens: 2,
			debtRepaid: 1,
			creditedToBalance: 2,
		})
		expect(
			applyTokenCreditAgainstDebt({
				availableTokens: 0,
				tokenDebt: 0,
				creditTokens: TOKEN_SIGNUP_BONUS,
			})
		).toEqual({
			tokenDebt: 0,
			availableTokens: 3,
			debtRepaid: 0,
			creditedToBalance: 3,
		})
	})
})
