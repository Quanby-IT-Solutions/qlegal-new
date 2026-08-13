import { UnauthorizedException } from "@nestjs/common"
import type { Response } from "express"

import { MetricsController } from "./metrics.controller"
import { MetricsService } from "./metrics.service"

jest.mock("@thallesp/nestjs-better-auth", () => ({
	AllowAnonymous: () => () => undefined,
}))

jest.mock("./metrics.service", () => ({
	MetricsService: class MetricsService {},
}))

jest.mock("@/config/env.config", () => ({
	env: { METRICS_SCRAPE_TOKEN: "scrape-secret" },
}))

describe("MetricsController", () => {
	let controller: MetricsController
	const renderPrometheus = jest.fn()
	const contentType = jest.fn()
	const status = jest.fn()
	const type = jest.fn()
	const send = jest.fn()

	function response(): Response {
		status.mockReturnValue({ type })
		type.mockReturnValue({ send })
		return { status } as unknown as Response
	}

	beforeEach(() => {
		jest.clearAllMocks()
		renderPrometheus.mockResolvedValue("qlegal_http_requests_total 1\n")
		contentType.mockReturnValue("text/plain; version=0.0.4; charset=utf-8")
		controller = new MetricsController({
			renderPrometheus,
			contentType,
		} as unknown as MetricsService)
	})

	it("rejects scrapes without the configured bearer token", async () => {
		await expect(controller.scrape(response(), undefined)).rejects.toBeInstanceOf(
			UnauthorizedException
		)

		expect(renderPrometheus).not.toHaveBeenCalled()
	})

	it("renders Prometheus metrics for the configured bearer token", async () => {
		await controller.scrape(response(), "Bearer scrape-secret")

		expect(renderPrometheus).toHaveBeenCalledTimes(1)
		expect(status).toHaveBeenCalledWith(200)
		expect(type).toHaveBeenCalledWith("text/plain; version=0.0.4; charset=utf-8")
		expect(send).toHaveBeenCalledWith("qlegal_http_requests_total 1\n")
	})
})
