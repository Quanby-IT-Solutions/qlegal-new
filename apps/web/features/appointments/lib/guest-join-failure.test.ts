import { describe, expect, it, vi } from "vitest"

import {
	GUEST_JOIN_NETWORK_ERROR_MESSAGE,
	guestJoinErrorMessage,
	guestJoinFailureOutcome,
	isGuestJoinNetworkError,
	isGuestJoinRejected,
} from "./guest-join-failure"

const forbidden = Object.assign(
	new Error(
		"Guest lobby check failed: identity_required - Complete government ID verification on this screen before entering the meeting."
	),
	{ code: "FORBIDDEN", status: 403 }
)

/**
 * Mirrors the guest join wiring in AppointmentMeetingContent: the join effect runs while the
 * prejoin checks are done and the attempt guard is clear; whenever the prejoin checks are shown
 * again, every step passes instantly from cached state (the loop's trigger).
 */
async function runGuestJoinPage(join: () => Promise<unknown>, renders = 10) {
	const state = { prejoinReady: true, geoOk: true, guard: false, error: null as string | null }
	for (let i = 0; i < renders; i++) {
		if (!state.prejoinReady) {
			state.prejoinReady = true
			state.geoOk = true
			continue
		}
		if (state.guard) continue
		state.guard = true
		try {
			await join()
		} catch (e) {
			const outcome = guestJoinFailureOutcome(e)
			state.guard = outcome.keepAttemptGuard
			state.geoOk = outcome.geoOk
			state.prejoinReady = outcome.prejoinReady
			state.error = guestJoinErrorMessage(e)
		}
	}
	return state
}

describe("guest join failure", () => {
	it("asks for a refused guest join token once and keeps the error on screen", async () => {
		const join = vi.fn().mockRejectedValue(forbidden)

		const state = await runGuestJoinPage(join)

		expect(join).toHaveBeenCalledTimes(1)
		expect(state.error).toContain("identity_required")
		expect(state.prejoinReady).toBe(true)
		expect(state.geoOk).toBe(false)
	})

	it("keeps geo and the attempt guard after a Sentry-enhanced network failure", async () => {
		const join = vi
			.fn()
			.mockRejectedValue(new TypeError("Failed to fetch (stg-notario-qsign.quanbyit.com)"))

		const state = await runGuestJoinPage(join)

		expect(join).toHaveBeenCalledTimes(1)
		expect(state.error).toBe(GUEST_JOIN_NETWORK_ERROR_MESSAGE)
		expect(state.prejoinReady).toBe(true)
		expect(state.geoOk).toBe(true)
		expect(state.guard).toBe(true)
	})

	it("sends the guest back through the checks after a non-network transient failure", () => {
		expect(guestJoinFailureOutcome(new Error("socket hang up"))).toEqual({
			prejoinReady: false,
			geoOk: false,
			keepAttemptGuard: false,
		})
	})

	it("recognises FORBIDDEN on the error or its data", () => {
		expect(isGuestJoinRejected(forbidden)).toBe(true)
		expect(isGuestJoinRejected({ data: { code: "FORBIDDEN" } })).toBe(true)
		expect(isGuestJoinRejected({ code: "BAD_REQUEST" })).toBe(false)
		expect(isGuestJoinRejected(null)).toBe(false)
	})

	it("detects browser and Sentry-enhanced network messages", () => {
		expect(isGuestJoinNetworkError(new TypeError("Failed to fetch"))).toBe(true)
		expect(
			isGuestJoinNetworkError(new TypeError("Failed to fetch (stg-notario-qsign.quanbyit.com)"))
		).toBe(true)
		expect(isGuestJoinNetworkError(new TypeError("Load failed (notario.ph)"))).toBe(true)
		expect(
			isGuestJoinNetworkError(
				new TypeError("NetworkError when attempting to fetch resource. (notario.ph)")
			)
		).toBe(true)
		expect(isGuestJoinNetworkError(forbidden)).toBe(false)
		expect(guestJoinErrorMessage(new TypeError("Failed to fetch"))).toBe(
			GUEST_JOIN_NETWORK_ERROR_MESSAGE
		)
	})
})
