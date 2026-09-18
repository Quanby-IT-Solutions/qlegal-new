import { createHmac } from "node:crypto"
import { UnauthorizedException } from "@nestjs/common"
import stringify from "fast-json-stable-stringify"

import {
	assertHypervergeWebhookSignature,
	HV_LEGACY_SIGNATURE_HEADER_DEFAULT,
	HV_OFFICIAL_SIGNATURE_HEADER,
	verifyOfficialHvSignature,
	verifyRawBodyHmacSignature,
} from "./verify-hyperverge-webhook-signature"

const SECRET = "test-webhook-secret"

const samplePayload = {
	appId: "app-1",
	transactionId: "TXN_ABC",
	applicationStatus: "auto_approved",
	eventType: "FINISH_TRANSACTION_WEBHOOK",
	eventVersion: "1.0.0",
	eventTime: "2026-09-18T00:00:00.000Z",
	eventId: "evt-1",
}

function officialSig(payload: typeof samplePayload, secret = SECRET): string {
	const signedPayload = `${payload.transactionId}_${stringify(payload)}`
	return createHmac("sha256", secret).update(signedPayload, "utf8").digest("hex")
}

function legacySig(rawBody: Buffer, secret = SECRET): string {
	return createHmac("sha256", secret).update(rawBody).digest("hex")
}

describe("verifyOfficialHvSignature", () => {
	it("accepts a matching HyperVerge canonical signature", () => {
		const signature = officialSig(samplePayload)
		expect(
			verifyOfficialHvSignature({
				secret: SECRET,
				transactionId: samplePayload.transactionId,
				payload: samplePayload,
				signature,
			})
		).toBe(true)
	})

	it("rejects tampered payload or wrong secret", () => {
		const signature = officialSig(samplePayload)
		expect(
			verifyOfficialHvSignature({
				secret: SECRET,
				transactionId: samplePayload.transactionId,
				payload: { ...samplePayload, applicationStatus: "auto_declined" },
				signature,
			})
		).toBe(false)
		expect(
			verifyOfficialHvSignature({
				secret: "other-secret",
				transactionId: samplePayload.transactionId,
				payload: samplePayload,
				signature,
			})
		).toBe(false)
	})
})

describe("verifyRawBodyHmacSignature", () => {
	it("accepts hex HMAC of the raw body", () => {
		const rawBody = Buffer.from(JSON.stringify(samplePayload), "utf8")
		const signature = legacySig(rawBody)
		expect(verifyRawBodyHmacSignature({ secret: SECRET, rawBody, signature })).toBe(true)
	})

	it("rejects wrong secret", () => {
		const rawBody = Buffer.from(JSON.stringify(samplePayload), "utf8")
		const signature = legacySig(rawBody)
		expect(
			verifyRawBodyHmacSignature({ secret: "other-secret", rawBody, signature })
		).toBe(false)
	})
})

describe("assertHypervergeWebhookSignature", () => {
	const rawBody = Buffer.from(JSON.stringify(samplePayload), "utf8")

	it("accepts official x-hv-signature without a legacy header", () => {
		expect(() =>
			assertHypervergeWebhookSignature({
				headers: { [HV_OFFICIAL_SIGNATURE_HEADER]: officialSig(samplePayload) },
				rawBody,
				payload: samplePayload,
				secret: SECRET,
			})
		).not.toThrow()
	})

	it("accepts legacy raw-body HMAC header", () => {
		expect(() =>
			assertHypervergeWebhookSignature({
				headers: { [HV_LEGACY_SIGNATURE_HEADER_DEFAULT]: legacySig(rawBody) },
				rawBody,
				payload: samplePayload,
				secret: SECRET,
			})
		).not.toThrow()
	})

	it("rejects when both signature headers are missing", () => {
		expect(() =>
			assertHypervergeWebhookSignature({
				headers: {},
				rawBody,
				payload: samplePayload,
				secret: SECRET,
			})
		).toThrow(UnauthorizedException)
	})

	it("rejects invalid signatures", () => {
		expect(() =>
			assertHypervergeWebhookSignature({
				headers: { [HV_OFFICIAL_SIGNATURE_HEADER]: "00".repeat(32) },
				rawBody,
				payload: samplePayload,
				secret: SECRET,
			})
		).toThrow(UnauthorizedException)
	})
})
