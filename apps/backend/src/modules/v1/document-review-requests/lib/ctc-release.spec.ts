import {
	ctcCertifiedCopyAccess,
	ctcHandoffIsResumable,
	ctcReviewIdsForSealedProjects,
} from "./ctc-release"

describe("ctcCertifiedCopyAccess (RON-151)", () => {
	const row = { ctcStage: "certified_released", clientUserId: "client", enpUserId: "enp" }

	it("lets the principal and the originating ENP download a released copy", () => {
		expect(ctcCertifiedCopyAccess(row, "client")).toBe("ok")
		expect(ctcCertifiedCopyAccess(row, "enp")).toBe("ok")
	})

	it("hides the request from anyone else", () => {
		expect(ctcCertifiedCopyAccess(row, "stranger")).toBe("not_found")
		expect(ctcCertifiedCopyAccess({ ...row, enpUserId: null }, "enp")).toBe("not_found")
	})

	it("refuses before release and for non-CTC requests", () => {
		expect(ctcCertifiedCopyAccess({ ...row, ctcStage: "paid_ready" }, "client")).toBe(
			"not_released"
		)
		expect(ctcCertifiedCopyAccess({ ...row, ctcStage: null }, "client")).toBe("not_found")
	})
})

describe("ctcReviewIdsForSealedProjects (RON-151)", () => {
	it("returns reviews whose files belong to a sealed project", () => {
		const ids = ctcReviewIdsForSealedProjects(
			[
				{ reviewRequestId: "r1", quicksignProjectId: "p1" },
				{ reviewRequestId: "r2", quicksignProjectId: "p2" },
				{ reviewRequestId: "r3", quicksignProjectId: null },
			],
			["p1"]
		)
		expect([...ids]).toEqual(["r1"])
	})
})

describe("ctcHandoffIsResumable (RON-151)", () => {
	it("resumes only a paid CTC whose quote never moved on", () => {
		expect(ctcHandoffIsResumable({ ctcStage: "paid_ready", status: "quote_sent" })).toBe(true)
		expect(ctcHandoffIsResumable({ ctcStage: "paid_ready", status: "approved" })).toBe(false)
		expect(
			ctcHandoffIsResumable({ ctcStage: "approved_awaiting_payment", status: "quote_sent" })
		).toBe(false)
	})
})
