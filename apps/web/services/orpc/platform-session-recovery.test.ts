import { afterEach, describe, expect, it, vi } from "vitest"

import {
	clearPlatformSessionBrowserState,
	handlePlatformSessionRecoveryResponse,
	isPlatformSessionRecoveryResponse,
	resetPlatformSessionRecoveryForTest,
} from "./platform-session-recovery"

function recoveryResponse() {
	return new Response(null, {
		status: 401,
		headers: {
			"x-qlegal-auth-recovery": "platform-session-mismatch",
		},
	})
}

describe("platform session recovery", () => {
	afterEach(() => {
		resetPlatformSessionRecoveryForTest()
		window.localStorage.clear()
		window.sessionStorage.clear()
	})

	it("detects backend platform mismatch recovery responses", () => {
		expect(isPlatformSessionRecoveryResponse(recoveryResponse())).toBe(true)
		expect(isPlatformSessionRecoveryResponse(new Response(null, { status: 401 }))).toBe(false)
	})

	it("clears browser state and reloads once for a recovery response", () => {
		const clearBrowserState = vi.fn()
		const reload = vi.fn()

		expect(
			handlePlatformSessionRecoveryResponse(recoveryResponse(), {
				clearBrowserState,
				reload,
			})
		).toBe(true)
		expect(
			handlePlatformSessionRecoveryResponse(recoveryResponse(), {
				clearBrowserState,
				reload,
			})
		).toBe(true)

		expect(clearBrowserState).toHaveBeenCalledTimes(1)
		expect(reload).toHaveBeenCalledTimes(1)
	})

	it("does not reload regular unauthorized responses", () => {
		const clearBrowserState = vi.fn()
		const reload = vi.fn()

		expect(
			handlePlatformSessionRecoveryResponse(new Response(null, { status: 401 }), {
				clearBrowserState,
				reload,
			})
		).toBe(false)

		expect(clearBrowserState).not.toHaveBeenCalled()
		expect(reload).not.toHaveBeenCalled()
	})

	it("removes Better Auth storage entries", () => {
		window.localStorage.setItem("better-auth.message", "old")
		window.localStorage.setItem("custom-better-auth-cache", "old")
		window.localStorage.setItem("unrelated", "keep")
		window.sessionStorage.setItem("ql-oauth-pending-role", "client")
		window.sessionStorage.setItem("unrelated", "keep")

		clearPlatformSessionBrowserState()

		expect(window.localStorage.getItem("better-auth.message")).toBeNull()
		expect(window.localStorage.getItem("custom-better-auth-cache")).toBeNull()
		expect(window.localStorage.getItem("unrelated")).toBe("keep")
		expect(window.sessionStorage.getItem("ql-oauth-pending-role")).toBeNull()
		expect(window.sessionStorage.getItem("unrelated")).toBe("keep")
	})
})
