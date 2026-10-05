import { createHmac } from "node:crypto"

import { canonicalizeJson, signEsnappedRequest } from "./esnapped-signing"

describe("canonicalizeJson", () => {
	it("matches the e-Snapped docs worked example", () => {
		const body = {
			name: "Service Fee",
			referenceId: "SVC-001",
			amount: 1500.0,
			category: "Services",
		}
		expect(canonicalizeJson(body)).toBe(
			'{"amount":1500,"category":"Services","name":"Service Fee","referenceId":"SVC-001"}'
		)
	})

	it("sorts nested keys, keeps array order, drops undefined, normalizes numbers", () => {
		expect(
			canonicalizeJson({
				b: [{ z: 1.5, a: 2.1 }, { y: null }],
				a: { d: undefined, c: 80.0 },
			})
		).toBe('{"a":{"c":80},"b":[{"a":2.1,"z":1.5},{"y":null}]}')
	})
})

describe("signEsnappedRequest", () => {
	const secret = "test-secret"
	const timestamp = "2026-09-04T03:46:44.814Z"

	function expected(canonical: string) {
		return createHmac("sha256", secret).update(canonical, "utf8").digest("base64")
	}

	it("signs METHOD\\nPATH\\nBODY\\nTIMESTAMP with standard base64", () => {
		const body =
			'{"amount":1500,"category":"Services","name":"Service Fee","referenceId":"SVC-001"}'
		const sig = signEsnappedRequest({
			method: "post",
			path: "/api/v1/products",
			body,
			timestamp,
			secret,
		})
		expect(sig).toBe(expected(`POST\n/api/v1/products\n${body}\n${timestamp}`))
		expect(sig).toMatch(/^[A-Za-z0-9+/]+=*$/)
	})

	it("signs an empty body and strips the query string", () => {
		const sig = signEsnappedRequest({
			method: "GET",
			path: "/api/v1/products?page=0",
			body: "",
			timestamp,
			secret,
		})
		expect(sig).toBe(expected(`GET\n/api/v1/products\n\n${timestamp}`))
	})
})
