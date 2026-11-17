import { describe, expect, it, vi } from "vitest"

import { lobbyCheckErrorMessage } from "./session-guest.hooks"

vi.mock("@/services/orpc/client", () => ({ orpc: {}, orpcClient: {} }))

describe("lobbyCheckErrorMessage", () => {
	it("shows the server's notarization-unavailable copy (revoked ENP, T-007)", () => {
		expect(
			lobbyCheckErrorMessage({
				kind: "notarization_unavailable",
				detail: "Notarization is unavailable for this appointment right now. Contact support.",
			})
		).toBe("Notarization is unavailable for this appointment right now. Contact support.")
	})

	it("keeps ok silent", () => {
		expect(lobbyCheckErrorMessage({ kind: "ok" } as never)).toBeNull()
	})
})
