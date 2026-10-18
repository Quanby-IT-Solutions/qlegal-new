import { describe, expect, it } from "vitest"

import {
	clientNoShowAppliesToSession,
	endSessionConfirmVariant,
	HYBRID_END_SESSION_CONFIRM_COPY,
} from "./meeting-client-no-show"

describe("clientNoShowAppliesToSession", () => {
	it("is off for hybrid sessions (the client may appear in person)", () => {
		expect(clientNoShowAppliesToSession("hybrid")).toBe(false)
	})

	it("stays on for remote, in-person, and not-yet-loaded appointments", () => {
		expect(clientNoShowAppliesToSession("remote")).toBe(true)
		expect(clientNoShowAppliesToSession("in_person")).toBe(true)
		expect(clientNoShowAppliesToSession(undefined)).toBe(true)
		expect(clientNoShowAppliesToSession(null)).toBe(true)
	})
})

describe("endSessionConfirmVariant", () => {
	it("always confirms hybrid with the hybrid copy, joined or not", () => {
		expect(endSessionConfirmVariant({ sessionMode: "hybrid", clientHasJoinedRoom: false })).toBe(
			"hybrid"
		)
		expect(endSessionConfirmVariant({ sessionMode: "hybrid", clientHasJoinedRoom: true })).toBe(
			"hybrid"
		)
	})

	it("keeps the existing end-without-client confirm for non-hybrid when the client is absent", () => {
		expect(endSessionConfirmVariant({ sessionMode: "remote", clientHasJoinedRoom: false })).toBe(
			"without_client"
		)
		expect(endSessionConfirmVariant({ sessionMode: "in_person", clientHasJoinedRoom: false })).toBe(
			"without_client"
		)
		expect(endSessionConfirmVariant({ sessionMode: undefined, clientHasJoinedRoom: false })).toBe(
			"without_client"
		)
	})

	it("ends REN and IEN sessions directly once the client joined (unchanged)", () => {
		expect(
			endSessionConfirmVariant({ sessionMode: "remote", clientHasJoinedRoom: true })
		).toBeNull()
		expect(
			endSessionConfirmVariant({ sessionMode: "in_person", clientHasJoinedRoom: true })
		).toBeNull()
	})
})

describe("HYBRID_END_SESSION_CONFIRM_COPY", () => {
	it("asks to confirm ending without any no-show or fee wording", () => {
		const copy = HYBRID_END_SESSION_CONFIRM_COPY
		expect(copy.title).toBe("End this session?")
		expect(copy.confirmLabel).toBe("End session")
		expect(copy.cancelLabel).toBe("Cancel")
		const all = Object.values(copy).join(" ")
		expect(all).not.toMatch(/no-show|fee|₱|has not joined|without the client/i)
	})
})
