import { Logger } from "@nestjs/common"

import { DoconchainRateLimitedError } from "./doconchain-rate-limited-error"
import {
	DOCONCHAIN_ACCOUNT_MESSAGE,
	DOCONCHAIN_BUSY_MESSAGE,
	DOCONCHAIN_GENERIC_MESSAGE,
	doconchainUserMessage,
} from "./doconchain-user-message"
import { DoconchainEmailInForeignOrganizationError } from "./is-doconchain-existing-org-email-error"

describe("doconchainUserMessage", () => {
	beforeAll(() => Logger.overrideLogger(false))

	it("hides the generate/token 401 dump behind an account message", () => {
		const raw =
			'Could not obtain DOCONCHAIN token for configured emails. Last failure: luketest02@yopmail.com: 401 {"message":"E_UNAUTHORIZED_ACCESS: Unauthorized access"} Set DOCONCHAIN_API_TOKEN as a fallback when DocOnChain /generate/token is unavailable'
		expect(doconchainUserMessage(new Error(raw), "test")).toBe(DOCONCHAIN_ACCOUNT_MESSAGE)
	})

	it("turns throttles into the busy message", () => {
		expect(doconchainUserMessage(new DoconchainRateLimitedError(30), "test")).toMatch(/30 seconds/)
		expect(
			doconchainUserMessage(
				new Error(
					"DC create project 429: DocOnChain rate limit (retry after 60s). Wait before trying again."
				),
				"test"
			)
		).toBe(DOCONCHAIN_BUSY_MESSAGE)
	})

	it("hides other technical DocOnChain failures", () => {
		for (const raw of [
			"DC move member failed (500): Internal Server Error",
			'DC create project 400: {"message":"bad"}',
			"DC organization members HTTP 502: <html>Bad gateway</html>",
			"fetch failed",
			"",
		]) {
			expect(doconchainUserMessage(new Error(raw), "test")).toBe(DOCONCHAIN_GENERIC_MESSAGE)
		}
	})

	it("keeps messages the user can act on", () => {
		for (const raw of [
			"Signing requires a PDF. Upload a PDF file, or use a different format only for local viewing.",
			"ENP roll number and NPN commission number are required on the profile before notarizing. Update Profile → Commission details so the seal QR can link to commission status.",
		]) {
			expect(doconchainUserMessage(new Error(raw), "test")).toBe(raw)
		}
		const foreign = new DoconchainEmailInForeignOrganizationError("x@yopmail.com")
		expect(doconchainUserMessage(foreign, "test")).toBe(foreign.message)
	})

	it("never shows the vendor name to the user", () => {
		const outputs = [
			DOCONCHAIN_BUSY_MESSAGE,
			DOCONCHAIN_ACCOUNT_MESSAGE,
			DOCONCHAIN_GENERIC_MESSAGE,
			doconchainUserMessage(new DoconchainRateLimitedError(30), "test"),
			doconchainUserMessage(new DoconchainEmailInForeignOrganizationError("x@yopmail.com"), "test"),
			doconchainUserMessage(new Error("Signature fields were already sent in DocOnChain."), "test"),
			doconchainUserMessage(new Error("Could not create DocOnChain project"), "test"),
		]
		for (const message of outputs) {
			expect(message).not.toMatch(/doc ?on ?chain/i)
		}
		expect(
			doconchainUserMessage(new Error("Signature fields were already sent in DocOnChain."), "test")
		).toBe("Signature fields were already sent in the signing service.")
	})
})
