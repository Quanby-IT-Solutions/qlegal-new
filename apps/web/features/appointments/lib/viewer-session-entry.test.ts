import { describe, expect, it } from "vitest"

import type { Appointment } from "@repo/contracts"

import { viewerSessionEntry } from "./viewer-session-entry"

function appointment(overrides: Partial<Appointment> = {}): Appointment {
	return {
		id: "apt_1",
		clientId: "client_1",
		enpId: "enp_1",
		status: "in_session",
		sessionMode: "in_person",
		kind: "quicksign",
		appointmentPurpose: "notarization",
		canStart: false,
		canRejoin: true,
		viewerIsGuestInvitee: false,
		...overrides,
	} as Appointment
}

const client = { userId: "client_1", role: "client" as const }

describe("viewerSessionEntry for the in-person IEN booking client", () => {
	it("signs on /ien-sign as principal while the session is live, even though canStart is false", () => {
		expect(viewerSessionEntry(appointment(), client)).toEqual({
			href: "/appointments/apt_1/ien-sign?role=principal",
			kind: "sign",
		})
	})

	it("unlocks a confirmed booking only once canStart is true", () => {
		expect(
			viewerSessionEntry(appointment({ status: "confirmed", canRejoin: false }), client)
		).toBeNull()
		expect(
			viewerSessionEntry(
				appointment({ status: "confirmed", canRejoin: false, canStart: true }),
				client
			)
		).toEqual({ href: "/appointments/apt_1/ien-sign?role=principal", kind: "sign" })
	})

	it("offers nothing once they signed, or when the booking is over", () => {
		expect(viewerSessionEntry(appointment(), { ...client, viewerSigned: true })).toBeNull()
		expect(viewerSessionEntry(appointment({ status: "ended" }), client)).toBeNull()
		expect(viewerSessionEntry(appointment({ status: "cancelled" }), client)).toBeNull()
	})

	it("sends a REN client to the lobby while the meeting is live", () => {
		expect(
			viewerSessionEntry(appointment({ sessionMode: "remote", kind: "standard" }), client)
		).toEqual({ href: "/appointments/apt_1/lobby", kind: "join" })
	})
})
