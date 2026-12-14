import { Logger, NotFoundException } from "@nestjs/common"
import type { Request, Response } from "express"

import { scheduleHyperbotKycForward } from "./hyperbot-kyc-forward"
import { HypervergeWebhookController } from "./hyperverge-webhook.controller"

jest.mock("./hyperverge-webhook.service", () => ({
	HypervergeWebhookService: class HypervergeWebhookService {},
}))

jest.mock("./hyperbot-kyc-forward", () => ({
	scheduleHyperbotKycForward: jest.fn(),
}))

const schedule = scheduleHyperbotKycForward as jest.Mock

describe("HypervergeWebhookController Hyper Bot forward", () => {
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

	it("schedules the forward only after Notario finishes, then still returns 204", async () => {
		let release: () => void = () => undefined
		webhook.handleVerifiedJsonPayload.mockImplementation(
			() =>
				new Promise(resolve => {
					release = () => resolve({})
				})
		)
		const res = response()
		const pending = controller.receive(request(), res)
		await new Promise(resolve => setImmediate(resolve))
		expect(schedule).not.toHaveBeenCalled()
		expect(webhook.assertValidSignature).toHaveBeenCalled()

		release()
		await pending
		expect(schedule).toHaveBeenCalledWith(payload)
		expect(res.status).toHaveBeenCalledWith(204)
		expect(res.send).toHaveBeenCalled()
	})

	it("returns 204 when scheduling throws", async () => {
		const errorSpy = jest.spyOn(Logger.prototype, "error").mockImplementation(() => undefined)
		schedule.mockImplementation(() => {
			throw new Error("Bearer super-secret-value")
		})
		const res = response()
		await controller.receive(request(), res)
		expect(res.status).toHaveBeenCalledWith(204)
		expect(errorSpy).toHaveBeenCalled()
		expect(JSON.stringify(errorSpy.mock.calls)).not.toContain("super-secret-value")
		expect(JSON.stringify(errorSpy.mock.calls)).toContain("Bearer [redacted]")
		errorSpy.mockRestore()
	})

	it("does not wait for a forward that never settles", async () => {
		schedule.mockImplementation(() => new Promise(() => undefined))
		const res = response()
		await controller.receive(request(), res)
		expect(res.status).toHaveBeenCalledWith(204)
	})

	it("does not forward when Notario rejects the webhook", async () => {
		webhook.handleVerifiedJsonPayload.mockRejectedValue(
			new NotFoundException("Unknown transaction")
		)
		const res = response()
		await expect(controller.receive(request(), res)).rejects.toBeInstanceOf(NotFoundException)
		expect(schedule).not.toHaveBeenCalled()
		expect(res.send).not.toHaveBeenCalled()
	})
})
