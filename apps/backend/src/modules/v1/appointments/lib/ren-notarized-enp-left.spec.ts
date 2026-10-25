import { readFileSync } from "node:fs"
import { join } from "node:path"

import {
	isRenNotarizedEnpLeftEligible,
	REN_NOTARIZED_ENP_LEFT_MS,
	type RenEnpPresenceSpan,
} from "./ren-notarized-enp-left"

const NOW = new Date("2026-10-25T08:00:00.000Z")
const ENP_ID = "enp-1"

function span(overrides: Partial<RenEnpPresenceSpan> = {}): RenEnpPresenceSpan {
	return {
		participantUserId: ENP_ID,
		participantRole: "enp",
		open: false,
		leftAt: new Date(NOW.getTime() - REN_NOTARIZED_ENP_LEFT_MS),
		...overrides,
	}
}

function eligible(
	overrides: Partial<Parameters<typeof isRenNotarizedEnpLeftEligible>[0]> = {}
) {
	return isRenNotarizedEnpLeftEligible(
		{
			sessionMode: "remote",
			status: "in_session",
			enbSigningStatus: "completed",
			roomEndedAt: null,
			enpUserId: ENP_ID,
			spans: [span()],
			...overrides,
		},
		NOW
	)
}

describe("isRenNotarizedEnpLeftEligible", () => {
	it("includes a finished remote session whose notary left at least two minutes ago", () => {
		expect(eligible()).toBe(true)
	})

	it("excludes a notary who is still connected", () => {
		expect(eligible({ spans: [span({ open: true, leftAt: null })] })).toBe(false)
	})

	it("excludes a notary who left less than two minutes ago", () => {
		expect(
			eligible({
				spans: [span({ leftAt: new Date(NOW.getTime() - REN_NOTARIZED_ENP_LEFT_MS + 1) })],
			})
		).toBe(false)
	})

	it("keeps the session open while a second notary connection is still open", () => {
		expect(
			eligible({
				spans: [
					span({ leftAt: new Date(NOW.getTime() - REN_NOTARIZED_ENP_LEFT_MS - 1_000) }),
					span({
						participantUserId: ENP_ID,
						participantRole: "unknown",
						open: true,
						leftAt: null,
					}),
				],
			})
		).toBe(false)
	})

	it("ignores another participant leaving", () => {
		expect(
			eligible({
				spans: [
					span({
						participantUserId: "client-1",
						participantRole: "client",
						open: false,
						leftAt: new Date(NOW.getTime() - REN_NOTARIZED_ENP_LEFT_MS),
					}),
				],
			})
		).toBe(false)
	})

	it("excludes a non-remote session", () => {
		expect(eligible({ sessionMode: "in_person" })).toBe(false)
		expect(eligible({ sessionMode: "hybrid" })).toBe(false)
	})

	it("excludes a session whose notarial book is not complete", () => {
		expect(eligible({ enbSigningStatus: "active" })).toBe(false)
		expect(eligible({ enbSigningStatus: "not_started" })).toBe(false)
	})

	it("excludes a session that is no longer in progress or whose room already ended", () => {
		expect(eligible({ status: "ended" })).toBe(false)
		expect(eligible({ roomEndedAt: NOW })).toBe(false)
	})
})

describe("endRenSessionAfterNotaryLeft", () => {
	const source = readFileSync(join(__dirname, "../appointments.service.ts"), "utf8")
	const start = source.indexOf("async endRenSessionAfterNotaryLeft(")
	const end = source.indexOf("async applyClientNoShowIfEligible(", start)
	const method = source.slice(start, end)

	it("ends through the normal End Session path when the notary is still gone", () => {
		expect(start).toBeGreaterThan(-1)
		expect(end).toBeGreaterThan(start)
		expect(method).toContain("isRenNotarizedEnpLeftEligible")
		expect(method).toContain("assertReadyToEndSession")
		expect(method).toContain('sessionId: "system:ren-notarized-enp-left"')
		expect(method).toContain('await this.updateStatus(systemCtx, appointmentId, "ended")')
		expect(method).not.toContain("endedBySystem")
	})
})
