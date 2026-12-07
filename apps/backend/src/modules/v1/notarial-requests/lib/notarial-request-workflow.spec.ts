import {
	findMatchingEntry,
	newNotarialRequestReferenceNo,
	normalizeEntryNumber,
	notarialRequestActor,
	notarialRequestAvailableDocuments,
	notarialRequestNextStatus,
	notarialRequestReleasedCopyAvailable,
	notarialRequestTransitionError,
	notarialRequestViewerRole,
} from "./notarial-request-workflow"

const act = (over: Partial<Parameters<typeof findMatchingEntry>[0][number]> = {}) => ({
	id: "act-1",
	entryNumber: "2026-0042",
	actNumber: "42",
	pageNo: "9",
	executedAt: new Date("2026-04-10T02:00:00Z"),
	completionStatus: "completed",
	...over,
})

describe("notarial request workflow", () => {
	it("routes each action to its actor and next status", () => {
		expect(notarialRequestActor("enpAgree")).toBe("enp")
		expect(notarialRequestActor("submitPayment")).toBe("client")
		expect(notarialRequestActor("adminApprove")).toBe("admin")
		expect(notarialRequestNextStatus("enpAgree")).toBe("enp_agreed_awaiting_payment")
		expect(notarialRequestNextStatus("enpDisagree")).toBe("enp_disagreed")
		expect(notarialRequestNextStatus("adminConfirmPayment")).toBe("paid_awaiting_admin")
		expect(notarialRequestNextStatus("adminRejectPayment")).toBe("enp_agreed_awaiting_payment")
		expect(notarialRequestNextStatus("adminApprove")).toBe("approved_released")
		expect(notarialRequestNextStatus("adminDecline")).toBe("declined")
	})

	it("lets only the ENP change the fee, and only while the request awaits payment", () => {
		expect(notarialRequestActor("enpUpdateFee")).toBe("enp")
		expect(notarialRequestNextStatus("enpUpdateFee")).toBe("enp_agreed_awaiting_payment")
		expect(
			notarialRequestTransitionError("enpUpdateFee", { status: "enp_agreed_awaiting_payment" })
		).toBeNull()
		for (const status of [
			"submitted",
			"payment_submitted",
			"paid_awaiting_admin",
			"enp_disagreed",
			"approved_released",
			"declined",
			"cancelled",
		]) {
			expect(notarialRequestTransitionError("enpUpdateFee", { status })).toMatch(/moved on/)
		}
	})

	it("only lets the ENP decide a submitted request", () => {
		expect(notarialRequestTransitionError("enpAgree", { status: "submitted" })).toBeNull()
		expect(notarialRequestTransitionError("enpAgree", { status: "enp_disagreed" })).toMatch(
			/moved on/
		)
	})

	it("needs the ENP's agreement and a confirmed payment before final approval", () => {
		const paid = new Date()
		expect(
			notarialRequestTransitionError("adminApprove", {
				status: "paid_awaiting_admin",
				enpDecision: "agreed",
				paidAt: paid,
			})
		).toBeNull()
		expect(
			notarialRequestTransitionError("adminApprove", {
				status: "paid_awaiting_admin",
				enpDecision: "agreed",
				paidAt: null,
			})
		).toMatch(/payment is confirmed/)
		expect(
			notarialRequestTransitionError("adminApprove", {
				status: "enp_disagreed",
				enpDecision: "disagreed",
				paidAt: null,
			})
		).toMatch(/moved on/)
	})

	it("lets the super admin decline a disagreed request without payment", () => {
		expect(notarialRequestTransitionError("adminDecline", { status: "enp_disagreed" })).toBeNull()
		expect(notarialRequestTransitionError("submitPayment", { status: "enp_disagreed" })).toMatch(
			/moved on/
		)
	})

	it("hides a request from anyone but the client, the addressed ENP and the super admin", () => {
		const base = { clientUserId: "c", enpUserId: "e" }
		expect(notarialRequestViewerRole({ ...base, viewerUserId: "c", viewerRole: "client" })).toBe(
			"client"
		)
		expect(notarialRequestViewerRole({ ...base, viewerUserId: "e", viewerRole: "enp" })).toBe("enp")
		expect(
			notarialRequestViewerRole({ ...base, viewerUserId: "x", viewerRole: "super_admin" })
		).toBe("admin")
		expect(notarialRequestViewerRole({ ...base, viewerUserId: "x", viewerRole: "enp" })).toBeNull()
		expect(
			notarialRequestViewerRole({ ...base, viewerUserId: "x", viewerRole: "admin" })
		).toBeNull()
	})

	it("lists issued documents and the released copy only once approved", () => {
		expect(notarialRequestAvailableDocuments({ notices: {} })).toEqual(["request_letter"])
		expect(
			notarialRequestAvailableDocuments({ notices: { acknowledgment: {}, approval: {} } })
		).toEqual(["request_letter", "acknowledgment", "approval"])
		expect(
			notarialRequestReleasedCopyAvailable({
				status: "approved_released",
				release: { items: ["notarized_document"] },
			})
		).toBe(true)
		// The Approval letter itself is released even when no record copy was ticked.
		expect(
			notarialRequestReleasedCopyAvailable({
				status: "approved_released",
				release: { items: ["enb_entry"] },
			})
		).toBe(true)
		expect(
			notarialRequestReleasedCopyAvailable({
				status: "paid_awaiting_admin",
				release: { items: ["notarized_document"] },
			})
		).toBe(false)
	})

	it("matches the typed entry number loosely but never a void entry", () => {
		expect(normalizeEntryNumber(" 2026 – 0042 ")).toBe("2026-0042")
		expect(findMatchingEntry([act()], "2026-0042")?.id).toBe("act-1")
		expect(findMatchingEntry([act()], "2026 - 0042")?.id).toBe("act-1")
		expect(findMatchingEntry([act()], "42")?.id).toBe("act-1")
		expect(findMatchingEntry([act()], "43")).toBeNull()
		expect(findMatchingEntry([act()], "  ")).toBeNull()
		expect(findMatchingEntry([act({ completionStatus: "void" })], "2026-0042")).toBeNull()
	})

	it("makes CTC reference numbers with the Manila date", () => {
		const ref = newNotarialRequestReferenceNo(
			new Date("2026-12-06T17:30:00Z"),
			Buffer.from([0, 1, 2, 3, 4, 5])
		)
		expect(ref).toBe("CTC-20261207-ABCDEF")
	})
})
