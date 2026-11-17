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
			"signer_email_corrected",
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

	it("reads the correction event's own actor spelling, so a secretary is still named", () => {
		// QUA-711 writes `actor`; field placement writes `actorRole`.
		expect(signingEventActorRole(null, { actor: "secretary" })).toBe("secretary")
		expect(signingEventActorRole(null, { actor: "enp" })).toBe("enp")
		expect(signingEventActorRole(null, { actor: "someone" })).toBeNull()
	})

	describe("signer email corrected (QUA-714)", () => {
		const metadata = {
			recipientId: "slot-1",
			oldEmail: "principal1@example.com",
			newEmail: "principal@example.com",
			role: "principal",
			accessGeneration: 2,
			actor: "enp",
		}

		it("shows which address replaced which", () => {
			expect(signingEventLabel("signer_email_corrected", metadata)).toBe(
				"Signer email corrected: principal1@example.com -> principal@example.com"
			)
		})

		it("appends the reason when the ENP gave one", () => {
			expect(signingEventLabel("signer_email_corrected", { ...metadata, reason: "Typo" })).toBe(
				"Signer email corrected: principal1@example.com -> principal@example.com (reason: Typo)"
			)
			// A blank reason is not a reason.
			expect(signingEventLabel("signer_email_corrected", { ...metadata, reason: "   " })).toBe(
				"Signer email corrected: principal1@example.com -> principal@example.com"
			)
		})

		it("falls back to the plain label when a row carries no addresses", () => {
			expect(signingEventLabel("signer_email_corrected", {})).toBe("Signer email corrected")
			expect(signingEventLabel("signer_email_corrected")).toBe("Signer email corrected")
			expect(signingEventLabel("signer_email_corrected", { oldEmail: "a@b.co" })).toBe(
				"Signer email corrected"
			)
		})

		it("uses an ASCII arrow, because the certificate font has no glyph for the real one", () => {
			const label = signingEventLabel("signer_email_corrected", metadata)
			expect(label).not.toContain("\u2192")
			expect(label).toContain("->")
		})
	})
})
