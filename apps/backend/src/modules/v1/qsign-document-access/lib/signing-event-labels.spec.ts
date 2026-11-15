import {
	SIGNING_EVENT_LABELS,
	signingEventActorRole,
	signingEventLabel,
} from "./signing-event-labels"

describe("qsign History signing event labels", () => {
	it("labels every signing audit event, including the field-change events", () => {
		for (const event of [
			"field_placed",
			"field_signed",
			"field_cleared",
			"fields_batch_signed",
			"fields_confirmed",
			"assent_accepted",
			"declined",
			"completed",
			"notarized",
			"sealed",
		]) {
			expect(SIGNING_EVENT_LABELS[event]).toEqual(expect.any(String))
			expect(signingEventLabel(event)).not.toBe(event)
		}
	})

	it("names the ENP confirmation and the secretary's placement", () => {
		expect(signingEventLabel("fields_confirmed", { actorRole: "enp" })).toBe(
			"ENP confirmed the signature fields"
		)
		expect(signingEventLabel("field_placed", { actorRole: "secretary" })).toBe(
			"Signature field placed by the ENP's secretary"
		)
		expect(signingEventLabel("field_placed", { actorRole: "enp" })).toBe("Signature field placed")
		expect(signingEventLabel("field_placed", { change: "added" })).toBe("Signature field placed")
		expect(signingEventLabel("field_placed", { change: "moved" })).toBe("Signature field moved")
		expect(signingEventLabel("field_placed", { change: "removed" })).toBe("Signature field removed")
		expect(signingEventLabel("field_placed", { change: "moved", actorRole: "secretary" })).toBe(
			"Signature field moved by the ENP's secretary"
		)
		expect(signingEventLabel("field_placed", { cleared: true, count: 0 })).toBe(
			"Signature fields removed"
		)
	})

	it("falls back to the raw event name for an unknown event", () => {
		expect(signingEventLabel("something_new")).toBe("something_new")
	})

	it("uses the metadata role when the actor is not a party on the document", () => {
		expect(signingEventActorRole(null, { actorRole: "secretary" })).toBe("secretary")
		expect(signingEventActorRole("principal", { actorRole: "secretary" })).toBe("principal")
		expect(signingEventActorRole(null, {})).toBeNull()
	})
})
