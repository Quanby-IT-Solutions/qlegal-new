import {
	fieldsConfirmationRequired,
	placementAccess,
	placementWindowMessage,
	signatureFieldsComplete,
} from "./qsign-signing.placement"

const signers = [
	{ id: "s-1", role: "principal" as const, email: "ada@example.com", userId: "principal-1" },
	{ id: "s-2", role: "witness" as const, email: "wit@example.com", userId: "witness-1" },
]

describe("qsign pre-session field placement rules", () => {
	it("lets the document's ENP place fields on any scope", () => {
		for (const scopeKind of ["meeting", "quicksign"] as const) {
			expect(
				placementAccess({
					userId: "enp-1",
					email: "enp@example.com",
					enpUserId: "enp-1",
					signers,
					scopeKind,
				})
			).toBe("ok")
		}
	})

	it("lets the ENP's assigned secretary place fields on a meeting document only", () => {
		const base = {
			userId: "sec-1",
			email: "sec@example.com",
			enpUserId: "enp-1",
			signers,
			isAssignedSecretary: true,
		}
		expect(placementAccess({ ...base, scopeKind: "meeting" })).toBe("secretary")
		expect(placementAccess({ ...base, scopeKind: "quicksign" })).toBe("forbidden")
	})

	it("blocks an unassigned secretary, principals and witnesses", () => {
		expect(
			placementAccess({
				userId: "sec-2",
				email: "other-sec@example.com",
				enpUserId: "enp-1",
				signers,
				isAssignedSecretary: false,
				scopeKind: "meeting",
			})
		).toBe("forbidden")
		expect(
			placementAccess({
				userId: "principal-1",
				email: "ada@example.com",
				enpUserId: "enp-1",
				signers,
				scopeKind: "meeting",
			})
		).toBe("signer")
		expect(
			placementAccess({
				userId: "someone",
				email: "WIT@example.com",
				enpUserId: "enp-1",
				signers,
				scopeKind: "meeting",
			})
		).toBe("signer")
	})

	it("treats an assigned secretary who is also a signer on the document as a signer", () => {
		expect(
			placementAccess({
				userId: "witness-1",
				email: "wit@example.com",
				enpUserId: "enp-1",
				signers,
				isAssignedSecretary: true,
				scopeKind: "meeting",
			})
		).toBe("signer")
	})

	it("opens the placement window only while the booking is confirmed or in session", () => {
		expect(placementWindowMessage("confirmed")).toBeNull()
		expect(placementWindowMessage("in_session")).toBeNull()
		expect(placementWindowMessage("ended")).toMatch(/completed/)
		expect(placementWindowMessage("declined")).toMatch(/declined or cancelled/)
		expect(placementWindowMessage("cancelled")).toMatch(/declined or cancelled/)
		for (const status of ["pending", "quote_sent", null, undefined]) {
			expect(placementWindowMessage(status)).toMatch(/once the booking is confirmed/)
		}
	})

	it("needs the ENP to confirm secretary edits, and again after any later secretary edit", () => {
		const edited = new Date("2026-11-15T01:00:00.000Z")
		expect(fieldsConfirmationRequired({ secretaryEditedAt: null, confirmedAt: null })).toBe(false)
		expect(fieldsConfirmationRequired({ secretaryEditedAt: edited, confirmedAt: null })).toBe(true)
		expect(
			fieldsConfirmationRequired({
				secretaryEditedAt: edited,
				confirmedAt: new Date("2026-11-15T02:00:00.000Z"),
			})
		).toBe(false)
		expect(
			fieldsConfirmationRequired({
				secretaryEditedAt: new Date("2026-11-15T03:00:00.000Z"),
				confirmedAt: new Date("2026-11-15T02:00:00.000Z"),
			})
		).toBe(true)
	})
})

describe("signature plotting coverage", () => {
	const scope = { kind: "meeting" as const, appointmentId: "a", documentFileObjectId: "d" }
	const parties = [
		{ id: "client", userId: "c", role: "principal" },
		{ id: "enp", userId: "e", role: "notary" },
	]
	const client = {
		type: "signature",
		signerUserId: "c",
		quicksignSignerId: null,
		role: "principal",
	}
	const enp = { type: "signature", signerUserId: "e", quicksignSignerId: null, role: "notary" }
	const enpCertificate = {
		...enp,
		purpose: "notary_certificate_signature" as const,
	}
	it.each([
		[],
		[enp],
		[{ ...client, type: "text" }, enp],
		[enpCertificate],
	])("rejects missing client signatures: %j", (...fields) => {
		expect(signatureFieldsComplete(parties, fields as (typeof client)[], new Set(), scope)).toBe(
			false
		)
	})
	it("accepts a client signature without an ENP body field", () => {
		expect(signatureFieldsComplete(parties, [client], new Set(), scope)).toBe(true)
	})
	it("accepts signatures for both client and ENP", () => {
		expect(signatureFieldsComplete(parties, [client, enp], new Set(), scope)).toBe(true)
	})
	it("treats ENP body signature as optional beside the locked certificate slot", () => {
		expect(
			signatureFieldsComplete(parties, [client, enpCertificate], new Set(), scope)
		).toBe(true)
		expect(
			signatureFieldsComplete(parties, [client, enp, enpCertificate], new Set(), scope)
		).toBe(true)
	})
	it("exempts parties already signed on upload", () => {
		expect(signatureFieldsComplete(parties, [enp], new Set(["client"]), scope)).toBe(true)
		expect(signatureFieldsComplete(parties, [], new Set(["client"]), scope)).toBe(true)
	})
	it("rejects an empty signer list", () => {
		expect(signatureFieldsComplete([], [client], new Set(), scope)).toBe(false)
	})
})
