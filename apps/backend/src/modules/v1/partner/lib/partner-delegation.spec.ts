import { createHmac } from "node:crypto"

import { isDelegatedRouteAllowed, signSessionCookieValue } from "./partner-delegation"

describe("isDelegatedRouteAllowed", () => {
	it.each([
		["POST", "/api/v1/document-review-requests"],
		["POST", "/api/v1/document-review-requests/abc/accept-quote"],
		["POST", "/api/v1/files/for-notary"],
		["POST", "/api/v1/files/for-open-upload"],
		["GET", "/api/v1/files/file-1"],
		["POST", "/api/v1/quicksign/p1/send"],
		["GET", "/api/v1/appointments/a1"],
		["GET", "/api/v1/wallet/enp"],
		["GET", "/api/v1/profile/me"],
		["GET", "/api/v1/registry/acts"],
	])("allows %s %s", (method, path) => {
		expect(isDelegatedRouteAllowed(method, path)).toBe(true)
	})

	it.each([
		["GET", "/api/v1/admin/users"],
		["POST", "/api/v1/auth/sign-in/email"],
		["GET", "/api/v1/partner-connect/links"],
		["POST", "/api/v1/partner-connect/approve"],
		["POST", "/api/v1/partner/oauth/token"],
		["DELETE", "/api/v1/files/file-1"],
		["POST", "/api/v1/files"],
		["PUT", "/api/v1/profile/me"],
		["POST", "/api/v1/registry/finalize-session-draft"],
		["POST", "/api/v1/email/mfa/verify"],
		["GET", "/api/v2/document-review-requests"],
		["GET", "/api/v1/document-review-requests/../admin/users"],
		["GET", "/other"],
		// A partner must never mint client upload location records with arbitrary coordinates.
		["POST", "/api/v1/upload-location/verify"],
		["GET", "/api/v1/upload-location/verify"],
		["PUT", "/api/v1/upload-location/verify"],
		["POST", "/api/v1/upload-location"],
		["POST", "/api/v1/sessions/../upload-location/verify"],
		["POST", "/api/v1/document-review-requests/../upload-location/verify"],
	])("denies %s %s", (method, path) => {
		expect(isDelegatedRouteAllowed(method, path)).toBe(false)
	})
})

describe("signSessionCookieValue", () => {
	it("matches the better-call signed cookie format", () => {
		const token = "session-token-value"
		const secret = "test-secret"
		const signature = createHmac("sha256", secret).update(token).digest("base64")

		const value = signSessionCookieValue(token, secret)

		expect(decodeURIComponent(value)).toBe(`${token}.${signature}`)
		expect(signature).toHaveLength(44)
		expect(signature.endsWith("=")).toBe(true)
	})
})
