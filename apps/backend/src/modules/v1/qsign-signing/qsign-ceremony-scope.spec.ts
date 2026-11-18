import { quicksignCeremonyMovedToMeeting } from "./qsign-ceremony-scope"

const linkedLive = {
	appointmentId: "apt-1",
	plotCompletedAt: new Date("2026-11-18T00:00:00.000Z"),
	signingMode: "live",
	signingProvider: "qsign",
	sessionMode: "in_person",
}

describe("quicksignCeremonyMovedToMeeting (T-012 HIGH 1, IEN only)", () => {
	it("moves a live IEN QSign project's ceremony to meeting scope once it is linked and plotted", () => {
		expect(quicksignCeremonyMovedToMeeting(linkedLive)).toBe(true)
	})

	it.each([
		["before Prepare (no appointment)", { appointmentId: null, sessionMode: null }],
		["while the plot is open again (signers changed)", { plotCompletedAt: null }],
		["a pre-signed document", { signingMode: "pre_signed" }],
		["a DocOnChain document", { signingProvider: "doconchain" }],
		["a REN session", { sessionMode: "remote" }],
		["a hybrid session", { sessionMode: "hybrid" }],
	])("leaves the quicksign copy open for %s", (_label, change) => {
		expect(quicksignCeremonyMovedToMeeting({ ...linkedLive, ...change })).toBe(false)
	})

	it("is false for a missing project", () => {
		expect(quicksignCeremonyMovedToMeeting(undefined)).toBe(false)
	})
})
