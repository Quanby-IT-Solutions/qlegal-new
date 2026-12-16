import { NotFoundException } from "@nestjs/common"
import type { Request, Response } from "express"

import { HypervergeWebhookController } from "./hyperverge-webhook.controller"

jest.mock("./hyperverge-webhook.service", () => ({
	HypervergeWebhookService: class HypervergeWebhookService {},
}))

jest.mock("./hyperbot-forward-outbox", () => ({
	scheduleHyperbotForwardForDecision: jest.fn(),
	enqueueHyperbotForward: jest.fn(),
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
			origin: "webhook",
		})
		expect(res.status).toHaveBeenCalledWith(204)
		expect(res.send).toHaveBeenCalled()
	})

	it("leaves the Hyper Bot forward to the service, so a webhook is never sent twice", async () => {
		const forward = require("./hyperbot-forward-outbox") as {
			enqueueHyperbotForward: jest.Mock
			scheduleHyperbotForwardForDecision: jest.Mock
		}
		await controller.receive(request(), response())
		expect(forward.enqueueHyperbotForward).not.toHaveBeenCalled()
		expect(forward.scheduleHyperbotForwardForDecision).not.toHaveBeenCalled()
	})

	it("answers 204 for a transaction with no record here, so HyperVerge does not retry forever", async () => {
		webhook.handleVerifiedJsonPayload.mockResolvedValue({ unknownTransaction: true })
		const res = response()
		await controller.receive(request(), res)
		expect(res.status).toHaveBeenCalledWith(204)
		expect(res.send).toHaveBeenCalled()
	})

	it("checks the signature before handling anything", async () => {
		webhook.assertValidSignature.mockImplementationOnce(() => {
			throw new Error("bad signature")
		})
		await expect(controller.receive(request(), response())).rejects.toThrow("bad signature")
		expect(webhook.handleVerifiedJsonPayload).not.toHaveBeenCalled()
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
