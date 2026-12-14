import { NotFoundException } from "@nestjs/common"
import type { Request, Response } from "express"

import { HypervergeWebhookController } from "./hyperverge-webhook.controller"

jest.mock("./hyperverge-webhook.service", () => ({
	HypervergeWebhookService: class HypervergeWebhookService {},
}))

jest.mock("./hyperbot-kyc-forward", () => ({
	scheduleHyperbotKycForward: jest.fn(),
	scheduleHyperbotForwardForDecision: jest.fn(),
}))

describe("HypervergeWebhookController", () => {
	const payload = {
		transactionId: "hv-1",
		applicationStatus: "auto_declined",
		eventType: "FINISH_TRANSACTION_WEBHOOK",
	}
	const webhook = {
		assertValidSignature: jest.fn(),
		handleVerifiedJsonPayload: jest.fn().mockResolvedValue({}),
	}
	const controller = new HypervergeWebhookController(webhook as never)

	function request(): Request {
		return {
			rawBody: Buffer.from(JSON.stringify(payload), "utf8"),
			headers: { "x-hv-signature": "sig" },
		} as unknown as Request
	}

	function response(): Response & { status: jest.Mock; send: jest.Mock } {
		const res = {
			status: jest.fn(),
			send: jest.fn(),
		}
		res.status.mockReturnValue(res)
		return res as Response & { status: jest.Mock; send: jest.Mock }
	}

	beforeEach(() => {
		jest.clearAllMocks()
		webhook.handleVerifiedJsonPayload.mockResolvedValue({})
	})

	it("hands the verified payload to the service, then returns 204", async () => {
		const res = response()
		await controller.receive(request(), res)
		expect(webhook.assertValidSignature).toHaveBeenCalled()
		expect(webhook.handleVerifiedJsonPayload).toHaveBeenCalledWith(payload, {
			deferSideEffects: true,
		})
		expect(res.status).toHaveBeenCalledWith(204)
		expect(res.send).toHaveBeenCalled()
	})

	it("leaves the Hyper Bot forward to the service, so a webhook is never sent twice", async () => {
		const forward = require("./hyperbot-kyc-forward") as {
			scheduleHyperbotKycForward: jest.Mock
			scheduleHyperbotForwardForDecision: jest.Mock
		}
		await controller.receive(request(), response())
		expect(forward.scheduleHyperbotKycForward).not.toHaveBeenCalled()
		expect(forward.scheduleHyperbotForwardForDecision).not.toHaveBeenCalled()
	})

	it("does not reply 204 when Notario rejects the webhook", async () => {
		webhook.handleVerifiedJsonPayload.mockRejectedValue(
			new NotFoundException("Unknown transaction")
		)
		const res = response()
		await expect(controller.receive(request(), res)).rejects.toBeInstanceOf(NotFoundException)
		expect(res.send).not.toHaveBeenCalled()
	})
})
