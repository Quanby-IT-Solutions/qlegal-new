import {
	hasAnyTab,
	planRecipientUpdate,
	stripTabIdentifiers,
	type DesiredRecipient,
	type ExistingRecipient,
} from "./plan-recipient-update"

const placedSignature = {
	signHereTabs: [{ tabId: "t1", recipientId: "1", xPosition: "100", yPosition: "200", pageNumber: "1" }],
	dateSignedTabs: [{ tabId: "t2", recipientId: "1", xPosition: "300", yPosition: "200", pageNumber: "1" }],
}

const existingPrincipal: ExistingRecipient = {
	recipientId: "1",
	email: "principal@example.test",
	name: "Principal One",
	routingOrder: "1",
	clientUserId: "user-principal",
	roleName: "principal",
	tabs: placedSignature,
}

const existingNotary: ExistingRecipient = {
	recipientId: "2",
	email: "enp@example.test",
	name: "Atty. Notary",
	routingOrder: "2",
	clientUserId: "user-enp",
	roleName: "notary",
	tabs: { signHereTabs: [{ tabId: "t3", recipientId: "2", xPosition: "100", yPosition: "500" }] },
}

const desiredFrom = (rs: ExistingRecipient[]): DesiredRecipient[] =>
	rs.map(r => ({
		email: r.email!,
		name: r.name!,
		clientUserId: r.clientUserId!,
		routingOrder: Number(r.routingOrder),
		role: r.roleName ?? undefined,
	}))

describe("planRecipientUpdate — the ENP's plot must survive (F-09)", () => {
	describe("an unchanged signer set is left alone", () => {
		it("keeps recipients when nothing changed, so placed fields are not deleted", () => {
			// The reported bug: plot in Sender View, return to QLegal without pressing
			// Send, and confirm-plot rebuilt recipients — erasing every field.
			const plan = planRecipientUpdate(
				[existingPrincipal, existingNotary],
				desiredFrom([existingPrincipal, existingNotary])
			)
			expect(plan.action).toBe("keep")
		})

		it("keeps recipients when only a display name was corrected", () => {
			// Sender View lets the sender fix a typo; that must not cost the plot.
			const desired = desiredFrom([existingPrincipal, existingNotary])
			desired[0]!.name = "Principal One-Corrected"
			expect(planRecipientUpdate([existingPrincipal, existingNotary], desired).action).toBe("keep")
		})

		it("ignores email casing and padding, which DocuSign echoes back inconsistently", () => {
			const desired = desiredFrom([existingPrincipal])
			desired[0]!.email = "  PRINCIPAL@Example.TEST "
			expect(planRecipientUpdate([existingPrincipal], desired).action).toBe("keep")
		})

		it("keeps regardless of the order the two lists happen to be in", () => {
			const plan = planRecipientUpdate(
				[existingNotary, existingPrincipal],
				desiredFrom([existingPrincipal, existingNotary])
			)
			expect(plan.action).toBe("keep")
		})
	})

	describe("a genuinely changed signer set rebuilds, but carries the fields across", () => {
		it("rebuilds when a witness is added, preserving the fields already placed", () => {
			const desired = [
				...desiredFrom([existingPrincipal, existingNotary]),
				{
					email: "witness@example.test",
					name: "Witness",
					clientUserId: "user-witness",
					routingOrder: 3,
					role: "witness",
				},
			]
			const plan = planRecipientUpdate([existingPrincipal, existingNotary], desired)
			expect(plan.action).toBe("rebuild")
			if (plan.action !== "rebuild") throw new Error("expected rebuild")
			expect(plan.tabsByEmail.get("principal@example.test")).toEqual(placedSignature)
			expect(plan.tabsByEmail.has("enp@example.test")).toBe(true)
			// The new witness has nothing placed yet.
			expect(plan.tabsByEmail.has("witness@example.test")).toBe(false)
		})

		it("rebuilds when a signer is removed", () => {
			const plan = planRecipientUpdate(
				[existingPrincipal, existingNotary],
				desiredFrom([existingPrincipal])
			)
			expect(plan.action).toBe("rebuild")
		})

		it("rebuilds when routing order changes, since that is a real reordering", () => {
			const desired = desiredFrom([existingPrincipal, existingNotary])
			desired[0]!.routingOrder = 9
			expect(planRecipientUpdate([existingPrincipal, existingNotary], desired).action).toBe(
				"rebuild"
			)
		})

		it("carries nothing when the recipient had no fields placed", () => {
			const bare: ExistingRecipient = { ...existingPrincipal, tabs: { signHereTabs: [] } }
			const plan = planRecipientUpdate([bare], [
				...desiredFrom([bare]),
				{ email: "x@example.test", name: "X", clientUserId: "ux", routingOrder: 2 },
			])
			expect(plan.action).toBe("rebuild")
			if (plan.action !== "rebuild") throw new Error("expected rebuild")
			expect(plan.tabsByEmail.size).toBe(0)
		})
	})

	describe("a first plot on a fresh envelope", () => {
		it("rebuilds when the envelope has no recipients yet", () => {
			const plan = planRecipientUpdate([], desiredFrom([existingPrincipal]))
			expect(plan.action).toBe("rebuild")
			if (plan.action !== "rebuild") throw new Error("expected rebuild")
			expect(plan.tabsByEmail.size).toBe(0)
		})

		it("ignores recipients DocuSign returned without an id", () => {
			const plan = planRecipientUpdate(
				[{ email: "ghost@example.test", recipientId: "   " }],
				desiredFrom([existingPrincipal])
			)
			expect(plan.action).toBe("rebuild")
		})
	})
})

describe("hasAnyTab", () => {
	it("is true only when a field is actually present", () => {
		expect(hasAnyTab(placedSignature)).toBe(true)
		expect(hasAnyTab({ signHereTabs: [] })).toBe(false)
		expect(hasAnyTab({})).toBe(false)
		expect(hasAnyTab(null)).toBe(false)
		expect(hasAnyTab(undefined)).toBe(false)
	})
})

describe("stripTabIdentifiers", () => {
	it("removes ids that belong to the deleted recipients but keeps the geometry", () => {
		const stripped = stripTabIdentifiers(placedSignature) as Record<
			string,
			Array<Record<string, unknown>>
		>
		expect(stripped.signHereTabs![0]).toEqual({
			xPosition: "100",
			yPosition: "200",
			pageNumber: "1",
		})
		expect(stripped.signHereTabs![0]).not.toHaveProperty("tabId")
		expect(stripped.signHereTabs![0]).not.toHaveProperty("recipientId")
		// Position is the whole point — losing it would move the signature.
		expect(stripped.dateSignedTabs![0]!.xPosition).toBe("300")
	})

	it("drops non-array groups rather than forwarding junk to DocuSign", () => {
		expect(stripTabIdentifiers({ signHereTabs: [{ tabId: "a" }], junk: "x" })).toEqual({
			signHereTabs: [{}],
		})
	})
})
