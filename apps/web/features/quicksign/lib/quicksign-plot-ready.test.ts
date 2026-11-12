import { describe, expect, it } from "vitest"

import { isQuicksignPlotReady } from "./quicksign-plot-ready"

describe("isQuicksignPlotReady", () => {
	it("enables a qsign project that has no DocOnChain uuid", () => {
		expect(
			isQuicksignPlotReady({
				signingProvider: "qsign",
				doconchainProjectUuid: null,
				status: "pending_signatures",
				plotCompletedAt: null,
			})
		).toBe(true)
	})

	it("keeps a legacy project disabled when it has no DocOnChain uuid", () => {
		expect(
			isQuicksignPlotReady({
				signingProvider: "doconchain",
				doconchainProjectUuid: null,
				status: "pending_signatures",
				plotCompletedAt: null,
			})
		).toBe(false)
		expect(
			isQuicksignPlotReady({
				signingProvider: "docusign",
				doconchainProjectUuid: "   ",
				status: "draft",
			})
		).toBe(false)
		expect(
			isQuicksignPlotReady({
				signingProvider: null,
				status: "pending_signatures",
			})
		).toBe(false)
	})

	it("still enables a legacy project once it has a DocOnChain uuid", () => {
		expect(
			isQuicksignPlotReady({
				signingProvider: "doconchain",
				doconchainProjectUuid: "doc-project-1",
				status: "draft",
			})
		).toBe(true)
	})

	it("stays disabled for a qsign project that is not in a plottable status", () => {
		expect(
			isQuicksignPlotReady({
				signingProvider: "qsign",
				status: "completed",
				plotCompletedAt: null,
			})
		).toBe(false)
	})
})
