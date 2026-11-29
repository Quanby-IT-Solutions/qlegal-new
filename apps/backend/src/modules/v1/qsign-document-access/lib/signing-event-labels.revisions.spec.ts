import {
	ADMIN_ONLY_SIGNING_EVENTS,
	PLATFORM_ADMINISTRATOR_ACTOR,
	REVISION_SIGNING_EVENTS,
	revisionEventDetail,
	signingEventLabel,
} from "./signing-event-labels"

describe("T-015 History labels for corrected copies", () => {
	it("labels a published correction with its revision number and new code", () => {
		expect(
			signingEventLabel("revision_published", { revisionNumber: 2, toCode: "QS-AAAAA-BBBBB" })
		).toBe("Corrected copy issued (revision 2): QS-AAAAA-BBBBB")
		expect(signingEventLabel("revision_published")).toBe("Corrected copy issued")
	})

	it("labels the superseded copy with the code that replaced it", () => {
		expect(signingEventLabel("superseded", { supersededByCode: "QS-AAAAA-BBBBB" })).toBe(
			"Superseded by corrected copy QS-AAAAA-BBBBB"
		)
		expect(signingEventLabel("superseded")).toBe("Superseded by a corrected copy")
	})

	it("shows the reason as detail, never a staff name", () => {
		expect(revisionEventDetail({ reason: "  Misspelled principal name  " })).toBe(
			"Misspelled principal name"
		)
		expect(revisionEventDetail({})).toBeNull()
		expect(PLATFORM_ADMINISTRATOR_ACTOR).toBe("Platform administrator")
		expect(PLATFORM_ADMINISTRATOR_ACTOR.toLowerCase()).not.toContain("maxwell")
	})

	it("a discarded draft is admin-only and never a party History event", () => {
		expect(ADMIN_ONLY_SIGNING_EVENTS.has("revision_discarded")).toBe(true)
		expect(REVISION_SIGNING_EVENTS.has("revision_discarded")).toBe(false)
		expect(REVISION_SIGNING_EVENTS.has("revision_published")).toBe(true)
		expect(REVISION_SIGNING_EVENTS.has("superseded")).toBe(true)
	})
})
