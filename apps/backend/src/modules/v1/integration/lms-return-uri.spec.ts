import { resolveLmsReturnUri } from "./lms-return-uri"

describe("resolveLmsReturnUri", () => {
	it("uses the Notario LMS return URI for Notario platform users", () => {
		expect(
			resolveLmsReturnUri({
				platformId: "notarioph",
				qlegalReturnUri: "https://merged-qlegal.quanbyit.com/sso/callback",
				notarioReturnUri: "https://merged-notarioph.quanbyit.com/sso/callback",
				fallbackPublicAppUrl: "https://merged-qlegal.quanbyit.com",
			})
		).toBe("https://merged-notarioph.quanbyit.com/sso/callback")
	})

	it("keeps the QLegal LMS return URI for QLegal platform users", () => {
		expect(
			resolveLmsReturnUri({
				platformId: "qlegal",
				qlegalReturnUri: "https://merged-qlegal.quanbyit.com/sso/callback",
				notarioReturnUri: "https://merged-notarioph.quanbyit.com/sso/callback",
				fallbackPublicAppUrl: "https://merged-qlegal.quanbyit.com",
			})
		).toBe("https://merged-qlegal.quanbyit.com/sso/callback")
	})

	it("does not reuse the QLegal override for Notario when the Notario URI is unset", () => {
		expect(
			resolveLmsReturnUri({
				platformId: "notarioph",
				qlegalReturnUri: "https://merged-qlegal.quanbyit.com/sso/callback",
				notarioReturnUri: undefined,
				fallbackPublicAppUrl: "https://merged-notarioph.quanbyit.com",
			})
		).toBe("https://merged-notarioph.quanbyit.com/sso/callback")
	})
})
