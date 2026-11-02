import { readFileSync } from "node:fs"
import { join } from "node:path"

import { applyTokenCreditAgainstDebt, TOKEN_SIGNUP_BONUS } from "./lib/token-purchase"

describe("TokensService Profile KYC / signup bonus invariants", () => {
	it("no longer defines Profile KYC charge APIs", () => {
		const source = readFileSync(join(__dirname, "tokens.service.ts"), "utf8")
		expect(source).not.toMatch(/async chargeKycToken\(/)
		expect(source).not.toMatch(/async chargeEnpBootstrapKycToken\(/)
		expect(source).not.toMatch(/async assertMinimumAvailableTokens\(/)
		expect(source).toMatch(/async ensurePersonalSignupBonus\(/)
	})

	it("postpaid ENPs forfeit the signup bonus instead of receiving it", () => {
		const source = readFileSync(join(__dirname, "tokens.service.ts"), "utf8")
		const method = source.slice(
			source.indexOf("async ensurePersonalSignupBonus("),
			source.indexOf("private async isPostpaidEnp(")
		)
		expect(method).toMatch(
			/if \(await this\.isPostpaidEnp\(userId\)\) \{\s*return this\.forfeitSignupBonusForPostpaid\(/
		)
		expect(method.indexOf("isPostpaidEnp")).toBeLessThan(
			method.indexOf("atomicCreditTokenWalletAgainstDebt")
		)
		expect(source).toMatch(/entryType: "signup_bonus_forfeit"/)
	})

	it("signup bonus is 3 and credits repay debt before available balance", () => {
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
