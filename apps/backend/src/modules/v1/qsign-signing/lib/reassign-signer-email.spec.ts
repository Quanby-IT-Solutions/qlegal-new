import {
	isPlausibleSignerEmail,
	normalizeSignerEmail,
	signerEmailReassignRefusal,
	type ReassignEligibilityInput,
} from "./reassign-signer-email"

function input(overrides: Partial<ReassignEligibilityInput> = {}): ReassignEligibilityInput {
	return {
		project: { signingProvider: "qsign", status: "pending_signatures" },
		ceremonyClosed: false,
		recipient: {
			id: "slot-1",
			role: "principal",
			email: "principal1@example.com",
			signedAt: null,
		},
		meetingSigned: false,
		hasSignedFields: false,
		otherEmails: ["witness@example.com", "enp@example.com"],
		newEmail: "principal@example.com",
		actor: { isOwningEnp: true, isAssignedSecretary: false },
		...overrides,
	}
}

describe("normalizeSignerEmail", () => {
	it("trims and lowercases", () => {
		expect(normalizeSignerEmail("  Principal@Example.COM ")).toBe("principal@example.com")
	})
})

describe("isPlausibleSignerEmail", () => {
	it("accepts ordinary addresses and refuses obvious nonsense", () => {
		expect(isPlausibleSignerEmail("principal@example.com")).toBe(true)
		expect(isPlausibleSignerEmail("first.last+tag@sub.example.co.uk")).toBe(true)
		expect(isPlausibleSignerEmail("principal")).toBe(false)
		expect(isPlausibleSignerEmail("@example.com")).toBe(false)
		expect(isPlausibleSignerEmail("principal@")).toBe(false)
		expect(isPlausibleSignerEmail("principal@example")).toBe(false)
		expect(isPlausibleSignerEmail("two@@example.com")).toBe(false)
		expect(isPlausibleSignerEmail("has space@example.com")).toBe(false)
		expect(isPlausibleSignerEmail("principal@.example.com")).toBe(false)
		expect(isPlausibleSignerEmail("principal@example.com.")).toBe(false)
		expect(isPlausibleSignerEmail(`${"a".repeat(250)}@example.com`)).toBe(false)
	})
})

describe("signerEmailReassignRefusal", () => {
	it("allows the owning ENP to correct an unsigned principal", () => {
		expect(signerEmailReassignRefusal(input())).toBeNull()
	})

	it("allows the ENP's assigned secretary", () => {
		expect(
			signerEmailReassignRefusal(
				input({ actor: { isOwningEnp: false, isAssignedSecretary: true } })
			)
		).toBeNull()
	})

	it("allows a witness, and refuses the notary's own address", () => {
		expect(
			signerEmailReassignRefusal(
				input({
					recipient: { id: "slot-2", role: "witness", email: "w1@example.com", signedAt: null },
				})
			)
		).toBeNull()
		expect(
			signerEmailReassignRefusal(
				input({
					recipient: { id: "slot-3", role: "notary", email: "enp@example.com", signedAt: null },
				})
			)
		).toMatchObject({ code: "ROLE_NOT_REASSIGNABLE", status: 409 })
	})

	it("refuses anyone who is neither the owning ENP nor an assigned secretary", () => {
		expect(
			signerEmailReassignRefusal(
				input({ actor: { isOwningEnp: false, isAssignedSecretary: false } })
			)
		).toMatchObject({ code: "NOT_AUTHORIZED", status: 403 })
	})

	it("checks authorization before anything else, so a refusal leaks no ceremony state", () => {
		const refusal = signerEmailReassignRefusal(
			input({
				actor: { isOwningEnp: false, isAssignedSecretary: false },
				project: { signingProvider: "qsign", status: "completed" },
				recipient: null,
			})
		)
		expect(refusal).toMatchObject({ code: "NOT_AUTHORIZED" })
	})

	it("refuses a signer who already signed, by slot or by meeting row", () => {
		expect(
			signerEmailReassignRefusal(
				input({
					recipient: {
						id: "slot-1",
						role: "principal",
						email: "principal1@example.com",
						signedAt: new Date("2026-11-17T09:00:00.000Z"),
					},
				})
			)
		).toMatchObject({ code: "ALREADY_SIGNED", status: 409 })
		expect(signerEmailReassignRefusal(input({ meetingSigned: true }))).toMatchObject({
			code: "ALREADY_SIGNED",
		})
	})

	it("refuses a slot that already has ink, even before Complete stamps signed_at", () => {
		// The slot's own signed_at only lands at Complete. Reassigning after a mark
		// would leave the wrong person's signature attributed to the new signer.
		expect(signerEmailReassignRefusal(input({ hasSignedFields: true }))).toMatchObject({
			code: "ALREADY_SIGNED",
			status: 409,
		})
	})

	it("refuses a closed project and a draft one", () => {
		for (const status of ["completed", "expired", "cancelled", "draft"]) {
			expect(
				signerEmailReassignRefusal(input({ project: { signingProvider: "qsign", status } }))
			).toMatchObject({ code: "PROJECT_CLOSED", status: 409 })
		}
		expect(
			signerEmailReassignRefusal(
				input({ project: { signingProvider: "qsign", status: "partially_signed" } })
			)
		).toBeNull()
	})

	it("refuses a closed ceremony and a non-qsign project", () => {
		expect(signerEmailReassignRefusal(input({ ceremonyClosed: true }))).toMatchObject({
			code: "CEREMONY_CLOSED",
			status: 409,
		})
		expect(
			signerEmailReassignRefusal(
				input({ project: { signingProvider: "doconchain", status: "pending_signatures" } })
			)
		).toMatchObject({ code: "PROJECT_NOT_QSIGN", status: 409 })
	})

	it("refuses an unknown recipient", () => {
		expect(signerEmailReassignRefusal(input({ recipient: null }))).toMatchObject({
			code: "RECIPIENT_NOT_FOUND",
			status: 409,
		})
	})

	it("refuses an invalid, unchanged or already-used address", () => {
		expect(signerEmailReassignRefusal(input({ newEmail: "nope" }))).toMatchObject({
			code: "EMAIL_INVALID",
			status: 400,
		})
		expect(
			signerEmailReassignRefusal(input({ newEmail: "  Principal1@Example.com " }))
		).toMatchObject({ code: "EMAIL_UNCHANGED", status: 400 })
		expect(signerEmailReassignRefusal(input({ newEmail: "WITNESS@example.com" }))).toMatchObject({
			code: "EMAIL_IN_USE",
			status: 400,
		})
	})

	it("accepts a new address that differs from the old one only in case-insensitive form", () => {
		// The old address is principal1@…; principal@… is a different mailbox.
		expect(signerEmailReassignRefusal(input({ newEmail: "PRINCIPAL@example.com" }))).toBeNull()
	})
})
