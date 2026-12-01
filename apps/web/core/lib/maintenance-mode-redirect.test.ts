import { afterEach, describe, expect, it, vi } from "vitest"

import {
	isMaintenanceModeApiError,
	maybeRedirectOnMaintenanceResponse,
	redirectToMaintenancePageIfNeeded,
} from "./maintenance-mode-redirect"

describe("isMaintenanceModeApiError", () => {
	it("detects the stable MAINTENANCE_MODE detail code", () => {
		expect(
			isMaintenanceModeApiError({
				success: false,
				error: {
					code: "ServiceUnavailableException",
					message: "The platform is under maintenance.",
					details: { code: "MAINTENANCE_MODE" },
				},
			})
		).toBe(true)
	})

	it("rejects other 503-shaped payloads", () => {
		expect(
			isMaintenanceModeApiError({
				success: false,
				error: {
					code: "ServiceUnavailableException",
					message: "downstream down",
					details: { code: "OTHER" },
				},
			})
		).toBe(false)
		expect(isMaintenanceModeApiError(null)).toBe(false)
		expect(isMaintenanceModeApiError({ error: { message: "x" } })).toBe(false)
	})
})

describe("redirectToMaintenancePageIfNeeded", () => {
	afterEach(() => {
		vi.unstubAllGlobals()
	})

	it("replaces the location for normal app paths", () => {
		const replace = vi.fn()
		vi.stubGlobal("window", {
			location: { pathname: "/dashboard", replace },
		})
		redirectToMaintenancePageIfNeeded()
		expect(replace).toHaveBeenCalledWith("/maintenance")
	})

	it("skips admin and auth bypass paths", () => {
		const replace = vi.fn()
		for (const pathname of ["/admin/payments", "/login", "/maintenance"]) {
			vi.stubGlobal("window", { location: { pathname, replace } })
			redirectToMaintenancePageIfNeeded()
		}
		expect(replace).not.toHaveBeenCalled()
	})
})

describe("maybeRedirectOnMaintenanceResponse", () => {
	afterEach(() => {
		vi.unstubAllGlobals()
	})

	it("redirects on a maintenance 503 and still returns the response", async () => {
		const replace = vi.fn()
		vi.stubGlobal("window", {
			location: { pathname: "/dashboard", replace },
		})
		const response = new Response(
			JSON.stringify({
				success: false,
				error: {
					code: "ServiceUnavailableException",
					message: "The platform is under maintenance.",
					details: { code: "MAINTENANCE_MODE" },
				},
			}),
			{ status: 503, headers: { "content-type": "application/json" } }
		)

		const returned = await maybeRedirectOnMaintenanceResponse(response)

		expect(returned).toBe(response)
		expect(replace).toHaveBeenCalledWith("/maintenance")
		await expect(returned.json()).resolves.toMatchObject({
			error: { details: { code: "MAINTENANCE_MODE" } },
		})
	})

	it("ignores non-maintenance 503s", async () => {
		const replace = vi.fn()
		vi.stubGlobal("window", {
			location: { pathname: "/dashboard", replace },
		})
		const response = new Response(
			JSON.stringify({
				success: false,
				error: { code: "ServiceUnavailableException", message: "busy" },
			}),
			{ status: 503, headers: { "content-type": "application/json" } }
		)

		await maybeRedirectOnMaintenanceResponse(response)
		expect(replace).not.toHaveBeenCalled()
	})
})
