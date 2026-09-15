/// <reference types="jest" />
import { createHmac } from "node:crypto"

import {
	readHeader,
	verifyDoconchainWebhookSignature,
} from "./doconchain-webhook-verify"

/* Local ambient fallbacks for IDE TS when Jest globals aren't loaded yet. */
declare function describe(name: string, fn: () => void): void
declare function it(name: string, fn: () => void): void
declare function expect(actual: unknown): {
	toBe(expected: unknown): void
}

describe("doconchain-webhook-verify", () => {
	const secret = "test-webhook-secret"
	const rawBody = Buffer.from('{"id":"evt_1","type":"project.completed"}', "utf8")

	function hmac(message: string | Buffer): string {
		return createHmac("sha256", secret).update(message).digest("hex")
	}

	describe("readHeader", () => {
		it("matches case-insensitively", () => {
			expect(readHeader({ "X-Doconchain-Signature": "abc" }, "x-doconchain-signature")).toBe(
				"abc"
			)
		})

		it("reads first array value", () => {
			expect(readHeader({ "x-doconchain-signature": ["a", "b"] }, "x-doconchain-signature")).toBe(
				"a"
			)
		})
	})

	describe("verifyDoconchainWebhookSignature", () => {
		it("accepts body HMAC in body mode", () => {
			const sig = hmac(rawBody)
			expect(
				verifyDoconchainWebhookSignature({
					rawBody,
					providedSignature: sig,
					secret,
					mode: "body",
				})
			).toBe(true)
		})

		it("accepts sha256= prefix", () => {
			const sig = hmac(rawBody)
			expect(
				verifyDoconchainWebhookSignature({
					rawBody,
					providedSignature: `sha256=${sig}`,
					secret,
					mode: "body",
				})
			).toBe(true)
		})

		it("rejects wrong body HMAC", () => {
			expect(
				verifyDoconchainWebhookSignature({
					rawBody,
					providedSignature: hmac("other"),
					secret,
					mode: "body",
				})
			).toBe(false)
		})

		it("accepts timestamp.dot.body HMAC", () => {
			const ts = "1710000000"
			const sig = hmac(`${ts}.${rawBody.toString("utf8")}`)
			expect(
				verifyDoconchainWebhookSignature({
					rawBody,
					providedSignature: sig,
					secret,
					mode: "timestamp_dot_body",
					timestamp: ts,
				})
			).toBe(true)
		})

		it("rejects timestamp mode without timestamp", () => {
			const sig = hmac(rawBody)
			expect(
				verifyDoconchainWebhookSignature({
					rawBody,
					providedSignature: sig,
					secret,
					mode: "timestamp_dot_body",
				})
			).toBe(false)
		})

		it("auto accepts either body or timestamp.dot.body", () => {
			const ts = "1710000000"
			const bodySig = hmac(rawBody)
			const tsSig = hmac(`${ts}.${rawBody.toString("utf8")}`)
			expect(
				verifyDoconchainWebhookSignature({
					rawBody,
					providedSignature: bodySig,
					secret,
					mode: "auto",
					timestamp: ts,
				})
			).toBe(true)
			expect(
				verifyDoconchainWebhookSignature({
					rawBody,
					providedSignature: tsSig,
					secret,
					mode: "auto",
					timestamp: ts,
				})
			).toBe(true)
		})

		it("rejects empty secret or signature", () => {
			expect(
				verifyDoconchainWebhookSignature({
					rawBody,
					providedSignature: hmac(rawBody),
					secret: "",
					mode: "body",
				})
			).toBe(false)
			expect(
				verifyDoconchainWebhookSignature({
					rawBody,
					providedSignature: "",
					secret,
					mode: "body",
				})
			).toBe(false)
		})
	})
})
