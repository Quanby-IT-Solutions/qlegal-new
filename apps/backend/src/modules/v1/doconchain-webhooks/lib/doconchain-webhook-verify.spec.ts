import { createHmac } from "node:crypto"

import {
	mapDoconchainEventToQuicksignStatus,
	parseDoconchainWebhookPayload,
	readSignatureHeader,
	shouldFetchNotarizedFromWebhook,
	verifyDoconchainWebhookSignature,
} from "./doconchain-webhook-verify"

describe("verifyDoconchainWebhookSignature", () => {
	const secret = "test-webhook-secret"
	const body = Buffer.from(
		JSON.stringify({
			id: "evt_a4c7721ee0674e95b05aeef65284fe7c",
			type: "project.completed",
			api_version: "2026-09-01",
			created_at: "2026-09-14T06:21:21.005Z",
			data: {
				project: {
					uuid: "uGY2C63M7FS9mjq",
					status: "completed",
					completed_at: "2026-09-14T06:19:53.000Z",
				},
			},
		}),
		"utf8"
	)
	const timestamp = "1789366881"

	it("accepts body HMAC when mode=body", () => {
		const hex = createHmac("sha256", secret).update(body).digest("hex")
		expect(
			verifyDoconchainWebhookSignature({
				secret,
				rawBody: body,
				signatureHeader: `sha256=${hex}`,
				timestampHeader: timestamp,
				mode: "body",
				nowSeconds: Number(timestamp),
			})
		).toBe(true)
	})

	it("accepts timestamp.body HMAC when mode=timestamp_dot_body", () => {
		const hex = createHmac("sha256", secret)
			.update(`${timestamp}.${body.toString("utf8")}`)
			.digest("hex")
		expect(
			verifyDoconchainWebhookSignature({
				secret,
				rawBody: body,
				signatureHeader: `sha256=${hex}`,
				timestampHeader: timestamp,
				mode: "timestamp_dot_body",
				nowSeconds: Number(timestamp),
			})
		).toBe(true)
	})

	it("rejects wrong signature", () => {
		expect(
			verifyDoconchainWebhookSignature({
				secret,
				rawBody: body,
				signatureHeader: "sha256=deadbeef",
				timestampHeader: timestamp,
				mode: "auto",
				nowSeconds: Number(timestamp),
			})
		).toBe(false)
	})

	it("accepts a base64 body digest", () => {
		const b64 = createHmac("sha256", secret).update(body).digest("base64")
		expect(verifyDoconchainWebhookSignature({ secret, rawBody: body, signatureHeader: b64 })).toBe(
			true
		)
	})

	it("rejects skewed timestamp for timestamp_dot_body", () => {
		const hex = createHmac("sha256", secret)
			.update(`${timestamp}.${body.toString("utf8")}`)
			.digest("hex")
		expect(
			verifyDoconchainWebhookSignature({
				secret,
				rawBody: body,
				signatureHeader: `sha256=${hex}`,
				timestampHeader: timestamp,
				mode: "timestamp_dot_body",
				nowSeconds: Number(timestamp) + 10_000,
				maxSkewSeconds: 300,
			})
		).toBe(false)
	})
})

describe("readSignatureHeader", () => {
	it("prefers the configured header name", () => {
		expect(
			readSignatureHeader({ "X-Custom-Sig": "a", "x-doconchain-signature": "b" }, "x-custom-sig")
		).toBe("a")
	})

	it("falls back to common signature header names", () => {
		expect(readSignatureHeader({ "X-Webhook-Signature": "abc" }, "x-doconchain-signature")).toBe(
			"abc"
		)
		expect(readSignatureHeader({ "x-other": "abc" })).toBeUndefined()
	})
})

describe("parseDoconchainWebhookPayload", () => {
	it("parses the captured project.completed payload", () => {
		const parsed = parseDoconchainWebhookPayload({
			id: "evt_a4c7721ee0674e95b05aeef65284fe7c",
			type: "project.completed",
			api_version: "2026-09-01",
			created_at: "2026-09-14T06:21:21.005Z",
			data: {
				project: {
					uuid: "uGY2C63M7FS9mjq",
					status: "completed",
					completed_at: "2026-09-14T06:19:53.000Z",
				},
			},
		})
		expect(parsed).toEqual({
			eventId: "evt_a4c7721ee0674e95b05aeef65284fe7c",
			eventType: "project.completed",
			apiVersion: "2026-09-01",
			createdAt: "2026-09-14T06:21:21.005Z",
			projectUuid: "uGY2C63M7FS9mjq",
			projectStatus: "completed",
			completedAt: "2026-09-14T06:19:53.000Z",
			validatedAt: null,
		})
	})

	it("parses validated_at when present", () => {
		const parsed = parseDoconchainWebhookPayload({
			id: "evt_2",
			type: "project.validated",
			data: {
				project: {
					uuid: "uGY2C63M7FS9mjq",
					status: "validated",
					validated_at: "2026-09-14T06:20:00.000Z",
				},
			},
		})
		expect(parsed.validatedAt).toBe("2026-09-14T06:20:00.000Z")
		expect(shouldFetchNotarizedFromWebhook(parsed)).toBe(true)
	})

	it("throws when project uuid is missing", () => {
		expect(() =>
			parseDoconchainWebhookPayload({
				id: "evt_1",
				type: "project.completed",
				data: { project: { status: "completed" } },
			})
		).toThrow(/uuid/i)
	})
})

describe("shouldFetchNotarizedFromWebhook", () => {
	it("fetches on completed or when validated_at is set", () => {
		expect(
			shouldFetchNotarizedFromWebhook({
				eventType: "project.completed",
				projectStatus: "completed",
				completedAt: "2026-09-14T06:19:53.000Z",
				validatedAt: null,
			})
		).toBe(true)
		expect(
			shouldFetchNotarizedFromWebhook({
				eventType: "project.validated",
				projectStatus: "validated",
				completedAt: null,
				validatedAt: "2026-09-14T06:20:00.000Z",
			})
		).toBe(true)
		expect(
			shouldFetchNotarizedFromWebhook({
				eventType: "project.signed",
				projectStatus: "signed",
				completedAt: null,
				validatedAt: null,
			})
		).toBe(false)
	})
})

describe("mapDoconchainEventToQuicksignStatus", () => {
	it("maps completed without demoting completed", () => {
		expect(
			mapDoconchainEventToQuicksignStatus({
				eventType: "project.completed",
				projectStatus: "completed",
				currentStatus: "pending_signatures",
			})
		).toBe("completed")
		expect(
			mapDoconchainEventToQuicksignStatus({
				eventType: "project.signed",
				projectStatus: "signed",
				currentStatus: "completed",
			})
		).toBeNull()
	})

	it("maps signed to partially_signed", () => {
		expect(
			mapDoconchainEventToQuicksignStatus({
				eventType: "project.signed",
				projectStatus: "signed",
				currentStatus: "pending_signatures",
			})
		).toBe("partially_signed")
	})

	it("does not change local status for validated", () => {
		expect(
			mapDoconchainEventToQuicksignStatus({
				eventType: "project.validated",
				projectStatus: "validated",
				currentStatus: "pending_signatures",
			})
		).toBeNull()
	})
})
