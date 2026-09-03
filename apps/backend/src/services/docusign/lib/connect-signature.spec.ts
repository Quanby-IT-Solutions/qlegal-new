import { createHmac } from "node:crypto"

import { collectDocusignSignatures, isValidDocusignConnectSignature } from "./connect-signature"

const SECRET = "connect-secret-value"
const body = Buffer.from('{"event":"recipient-completed","data":{"envelopeId":"abc"}}', "utf8")
const sign = (secret: string, raw: Buffer) =>
	createHmac("sha256", secret).update(raw).digest("base64")

describe("collectDocusignSignatures", () => {
	it("collects every numbered signature header, in order", () => {
		expect(
			collectDocusignSignatures({
				"x-docusign-signature-2": "second",
				"x-docusign-signature-1": "first",
				"content-type": "application/json",
			})
		).toEqual(["first", "second"])
	})

	it("is case-insensitive, since header casing is not guaranteed", () => {
		expect(collectDocusignSignatures({ "X-DocuSign-Signature-1": "sig" })).toEqual(["sig"])
	})

	it("takes the first value when a header arrives as an array", () => {
		expect(collectDocusignSignatures({ "x-docusign-signature-1": ["sig", "other"] })).toEqual([
			"sig",
		])
	})

	it("ignores blank values and unrelated headers", () => {
		expect(
			collectDocusignSignatures({
				"x-docusign-signature-1": "   ",
				"x-qlegal-payment-signature": "nope",
			})
		).toEqual([])
	})
})

describe("isValidDocusignConnectSignature", () => {
	it("accepts a correctly signed delivery", () => {
		expect(
			isValidDocusignConnectSignature({
				secret: SECRET,
				rawBody: body,
				headers: { "x-docusign-signature-1": sign(SECRET, body) },
			})
		).toBe(true)
	})

	it("accepts when a LATER header matches, so secret rotation does not drop events", () => {
		// DocuSign signs with every active secret; ours may not be the first.
		expect(
			isValidDocusignConnectSignature({
				secret: SECRET,
				rawBody: body,
				headers: {
					"x-docusign-signature-1": sign("an-older-secret", body),
					"x-docusign-signature-2": sign(SECRET, body),
				},
			})
		).toBe(true)
	})

	it("rejects a forged signature", () => {
		expect(
			isValidDocusignConnectSignature({
				secret: SECRET,
				rawBody: body,
				headers: { "x-docusign-signature-1": sign("wrong-secret", body) },
			})
		).toBe(false)
	})

	it("rejects when the body was altered after signing", () => {
		const signature = sign(SECRET, body)
		const tampered = Buffer.from(body.toString("utf8").replace("abc", "xyz"), "utf8")
		expect(
			isValidDocusignConnectSignature({
				secret: SECRET,
				rawBody: tampered,
				headers: { "x-docusign-signature-1": signature },
			})
		).toBe(false)
	})

	it("rejects a signature of a different length without throwing", () => {
		// timingSafeEqual throws on mismatched lengths; the guard must catch it.
		expect(() =>
			isValidDocusignConnectSignature({
				secret: SECRET,
				rawBody: body,
				headers: { "x-docusign-signature-1": "short" },
			})
		).not.toThrow()
		expect(
			isValidDocusignConnectSignature({
				secret: SECRET,
				rawBody: body,
				headers: { "x-docusign-signature-1": "short" },
			})
		).toBe(false)
	})

	it("rejects a hex digest — DocuSign signs base64", () => {
		const hex = createHmac("sha256", SECRET).update(body).digest("hex")
		expect(
			isValidDocusignConnectSignature({
				secret: SECRET,
				rawBody: body,
				headers: { "x-docusign-signature-1": hex },
			})
		).toBe(false)
	})

	it("rejects when no signature header is present at all", () => {
		expect(
			isValidDocusignConnectSignature({ secret: SECRET, rawBody: body, headers: {} })
		).toBe(false)
	})

	it("rejects when the secret is unset, rather than accepting everything", () => {
		expect(
			isValidDocusignConnectSignature({
				secret: "",
				rawBody: body,
				headers: { "x-docusign-signature-1": sign(SECRET, body) },
			})
		).toBe(false)
	})

	it("rejects an empty body", () => {
		expect(
			isValidDocusignConnectSignature({
				secret: SECRET,
				rawBody: Buffer.alloc(0),
				headers: { "x-docusign-signature-1": "anything" },
			})
		).toBe(false)
	})
})
