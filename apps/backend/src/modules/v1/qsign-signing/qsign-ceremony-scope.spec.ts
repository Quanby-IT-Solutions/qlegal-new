import { quicksignCeremonyMovedToMeeting } from "./qsign-ceremony-scope"

const linkedLive = {
	appointmentId: "apt-1",
	plotCompletedAt: new Date("2026-11-18T00:00:00.000Z"),
	signingMode: "live",
	signingProvider: "qsign",
}

describe("quicksignCeremonyMovedToMeeting (T-012 HIGH 1)", () => {
	it("moves a live QSign project's ceremony to meeting scope once it is linked and plotted", () => {
		expect(quicksignCeremonyMovedToMeeting(linkedLive)).toBe(true)
	})

	it.each([
		["before Prepare (no appointment)", { appointmentId: null }],
		["while the plot is open again (signers changed)", { plotCompletedAt: null }],
		["a pre-signed document", { signingMode: "pre_signed" }],
		["a DocOnChain document", { signingProvider: "doconchain" }],
	])("leaves the quicksign copy open %s", (_label, change) => {
		expect(quicksignCeremonyMovedToMeeting({ ...linkedLive, ...change })).toBe(false)
	})

	it("is false for a missing project", () => {
		expect(quicksignCeremonyMovedToMeeting(undefined)).toBe(false)
	})
})
