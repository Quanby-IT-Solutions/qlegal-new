import { describe, expect, it } from "vitest"

import {
	clientNoShowAppliesToSession,
	clientNoShowUiEligible,
	endSessionConfirmVariant,
	HYBRID_END_SESSION_CONFIRM_COPY,
	notarizationCompleteBlocksCancel,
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

describe("notarizationCompleteBlocksCancel", () => {
	it("blocks cancel when ENB signing is completed for notarization", () => {
		expect(
			notarizationCompleteBlocksCancel({
				appointmentPurpose: "notarization",
				enbSigningStatus: "completed",
			})
		).toBe(true)
		expect(notarizationCompleteBlocksCancel({ enbSigningStatus: "completed" })).toBe(true)
	})

	it("does not block unfinished notarization or consultations", () => {
		expect(
			notarizationCompleteBlocksCancel({
				appointmentPurpose: "notarization",
				enbSigningStatus: "active",
			})
		).toBe(false)
		expect(
			notarizationCompleteBlocksCancel({
				appointmentPurpose: "consultation",
				enbSigningStatus: "completed",
			})
		).toBe(false)
	})
})

describe("clientNoShowUiEligible", () => {
	const base = {
		sessionMode: "remote" as const,
		status: "in_session" as const,
		clientHasJoinedRoom: false,
		appointmentPurpose: "notarization" as const,
		enbSigningStatus: "not_started" as const,
	}

	it("allows no-show UI for an unfinished remote in-session meeting with an absent client", () => {
		expect(clientNoShowUiEligible(base)).toBe(true)
	})

	it("hides no-show UI once notarization is complete", () => {
		expect(clientNoShowUiEligible({ ...base, enbSigningStatus: "completed" })).toBe(false)
	})

	it("hides no-show UI when the client joined, hybrid, or not in session", () => {
		expect(clientNoShowUiEligible({ ...base, clientHasJoinedRoom: true })).toBe(false)
		expect(clientNoShowUiEligible({ ...base, sessionMode: "hybrid" })).toBe(false)
		expect(clientNoShowUiEligible({ ...base, status: "ended" })).toBe(false)
	})

	it("keeps consultation no-show eligible even if enbSigningStatus is completed", () => {
		expect(
			clientNoShowUiEligible({
				...base,
				appointmentPurpose: "consultation",
				enbSigningStatus: "completed",
			})
		).toBe(true)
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
